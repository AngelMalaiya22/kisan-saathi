from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import catalog
import risk
import weather
from db import get_db
from security import FarmerId

router = APIRouter(prefix="/risk", tags=["risk"])


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


@router.get("/crops")
def crops():
    return catalog.crops()


class CheckBody(BaseModel):
    crop_id: int


@router.post("/check")
def check(body: CheckBody, farmer_id: str = FarmerId):
    items = catalog.diseases_for_crop(body.crop_id)
    if not items:
        raise err(422, "bad_crop")

    db = get_db()
    f = db.table("farmers").select("lat,lng").eq("id", farmer_id).single().execute().data
    soil = db.table("soil_values").select("nitrogen").eq("farmer_id", farmer_id).limit(1).execute().data
    wx = weather.forecast(f["lat"], f["lng"])

    facts = risk.summarize(wx["days"])
    facts["soil_n_rating"] = risk.soil_n_rating(soil[0]["nitrogen"]) if soil else None

    results = []
    for d in items:
        r = risk.evaluate(d["key"], facts)
        results.append({
            "key": d["key"], "name": d["name"], "crop": d["crop"], **r,
            "tips": d["ipm"]["cultural"][:2],
        })
    results.sort(key=lambda r: -r["score"])
    return {
        "weather": {"source": wx["source"], "fallback": wx.get("fallback", False), "current": wx["current"], "days": wx["days"], "summary": {k: facts[k] for k in ("temp_avg", "hum_avg", "rain_days", "rain_total")}},
        "used_soil": facts["soil_n_rating"] is not None,
        "risks": results,
    }
