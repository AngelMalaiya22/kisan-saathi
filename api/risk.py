"""Disease risk from the 7-day weather outlook and the soil card, using simple rules in model/risk_rules.json.
Every point in the score is shown to the farmer as a reason."""
import json
import os
from functools import lru_cache
from pathlib import Path

import fertilizer

MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")


@lru_cache(maxsize=1)
def rules() -> dict:
    return json.loads((MODEL_DIR / "risk_rules.json").read_text(encoding="utf-8"))


def summarize(days: list[dict]) -> dict:
    R = rules()
    n = max(1, len(days))
    return {
        "temp_avg": round(sum(d["temp_avg"] for d in days) / n, 1),
        "hum_avg": round(sum(d["hum_avg"] for d in days) / n),
        "rain_days": sum(1 for d in days if d["rain_mm"] >= R["rain_day_mm"]),
        "rain_total": round(sum(d["rain_mm"] for d in days), 1),
    }


def evaluate(disease_key: str, facts: dict) -> dict:
    R = rules()
    factors, score = [], 0
    for rule in R["diseases"].get(disease_key, []):
        v = facts.get(rule["var"])
        if v is None:
            continue
        if "eq" in rule:
            hit = v == rule["eq"]
        else:
            hit = v >= rule.get("min", float("-inf")) and v <= rule.get("max", float("inf"))
        if hit:
            score += rule["points"]
            factors.append({"id": rule["id"], "points": rule["points"], "value": v if not isinstance(v, str) else None})
    lv = R["levels"]
    level = "high" if score >= lv["high_from"] else "medium" if score >= lv["medium_from"] else "low"
    return {"score": score, "level": level, "factors": factors}


def soil_n_rating(n_kgha: float | None) -> str | None:
    if n_kgha is None:
        return None
    band = fertilizer.rules()["ratings"]["n"]
    return fertilizer.rate(float(n_kgha), band["low_below"], band["high_above"])
