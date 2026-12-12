import json
from pathlib import Path

from fastapi import APIRouter, HTTPException

import market
from db import get_db
from security import FarmerId

router = APIRouter(prefix="/market", tags=["market"])


def err(status: int, code: str):
    return HTTPException(status, detail={"code": code})


@router.get("/crops")
def crops():
    ids = set(market.crop_ids())
    labels = json.loads((Path(__file__).parent / "model" / "crop_labels.json").read_text(encoding="utf-8"))
    out = [{"id": c["id"], "en": c["en"], "hi": c["hi"]} for c in labels if c["id"] in ids]
    return sorted(out, key=lambda c: c["en"])


@router.get("/prices")
def prices(crop_id: int, state: str | None = None, district: str | None = None, farmer_id: str = FarmerId):
    f = get_db().table("farmers").select("state,district").eq("id", farmer_id).single().execute().data
    st = state or f["state"]
    dist = district if district is not None else f.get("district")
    res = market.prices(crop_id, st, dist)
    if res.get("error"):
        raise err(422, res["error"])
    res["state"], res["district"] = st, dist
    return res
