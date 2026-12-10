"""Rule-based fertilizer advice (no machine learning, fully explainable).

Steps for each nutrient (N, P, K):
  1. Rate the farmer's soil card value as low / medium / high (Soil Health Card bands).
  2. Take the crop's usual dose from crop_profiles.csv (and its maximum).
  3. Scale it: low soil -> more, medium -> usual, high -> less (factors in fertilizer_rules.json).
  4. Turn nutrient kg into products farmers can buy: DAP (P and some N), Urea (rest of N), MOP (K).
"""
import csv
import json
import os
from functools import lru_cache
from pathlib import Path

MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")


@lru_cache(maxsize=1)
def rules() -> dict:
    return json.loads((MODEL_DIR / "fertilizer_rules.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def profiles() -> dict[str, dict]:
    out = {}
    with open(MODEL_DIR / "crop_profiles.csv", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = row["Crop"].strip().lower()
            if name:
                out[name] = {k: float(v) for k, v in row.items() if k != "Crop" and v not in ("", None)}
    return out


@lru_cache(maxsize=1)
def labels() -> dict[int, dict]:
    data = json.loads((Path(__file__).parent / "model" / "crop_labels.json").read_text(encoding="utf-8"))
    return {int(c["id"]): c for c in data}


def crop_list() -> list[dict]:
    prof = profiles()
    return [
        {"id": cid, "en": c["en"], "hi": c["hi"]}
        for cid, c in sorted(labels().items(), key=lambda kv: kv[1]["en"].lower())
        if c["en"].strip().lower() in prof
    ]


def rate(value: float, low_below: float, high_above: float) -> str:
    if value < low_below:
        return "low"
    if value > high_above:
        return "high"
    return "medium"


def advise(crop_id: int, soil: dict, acres: float) -> dict:
    R = rules()
    label = labels().get(crop_id)
    if not label:
        raise KeyError("crop")
    prof = profiles().get(label["en"].strip().lower())
    if not prof:
        raise KeyError("profile")
    ha = R["acre_in_hectares"]

    nutrients = []
    dose = {}
    for key in ("n", "p", "k"):
        band = R["ratings"][key]
        rating = rate(soil[key], band["low_below"], band["high_above"])
        usual = prof[key.upper()]
        maximum = prof[key.upper() + "_MAX"]
        factor = R["dose_factor"][rating]
        raw = usual * factor
        capped = rating == "low" and raw > maximum
        per_ha = min(raw, maximum) if rating == "low" else raw
        per_ha = round(per_ha)
        dose[key] = per_ha
        nutrients.append({
            "key": key,
            "soil_value": soil[key],
            "rating": rating,
            "low_below": band["low_below"],
            "high_above": band["high_above"],
            "crop_usual": round(usual),
            "crop_max": round(maximum),
            "factor": factor,
            "capped": capped,
            "per_ha": per_ha,
            "per_acre": round(per_ha * ha, 1),
        })

    # Products: DAP covers phosphorus (and brings some nitrogen), urea covers the rest of nitrogen, MOP covers potash
    P = R["products"]
    dap = dose["p"] / P["dap"]["p"] if dose["p"] > 0 else 0.0
    n_from_dap = dap * P["dap"]["n"]
    urea = max(0.0, dose["n"] - n_from_dap) / P["urea"]["n"]
    mop = dose["k"] / P["mop"]["k"] if dose["k"] > 0 else 0.0
    products = []
    for name, kg_ha in (("urea", urea), ("dap", dap), ("mop", mop)):
        products.append({
            "key": name,
            "per_ha": round(kg_ha),
            "per_acre": round(kg_ha * ha),
            "farm": round(kg_ha * ha * acres),
        })

    organic = None
    if soil.get("oc") is not None:
        band = R["ratings"]["oc"]
        rating = rate(soil["oc"], band["low_below"], band["high_above"])
        t_ha = R["fym_tonnes_per_ha"][rating]
        organic = {"value": soil["oc"], "rating": rating, "fym_per_ha": t_ha, "fym_per_acre": round(t_ha * ha, 1), "low_below": band["low_below"]}

    # pH suitability: the dataset gives the crop's average and upper pH; the lower end is estimated as symmetric
    ph_high = prof["SOIL_PH_HIGH"]
    ph_low = round(max(4.5, 2 * prof["pH"] - ph_high), 1)
    status = "ok" if ph_low <= soil["ph"] <= ph_high else ("acidic" if soil["ph"] < ph_low else "alkaline")

    duration = prof.get("CROPDURATION", 100)
    return {
        "crop": {"id": crop_id, "en": label["en"], "hi": label["hi"]},
        "acres": acres,
        "nutrients": nutrients,
        "products": products,
        "organic": organic,
        "ph": {"value": soil["ph"], "low": ph_low, "high": ph_high, "status": status},
        "split_parts": 2 if duration <= 70 else 3,
    }
