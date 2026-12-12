r"""Run once after you get your data.gov.in key, from the api folder:
    .venv\Scripts\python tools\check_market.py
It prints a few real records so you can see the field names and commodity names."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from dotenv import load_dotenv
load_dotenv()
import httpx, market

key = os.getenv("DATAGOV_API_KEY", "")
if not key:
    sys.exit("DATAGOV_API_KEY is empty in api\\.env")
r = httpx.get(market.URL, params={"api-key": key, "format": "json", "limit": "5"}, timeout=30)
print("HTTP", r.status_code)
data = r.json()
print("Fields:", [f.get("id") for f in data.get("fields", [])])
for rec in data.get("records", [])[:3]:
    print(json.dumps(rec, ensure_ascii=False))
names = set()
for crop in market._map().values():
    names.update(crop["agmarknet"])
print("\nTrying each commodity name in Uttar Pradesh (shows how many records):")
for n in sorted(names):
    rows = market._live([n], "Uttar Pradesh")
    print(f"  {n:40s} {len(rows)}")
