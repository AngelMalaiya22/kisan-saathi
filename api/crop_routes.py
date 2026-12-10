from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

import weather
from db import get_db
from labels import CROP_TYPE_LABELS, SEASON_LABELS, SOIL_LABELS, season_for_month
from model_service import get_model, to_model_scale
from security import FarmerId, now

router = APIRouter(tags=["crop"])


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


def model_or_503():
    try:
        return get_model()
    except FileNotFoundError:
        raise err(503, "model_missing")


@router.get("/crop/options")
def options():
    m = model_or_503()
    soils = [{"id": k, "en": SOIL_LABELS.get(k, (k.title(), k.title()))[0], "hi": SOIL_LABELS.get(k, (k.title(), k.title()))[1]} for k in m.soil_groups]
    soils.sort(key=lambda s: s["en"])
    types = [{"id": k, "en": CROP_TYPE_LABELS.get(k, (k, k))[0], "hi": CROP_TYPE_LABELS.get(k, (k, k))[1]} for k in m.type_cols]
    seasons = [{"id": k, "en": SEASON_LABELS.get(k, (k, k))[0], "hi": SEASON_LABELS.get(k, (k, k))[1]} for k in m.season_cols]
    return {"soil_types": soils, "crop_types": types, "seasons": seasons, "default_season": season_for_month(datetime.now().month)}


@router.get("/weather/current")
def weather_now(farmer_id: str = FarmerId):
    f = get_db().table("farmers").select("lat,lng").eq("id", farmer_id).single().execute().data
    return weather.current(f["lat"], f["lng"])


# ---------- soil health card values ----------
class SoilBody(BaseModel):
    ph: float = Field(ge=3, le=10)
    nitrogen: float = Field(ge=0, le=1500)      # kg/ha, as printed on the soil health card
    phosphorus: float = Field(ge=0, le=300)     # kg/ha
    potassium: float = Field(ge=0, le=2000)     # kg/ha
    organic_carbon: float | None = Field(default=None, ge=0, le=6)  # %


@router.get("/me/soil")
def get_soil(farmer_id: str = FarmerId):
    rows = get_db().table("soil_values").select("*").eq("farmer_id", farmer_id).limit(1).execute().data
    return rows[0] if rows else None


@router.put("/me/soil")
def put_soil(body: SoilBody, farmer_id: str = FarmerId):
    row = {"farmer_id": farmer_id, **body.model_dump(), "updated_at": now().isoformat()}
    get_db().table("soil_values").upsert(row, on_conflict="farmer_id").execute()
    return row


# ---------- recommendation ----------
class RecommendBody(BaseModel):
    soil_type: str | None = None
    crop_type: str | None = None   # None = "not sure"
    season: str
    ph: float = Field(ge=3, le=10)
    n: float = Field(ge=0, le=1500)
    p: float = Field(ge=0, le=300)
    k: float = Field(ge=0, le=2000)
    temp: float = Field(ge=-5, le=50)
    humidity: float = Field(ge=0, le=100)
    save_soil: bool = True


@router.post("/crop/recommend")
def recommend(body: RecommendBody, farmer_id: str = FarmerId):
    m = model_or_503()
    if body.soil_type and not m.has_soil(body.soil_type):
        raise err(422, "bad_soil")
    if body.crop_type and not m.has_type(body.crop_type):
        raise err(422, "bad_crop_type")
    if not m.has_season(body.season):
        raise err(422, "bad_season")

    values = {
        "ph": body.ph,
        "temp": body.temp,
        "humidity": body.humidity,
        "n": to_model_scale("n", body.n),
        "p": to_model_scale("p", body.p),
        "k": to_model_scale("k", body.k),
    }
    results = m.recommend(values, body.crop_type, body.season, body.soil_type)

    db = get_db()
    inputs = body.model_dump(exclude={"save_soil"})
    if body.save_soil:
        db.table("soil_values").upsert(
            {"farmer_id": farmer_id, "ph": body.ph, "nitrogen": body.n, "phosphorus": body.p, "potassium": body.k, "updated_at": now().isoformat()},
            on_conflict="farmer_id",
        ).execute()
    report = db.table("crop_reports").insert({"farmer_id": farmer_id, "inputs": inputs, "results": results}).execute().data[0]
    return {"report_id": report["id"], "inputs": inputs, "results": results}
