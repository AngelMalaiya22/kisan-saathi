import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, Header, HTTPException

import settings

_ph = PasswordHasher()
PHONE_RE = re.compile(r"^[6-9]\d{9}$")
PIN_RE = re.compile(r"^\d{4}$")


def now() -> datetime:
    return datetime.now(timezone.utc)


def clean_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not PHONE_RE.match(digits):
        raise HTTPException(422, detail={"code": "bad_phone"})
    return digits


def check_pin_format(pin: str) -> str:
    if not PIN_RE.match(pin or ""):
        raise HTTPException(422, detail={"code": "bad_pin"})
    return pin


def hash_pin(pin: str) -> str:
    return _ph.hash(pin)


def verify_pin(pin: str, pin_hash: str) -> bool:
    try:
        return _ph.verify(pin_hash, pin)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def hash_otp(phone: str, purpose: str, code: str) -> str:
    msg = f"{phone}:{purpose}:{code}".encode()
    return hmac.new(settings.JWT_SECRET.encode(), msg, hashlib.sha256).hexdigest()


def new_otp() -> str:
    if settings.OTP_PROVIDER == "mock":
        return settings.MOCK_OTP
    return f"{secrets.randbelow(10**6):06d}"


def make_token(farmer_id: str) -> str:
    payload = {"sub": farmer_id, "exp": now() + timedelta(hours=settings.TOKEN_HOURS), "iat": now()}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def current_farmer_id(authorization: str = Header(default="")) -> str:
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, detail={"code": "no_token"})
    token = authorization[7:].strip()
    try:
        data = jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, detail={"code": "token_expired"})
    except jwt.PyJWTError:
        raise HTTPException(401, detail={"code": "bad_token"})
    return data["sub"]


FarmerId = Depends(current_farmer_id)
