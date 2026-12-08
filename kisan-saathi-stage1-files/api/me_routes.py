import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

import settings
from auth_routes import PUBLIC_FIELDS, err
from codes import STATE_CODES
from db import get_db
from security import FarmerId, now

router = APIRouter(prefix="/me", tags=["me"])

KINDS = ("soil_health_card", "crop_insurance")
ALLOWED = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf"}


def latest_docs(farmer_id: str) -> dict:
    rows = (
        get_db().table("documents").select("id,kind,file_name,mime,size_bytes,storage_path,created_at")
        .eq("farmer_id", farmer_id).order("created_at", desc=True).execute().data
    )
    out: dict = {}
    for r in rows:
        out.setdefault(r["kind"], r)  # newest first, keep the first per kind
    return out


def public_doc(d: dict | None) -> dict | None:
    if not d:
        return None
    return {"id": d["id"], "file_name": d["file_name"], "mime": d["mime"], "size_bytes": d["size_bytes"], "uploaded_at": d["created_at"]}


def profile(farmer_id: str) -> dict:
    farmer = get_db().table("farmers").select(PUBLIC_FIELDS).eq("id", farmer_id).single().execute().data
    docs = latest_docs(farmer_id)
    farmer["soil_health_card"] = public_doc(docs.get("soil_health_card"))
    farmer["crop_insurance"] = public_doc(docs.get("crop_insurance"))
    farmer["profile_complete"] = docs.get("soil_health_card") is not None  # soil card is compulsory
    return farmer


@router.get("")
def get_me(farmer_id: str = FarmerId):
    return profile(farmer_id)


class UpdateBody(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    age: int | None = Field(default=None, ge=14, le=100)
    acres: float | None = Field(default=None, gt=0, le=10000)
    state: str | None = None
    district: str | None = Field(default=None, min_length=2, max_length=60)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    location_source: str | None = Field(default=None, pattern="^(default|gps|manual)$")
    language: str | None = Field(default=None, pattern="^(en|hi)$")


@router.patch("")
def update_me(body: UpdateBody, farmer_id: str = FarmerId):
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if "state" in patch and patch["state"] not in STATE_CODES:
        raise err(422, "bad_state")
    if patch:
        patch["updated_at"] = now().isoformat()
        get_db().table("farmers").update(patch).eq("id", farmer_id).execute()
    return profile(farmer_id)


@router.post("/documents")
async def upload_document(kind: str = Form(...), file: UploadFile = File(...), farmer_id: str = FarmerId):
    if kind not in KINDS:
        raise err(422, "bad_kind")
    ext = ALLOWED.get(file.content_type or "")
    if not ext:
        raise err(415, "bad_file_type")
    data = await file.read()
    if len(data) == 0:
        raise err(422, "empty_file")
    if len(data) > settings.MAX_UPLOAD_MB * 1024 * 1024:
        raise err(413, "file_too_big")

    db = get_db()
    path = f"{farmer_id}/{kind}-{uuid.uuid4().hex[:12]}.{ext}"
    db.storage.from_(settings.DOCS_BUCKET).upload(path, data, {"content-type": file.content_type})
    db.table("documents").insert({
        "farmer_id": farmer_id,
        "kind": kind,
        "storage_path": path,
        "file_name": (file.filename or f"{kind}.{ext}")[:120],
        "mime": file.content_type,
        "size_bytes": len(data),
    }).execute()
    return profile(farmer_id)


@router.get("/documents/{kind}/link")
def document_link(kind: str, farmer_id: str = FarmerId):
    """Short-lived link (5 minutes) so the farmer can view their own document."""
    if kind not in KINDS:
        raise err(422, "bad_kind")
    doc = latest_docs(farmer_id).get(kind)
    if not doc:
        raise HTTPException(404, detail={"code": "not_found"})
    res = get_db().storage.from_(settings.DOCS_BUCKET).create_signed_url(doc["storage_path"], 300)
    url = res.get("signedURL") or res.get("signedUrl")
    return {"url": url}
