from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

import fertilizer
from db import get_db
from security import FarmerId, now

router = APIRouter(prefix="/fertilizer", tags=["fertilizer"])


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


@router.get("/crops")
def crops():
    try:
        return fertilizer.crop_list()
    except FileNotFoundError:
        raise err(503, "fertilizer_data_missing")


class AdviceBody(BaseModel):
    crop_id: int
    n: float = Field(ge=0, le=1500)      # kg/ha from the soil health card
    p: float = Field(ge=0, le=300)
    k: float = Field(ge=0, le=2000)
    ph: float = Field(ge=3, le=10)
    oc: float | None = Field(default=None, ge=0, le=6)   # organic carbon %
    acres: float | None = Field(default=None, gt=0, le=10000)  # defaults to the farmer's own land
    save_soil: bool = True


@router.post("/advice")
def advice(body: AdviceBody, farmer_id: str = FarmerId):
    db = get_db()
    acres = body.acres
    if acres is None:
        acres = float(db.table("farmers").select("acres").eq("id", farmer_id).single().execute().data["acres"])

    soil = {"n": body.n, "p": body.p, "k": body.k, "ph": body.ph, "oc": body.oc}
    try:
        result = fertilizer.advise(body.crop_id, soil, acres)
    except KeyError:
        raise err(422, "bad_crop")
    except FileNotFoundError:
        raise err(503, "fertilizer_data_missing")

    if body.save_soil:
        row = {"farmer_id": farmer_id, "ph": body.ph, "nitrogen": body.n, "phosphorus": body.p, "potassium": body.k, "updated_at": now().isoformat()}
        if body.oc is not None:
            row["organic_carbon"] = body.oc
        db.table("soil_values").upsert(row, on_conflict="farmer_id").execute()

    rep = db.table("fertilizer_reports").insert({
        "farmer_id": farmer_id,
        "crop_id": body.crop_id,
        "inputs": {**soil, "acres": acres},
        "result": result,
    }).execute().data[0]
    return {"report_id": rep["id"], **result}
