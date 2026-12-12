import json
import os
from functools import lru_cache
from pathlib import Path

MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")


@lru_cache(maxsize=1)
def load() -> dict:
    return json.loads((MODEL_DIR / "disease_catalog.json").read_text(encoding="utf-8"))


def disease(key: str) -> dict | None:
    return next((d for d in load()["diseases"] if d["key"] == key), None)


def diseases_for_crop(crop_id: int) -> list[dict]:
    return [d for d in load()["diseases"] if d["crop_id"] == crop_id]


def crops() -> list[dict]:
    out = {}
    for d in load()["diseases"]:
        if d["crop_id"] is not None:
            out[d["crop_id"]] = {"id": d["crop_id"], "en": d["crop"]["en"], "hi": d["crop"]["hi"]}
    return sorted(out.values(), key=lambda c: c["en"])
