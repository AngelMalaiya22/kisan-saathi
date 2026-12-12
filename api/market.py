"""Market price adapter (Agmarknet daily mandi prices via data.gov.in).
MARKET_PROVIDER=mock    -> clearly-labelled SAMPLE prices (default, needs no key)
MARKET_PROVIDER=datagov -> live prices; needs DATAGOV_API_KEY (server only, never in the web app)
If the live call fails, we fall back to sample prices and say so (fallback: true).
Prices are Rs per quintal (100 kg)."""
import hashlib
import json
import os
import time
from functools import lru_cache
from pathlib import Path

import httpx

MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")
RESOURCE_ID = os.getenv("DATAGOV_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070")
URL = f"https://api.data.gov.in/resource/{RESOURCE_ID}"
TTL = 3 * 3600
_cache: dict = {}

# Our state names -> names used by Agmarknet (only where they differ)
STATE_ALIAS = {"Delhi": "NCT of Delhi", "Jammu & Kashmir": "Jammu and Kashmir"}


@lru_cache(maxsize=1)
def _map() -> dict:
    d = json.loads((MODEL_DIR / "market_commodities.json").read_text(encoding="utf-8"))
    return {c["id"]: c for c in d["crops"]}


def crop_ids() -> list[int]:
    return list(_map().keys())


def commodity(crop_id: int) -> dict | None:
    return _map().get(crop_id)


def _num(v):
    try:
        return round(float(v))
    except (TypeError, ValueError):
        return None


def _pick(r: dict, *names):
    low = {k.lower(): v for k, v in r.items()}
    for n in names:
        if n in low:
            return low[n]
    return None


def _mock(crop: dict, state: str, district: str | None) -> list[dict]:
    from datetime import date
    base = crop["sample_price"]
    today = date.today().isoformat()
    rows = []
    for i in range(1, 6):
        h = int(hashlib.md5(f"{crop['id']}-{state}-{i}-{today}".encode()).hexdigest(), 16)
        modal = round(base * (0.92 + (h % 17) / 100))
        rows.append({
            "market": f"Sample mandi {i}", "district": district if i == 1 and district else f"Sample district {i}",
            "variety": "Sample", "date": today,
            "min": round(modal * 0.9), "max": round(modal * 1.1), "modal": modal,
        })
    return rows


def _live(names: list[str], state: str) -> list[dict]:
    key = os.getenv("DATAGOV_API_KEY", "")
    if not key:
        raise RuntimeError("DATAGOV_API_KEY missing")
    out: list[dict] = []
    ag_state = STATE_ALIAS.get(state, state)
    for name in names:
        recs = []
        for state_field in ("state.keyword", "state"):
            params = {"api-key": key, "format": "json", "limit": "200",
                      f"filters[{state_field}]": ag_state, "filters[commodity]": name}
            r = httpx.get(URL, params=params, timeout=20)
            r.raise_for_status()
            recs = r.json().get("records", [])
            if recs:
                break
        for x in recs:
            modal = _num(_pick(x, "modal_price", "modal price"))
            if modal is None:
                continue
            out.append({
                "market": _pick(x, "market") or "", "district": _pick(x, "district") or "",
                "variety": _pick(x, "variety") or "", "date": _pick(x, "arrival_date", "arrival date") or "",
                "min": _num(_pick(x, "min_price", "min price")), "max": _num(_pick(x, "max_price", "max price")),
                "modal": modal,
            })
    return out


def prices(crop_id: int, state: str, district: str | None) -> dict:
    crop = commodity(crop_id)
    if not crop:
        return {"error": "bad_crop"}
    provider = os.getenv("MARKET_PROVIDER", "mock")
    ck = (crop_id, state, provider)
    hit = _cache.get(ck)
    if hit and time.time() - hit[0] < TTL:
        rows, source, fallback = hit[1], hit[2], hit[3]
    else:
        source, fallback = provider, False
        if provider == "datagov":
            try:
                rows = _live(crop["agmarknet"], state)
                if not rows:
                    fallback, source, rows = True, "mock", _mock(crop, state, district)
                    fallback = True
            except Exception:
                rows, source, fallback = _mock(crop, state, district), "mock", True
        else:
            rows, source = _mock(crop, state, district), "mock"
        _cache[ck] = (time.time(), rows, source, fallback)

    d = (district or "").strip().lower()
    for r in rows:
        r["near"] = bool(d) and r["district"].strip().lower() == d
    rows = sorted(rows, key=lambda r: (not r["near"], -r["modal"]))[:30]
    modals = [r["modal"] for r in rows]
    summary = None
    if modals:
        best = max(rows, key=lambda r: r["modal"])
        summary = {"avg": round(sum(modals) / len(modals)), "low": min(modals), "high": max(modals),
                   "best_market": best["market"], "best_district": best["district"], "count": len(rows)}
    return {"source": source, "fallback": fallback, "unit": "quintal", "rows": rows, "summary": summary}
