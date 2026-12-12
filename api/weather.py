"""Weather adapter. Choose the source with WEATHER_PROVIDER:
  openmeteo   (default) no key needed. Free tier is for NON-COMMERCIAL use only.
  openweather needs OPENWEATHER_API_KEY (free plan: current weather + 5 day forecast)
  mock        typical monthly values, for testing without internet
If the live service fails we fall back to mock values and say so (source = "mock", fallback = true).
"""
import os
import time
from collections import defaultdict
from datetime import date, datetime, timedelta

import httpx

CACHE_SECONDS = 1800
_cache: dict = {}

# Typical (average) values for central Uttar Pradesh, used when no live data is available
TEMP = {1: 15, 2: 18, 3: 24, 4: 30, 5: 34, 6: 33, 7: 29, 8: 28, 9: 28, 10: 25, 11: 20, 12: 16}
HUMIDITY = {1: 60, 2: 50, 3: 40, 4: 30, 5: 30, 6: 45, 7: 75, 8: 80, 9: 75, 10: 55, 11: 55, 12: 60}


def provider() -> str:
    return os.getenv("WEATHER_PROVIDER", "openmeteo").strip().lower()


def _mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def _mock() -> dict:
    m = datetime.now().month
    monsoon = 6 <= m <= 9
    days = []
    for i in range(7):
        d = date.today() + timedelta(days=i)
        days.append({"date": d.isoformat(), "temp_avg": float(TEMP[m]), "hum_avg": float(HUMIDITY[m]), "rain_mm": 6.0 if (monsoon and i % 3 == 0) else 0.0})
    return {"source": "mock", "current": {"temp": float(TEMP[m]), "humidity": float(HUMIDITY[m])}, "days": days}


def _daily(rows):
    """rows: (date_string, temp, humidity, rain_mm) -> one row per day"""
    by_day = defaultdict(lambda: ([], [], []))
    for d, t, h, r in rows:
        by_day[d][0].append(t)
        by_day[d][1].append(h)
        by_day[d][2].append(r)
    out = []
    for d in sorted(by_day)[:7]:
        t, h, r = by_day[d]
        out.append({
            "date": d,
            "temp_avg": round(_mean(t), 1),
            "hum_avg": round(_mean(h), 1),
            "rain_mm": round(sum(x for x in r if x is not None), 1),
        })
    return out


def _openmeteo(lat: float, lng: float) -> dict:
    r = httpx.get(
        "https://api.open-meteo.com/v1/forecast",
        params={
            "latitude": lat, "longitude": lng,
            "current": "temperature_2m,relative_humidity_2m",
            "hourly": "temperature_2m,relative_humidity_2m,precipitation",
            "forecast_days": 7, "timezone": "auto",
        },
        timeout=8,
    )
    r.raise_for_status()
    j = r.json()
    h = j["hourly"]
    rows = [(t[:10], tp, hm, pr) for t, tp, hm, pr in zip(h["time"], h["temperature_2m"], h["relative_humidity_2m"], h["precipitation"])]
    return {
        "source": "openmeteo",
        "current": {"temp": float(j["current"]["temperature_2m"]), "humidity": float(j["current"]["relative_humidity_2m"])},
        "days": _daily(rows),
    }


def _openweather(lat: float, lng: float) -> dict:
    key = os.getenv("OPENWEATHER_API_KEY", "").strip()
    if not key:
        raise RuntimeError("OPENWEATHER_API_KEY is not set")
    base = "https://api.openweathermap.org/data/2.5"
    q = {"lat": lat, "lon": lng, "appid": key, "units": "metric"}
    cur = httpx.get(f"{base}/weather", params=q, timeout=8)
    cur.raise_for_status()
    fc = httpx.get(f"{base}/forecast", params=q, timeout=8)
    fc.raise_for_status()
    c = cur.json()
    rows = [
        (it["dt_txt"][:10], it["main"]["temp"], it["main"]["humidity"], (it.get("rain") or {}).get("3h", 0.0))
        for it in fc.json()["list"]
    ]
    return {
        "source": "openweather",
        "current": {"temp": float(c["main"]["temp"]), "humidity": float(c["main"]["humidity"])},
        "days": _daily(rows),
    }


def forecast(lat: float, lng: float) -> dict:
    p = provider()
    key = (round(lat, 2), round(lng, 2), p)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    try:
        data = _mock() if p == "mock" else _openweather(lat, lng) if p == "openweather" else _openmeteo(lat, lng)
    except Exception:
        data = _mock()
        data["fallback"] = True
        return data  # do not cache a fallback, so the next request tries the live service again
    _cache[key] = (time.time(), data)
    return data


def current(lat: float, lng: float) -> dict:
    f = forecast(lat, lng)
    return {"temp": round(f["current"]["temp"], 1), "humidity": round(f["current"]["humidity"]), "source": f["source"]}
