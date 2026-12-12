"""Leaf disease classifier adapter. Choose with DISEASE_MODEL:
  mock  (now)  gives a repeatable fake answer from the photo bytes, so the whole flow can be built and tested.
  onnx  (Stage 7) will run your real model behind the same function, nothing else changes.
"""
import hashlib
import os

import catalog

THRESHOLD = 0.85


def mode() -> str:
    return os.getenv("DISEASE_MODEL", "mock").strip().lower()


def classify(image: bytes, crop_hint: int | None = None, demo_confidence: float | None = None) -> dict:
    if mode() != "mock":
        raise NotImplementedError("The real disease model is added in Stage 7")

    pool = catalog.diseases_for_crop(crop_hint) if crop_hint else [d for d in catalog.load()["diseases"] if d["key"] != "healthy"]
    pool = pool + [catalog.disease("healthy")]
    h = int(hashlib.sha256(image).hexdigest(), 16)
    chosen = pool[h % len(pool)]
    confidence = 0.55 + ((h >> 8) % 4400) / 10000          # 0.55 to 0.99, the same photo gives the same answer
    if demo_confidence is not None:
        confidence = demo_confidence
    stage = None if chosen["key"] == "healthy" else ["early", "moderate", "severe"][(h >> 24) % 3]
    return {"disease_key": chosen["key"], "confidence": round(confidence, 3), "stage": stage}
