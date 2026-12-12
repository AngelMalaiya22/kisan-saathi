import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

import catalog
import disease_model
import settings
from db import get_db
from security import FarmerId

router = APIRouter(tags=["scan"])
ALLOWED = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_BYTES = 3 * 1024 * 1024


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


@router.get("/scan/info")
def info():
    return {"mode": disease_model.mode(), "threshold": disease_model.THRESHOLD, "crops": catalog.crops()}


def present(d: dict, confidence: float, stage: str | None) -> dict:
    ok = confidence >= disease_model.THRESHOLD
    plan = d["ipm"]
    return {
        "disease": {"key": d["key"], "crop": d["crop"], "name": d["name"], "symptoms": d["symptoms"], "healthy": d["key"] == "healthy"},
        "confidence": confidence,
        "stage": stage,
        "meets_threshold": ok,
        "ask_expert": not ok,   # below 85%: show the same plan PLUS the Ask an expert option
        "plan": plan,
        "safety": catalog.load()["safety"],
        "reviewed": catalog.load().get("reviewed", False),
    }


@router.post("/scan")
async def scan(
    image: UploadFile = File(...),
    crop_hint: int | None = Form(default=None),
    demo_confidence: float | None = Form(default=None),
    farmer_id: str = FarmerId,
):
    ext = ALLOWED.get(image.content_type or "")
    if not ext:
        raise err(415, "bad_file_type")
    data = await image.read()
    if not data:
        raise err(422, "empty_file")
    if len(data) > MAX_BYTES:
        raise err(413, "file_too_big")

    demo = None
    if disease_model.mode() == "mock" and demo_confidence is not None and 0 <= demo_confidence <= 1:
        demo = demo_confidence
    try:
        res = disease_model.classify(data, crop_hint, demo)
    except NotImplementedError:
        raise err(503, "model_not_ready")
    d = catalog.disease(res["disease_key"])

    db = get_db()
    path = f"scans/{farmer_id}/{uuid.uuid4().hex[:12]}.{ext}"
    db.storage.from_(settings.DOCS_BUCKET).upload(path, data, {"content-type": image.content_type})
    row = db.table("scans").insert({
        "farmer_id": farmer_id,
        "storage_path": path,
        "crop_hint": crop_hint,
        "disease_key": res["disease_key"],
        "confidence": res["confidence"],
        "stage": res["stage"],
        "model_mode": disease_model.mode(),
    }).execute().data[0]
    return {"scan_id": row["id"], "mock": disease_model.mode() == "mock", **present(d, res["confidence"], res["stage"])}


@router.get("/scans")
def history(farmer_id: str = FarmerId):
    rows = (
        get_db().table("scans").select("id,disease_key,confidence,stage,created_at")
        .eq("farmer_id", farmer_id).order("created_at", desc=True).limit(10).execute().data
    )
    out = []
    for r in rows:
        d = catalog.disease(r["disease_key"])
        out.append({**r, "name": d["name"] if d else None, "crop": d["crop"] if d else None})
    return out
