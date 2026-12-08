from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import settings
from codes import STATE_CODES, farmer_code
from db import get_db
from security import (
    FarmerId,
    check_pin_format,
    clean_phone,
    hash_otp,
    hash_pin,
    make_token,
    new_otp,
    now,
    verify_pin,
)

router = APIRouter(prefix="/auth", tags=["auth"])

PUBLIC_FIELDS = "id,farmer_code,name,age,phone,state,district,acres,lat,lng,location_source,language,created_at"


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


# ---------- OTP ----------
class OtpRequest(BaseModel):
    phone: str
    purpose: str = Field(pattern="^(register|login|reset)$")


@router.post("/otp/request")
def request_otp(body: OtpRequest):
    db = get_db()
    phone = clean_phone(body.phone)

    exists = db.table("farmers").select("id").eq("phone", phone).limit(1).execute().data
    if body.purpose == "register" and exists:
        raise err(409, "phone_registered")
    # For login/reset we answer the same whether or not the phone exists (no guessing who is registered)
    if body.purpose in ("login", "reset") and not exists:
        return {"sent": True}

    cutoff = (now() - timedelta(seconds=30)).isoformat()
    recent = (
        db.table("otp_codes").select("id").eq("phone", phone).eq("purpose", body.purpose)
        .gte("created_at", cutoff).limit(1).execute().data
    )
    if recent:
        raise err(429, "otp_too_soon")

    code = new_otp()
    db.table("otp_codes").insert({
        "phone": phone,
        "purpose": body.purpose,
        "code_hash": hash_otp(phone, body.purpose, code),
        "expires_at": (now() + timedelta(minutes=settings.OTP_MINUTES)).isoformat(),
    }).execute()

    if settings.OTP_PROVIDER != "mock":
        raise err(501, "sms_not_configured")  # real SMS arrives in Stage 6

    out = {"sent": True}
    if settings.OTP_PROVIDER == "mock":
        out["demo_otp"] = code  # shown on screen only while OTP_PROVIDER=mock
    return out


def check_otp(phone: str, purpose: str, code: str) -> None:
    db = get_db()
    rows = (
        db.table("otp_codes").select("*").eq("phone", phone).eq("purpose", purpose)
        .eq("used", False).gte("expires_at", now().isoformat())
        .order("created_at", desc=True).limit(1).execute().data
    )
    if not rows:
        raise err(400, "otp_invalid")
    row = rows[0]
    if row["attempts"] >= settings.OTP_MAX_ATTEMPTS:
        raise err(429, "otp_locked")
    if row["code_hash"] != hash_otp(phone, purpose, code.strip()):
        db.table("otp_codes").update({"attempts": row["attempts"] + 1}).eq("id", row["id"]).execute()
        raise err(400, "otp_invalid")
    db.table("otp_codes").update({"used": True}).eq("id", row["id"]).execute()


def trust_device(farmer_id: str, device_id: str, label: str | None = None) -> None:
    get_db().table("trusted_devices").upsert(
        {"farmer_id": farmer_id, "device_id": device_id, "label": label, "last_seen": now().isoformat()},
        on_conflict="farmer_id,device_id",
    ).execute()


# ---------- Register ----------
class RegisterBody(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    age: int = Field(ge=14, le=100)
    phone: str
    acres: float = Field(gt=0, le=10000)
    state: str = "Uttar Pradesh"
    district: str = Field(default="Jhansi", min_length=2, max_length=60)
    lat: float = Field(default=25.4484, ge=-90, le=90)
    lng: float = Field(default=78.5685, ge=-180, le=180)
    location_source: str = Field(default="default", pattern="^(default|gps|manual)$")
    language: str = Field(default="en", pattern="^(en|hi)$")
    pin: str
    otp: str
    device_id: str = Field(min_length=8, max_length=80)


@router.post("/register")
def register(body: RegisterBody):
    db = get_db()
    phone = clean_phone(body.phone)
    check_pin_format(body.pin)
    if body.state not in STATE_CODES:
        raise err(422, "bad_state")
    if db.table("farmers").select("id").eq("phone", phone).limit(1).execute().data:
        raise err(409, "phone_registered")

    check_otp(phone, "register", body.otp)

    row = db.table("farmers").insert({
        "name": body.name.strip(),
        "age": body.age,
        "phone": phone,
        "acres": body.acres,
        "state": body.state,
        "district": body.district.strip(),
        "lat": body.lat,
        "lng": body.lng,
        "location_source": body.location_source,
        "language": body.language,
        "pin_hash": hash_pin(body.pin),
    }).execute().data[0]

    code = farmer_code(row["state"], row["district"], row["seq"], now().year)
    db.table("farmers").update({"farmer_code": code}).eq("id", row["id"]).execute()

    trust_device(row["id"], body.device_id)
    farmer = db.table("farmers").select(PUBLIC_FIELDS).eq("id", row["id"]).single().execute().data
    return {"token": make_token(row["id"]), "farmer": farmer}


# ---------- Login ----------
class LoginBody(BaseModel):
    phone: str
    pin: str
    device_id: str = Field(min_length=8, max_length=80)
    otp: str | None = None  # only needed on a new device


@router.post("/login")
def login(body: LoginBody):
    db = get_db()
    phone = clean_phone(body.phone)
    check_pin_format(body.pin)

    rows = db.table("farmers").select("*").eq("phone", phone).limit(1).execute().data
    if not rows:
        raise err(401, "bad_credentials")
    f = rows[0]

    if f["locked_until"] and datetime.fromisoformat(f["locked_until"].replace("Z", "+00:00")) > now():
        raise err(423, "locked")

    if not verify_pin(body.pin, f["pin_hash"]):
        fails = f["failed_attempts"] + 1
        patch = {"failed_attempts": fails}
        if fails >= settings.PIN_MAX_ATTEMPTS:
            patch = {"failed_attempts": 0, "locked_until": (now() + timedelta(minutes=settings.LOCK_MINUTES)).isoformat()}
        db.table("farmers").update(patch).eq("id", f["id"]).execute()
        raise err(401, "bad_credentials")

    known = (
        db.table("trusted_devices").select("id").eq("farmer_id", f["id"]).eq("device_id", body.device_id)
        .limit(1).execute().data
    )
    if not known:
        if not body.otp:
            raise err(403, "otp_required")      # PIN is right, but this device is new
        check_otp(phone, "login", body.otp)
        trust_device(f["id"], body.device_id)
    else:
        db.table("trusted_devices").update({"last_seen": now().isoformat()}).eq("id", known[0]["id"]).execute()

    db.table("farmers").update({"failed_attempts": 0, "locked_until": None}).eq("id", f["id"]).execute()
    farmer = db.table("farmers").select(PUBLIC_FIELDS).eq("id", f["id"]).single().execute().data
    return {"token": make_token(f["id"]), "farmer": farmer}


# ---------- Forgot PIN ----------
class ResetBody(BaseModel):
    phone: str
    otp: str
    new_pin: str
    device_id: str = Field(min_length=8, max_length=80)


@router.post("/pin/reset")
def reset_pin(body: ResetBody):
    db = get_db()
    phone = clean_phone(body.phone)
    check_pin_format(body.new_pin)
    rows = db.table("farmers").select("id").eq("phone", phone).limit(1).execute().data
    if not rows:
        raise err(400, "otp_invalid")
    fid = rows[0]["id"]

    check_otp(phone, "reset", body.otp)
    db.table("farmers").update({"pin_hash": hash_pin(body.new_pin), "failed_attempts": 0, "locked_until": None}).eq("id", fid).execute()
    # Safety: after a PIN reset every other device must verify again
    db.table("trusted_devices").delete().eq("farmer_id", fid).execute()
    trust_device(fid, body.device_id)
    farmer = db.table("farmers").select(PUBLIC_FIELDS).eq("id", fid).single().execute().data
    return {"token": make_token(fid), "farmer": farmer}


# ---------- Logout ----------
class LogoutBody(BaseModel):
    device_id: str = Field(min_length=8, max_length=80)


@router.post("/logout")
def logout(body: LogoutBody, farmer_id: str = FarmerId):
    # Logging out forgets this device, so the next login here needs an OTP again
    get_db().table("trusted_devices").delete().eq("farmer_id", farmer_id).eq("device_id", body.device_id).execute()
    return {"ok": True}
