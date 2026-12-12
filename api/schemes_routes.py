import json
import os
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter

router = APIRouter(prefix="/schemes", tags=["schemes"])
MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")


@lru_cache(maxsize=1)
def _load() -> dict:
    return json.loads((MODEL_DIR / "schemes.json").read_text(encoding="utf-8"))


@router.get("")
def schemes():
    return _load()
