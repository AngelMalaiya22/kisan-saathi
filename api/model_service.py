"""Crop model + explanations.

Explanations are exact Shapley values (the idea behind SHAP) computed over the 9 farmer-facing
inputs. The one-hot columns (soil type, crop type, season) are each treated as ONE input, so the
farmer sees "Soil type" and not 34 separate columns. We do it with numpy only, so the server does not
need the heavy `shap` package (Render's free plan has 512 MB of memory).
"""
import csv
import json
import math
import os
import re
import warnings
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np

MODEL_DIR = Path(os.getenv("MODEL_DIR") or Path(__file__).parent / "model")
EXPLAIN_BACKGROUND = int(os.getenv("EXPLAIN_BACKGROUND", "8"))
TOP_K = 5
FACTORS_SHOWN = 4

NUM_COLS = {"ph": "SOIL_PH", "temp": "TEMP", "humidity": "RELATIVE_HUMIDITY", "n": "N", "p": "P", "k": "K"}

# The model was trained on the dataset's own N, P, K scale (about 24-166 for N, 20-98 for P, 20-129 for K),
# not on the kg/ha numbers printed on a soil health card. We convert soil-card values to the model scale
# using the Soil Health Card ratings (low / medium / high). ASSUMPTION: have an agronomist confirm this.
#            soil card kg/ha  ->  model scale
SCALE = {
    "n": ([0, 280, 560, 840], [24, 60, 110, 166]),
    "p": ([0, 10, 25, 50], [20, 40, 70, 98]),
    "k": ([0, 108, 280, 560], [20, 50, 90, 129]),
}


def to_model_scale(key: str, value: float) -> float:
    xs, ys = SCALE[key]
    return float(np.interp(value, xs, ys))


def norm_soil(col: str) -> str:
    s = col[len("SOIL_"):].replace("\xa0", " ")
    return re.sub(r"\s+", " ", s).strip().lower()


class Group:
    """One farmer-facing input."""

    def __init__(self, key, kind, col=None, variants=None, all_cols=None):
        self.key = key
        self.kind = kind            # "num" or "cat"
        self.col = col              # numeric: column index
        self.variants = variants or []  # categorical: column indexes that all mean the same choice
        self.all_cols = all_cols or []  # categorical: every column of that family (cleared first)
        self.value = None


class CropModel:
    def __init__(self):
        path = MODEL_DIR / "rf_model.joblib"
        if not path.exists():
            raise FileNotFoundError(f"Model file not found: {path}")
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            self.rf = joblib.load(path)
        cols = getattr(self.rf, "feature_names_in_", None)
        if cols is None:
            meta = json.loads((MODEL_DIR / "meta.json").read_text(encoding="utf-8"))
            cols = meta["columns"]
        self.cols = [str(c) for c in cols]
        self.classes = [int(c) for c in self.rf.classes_]
        self.n_classes = len(self.classes)

        self.num_idx = {k: self.cols.index(c) for k, c in NUM_COLS.items()}
        self.type_cols = {c[len("TYPE_OF_CROP_"):]: i for i, c in enumerate(self.cols) if c.startswith("TYPE_OF_CROP_")}
        self.season_cols = {c[len("SEASON_"):]: i for i, c in enumerate(self.cols) if c.startswith("SEASON_")}
        self.soil_all = [i for i, c in enumerate(self.cols) if c.startswith("SOIL_") and c != "SOIL_PH"]
        self.soil_groups: dict[str, list[int]] = {}
        for i in self.soil_all:
            self.soil_groups.setdefault(norm_soil(self.cols[i]), []).append(i)
        self.type_all = list(self.type_cols.values())
        self.season_all = list(self.season_cols.values())

        self.ranges = self._ranges()
        self.background = self._background()
        labels = json.loads((Path(__file__).parent / "model" / "crop_labels.json").read_text(encoding="utf-8"))
        self.crops = {int(c["id"]): c for c in labels}

    # ---------- setup helpers ----------
    def _ranges(self):
        meta_path = MODEL_DIR / "meta.json"
        if meta_path.exists():
            meta = json.loads(meta_path.read_text(encoding="utf-8")).get("numeric", {})
            if all(c in meta for c in NUM_COLS.values()):
                return {k: (meta[c]["min"], meta[c]["max"]) for k, c in NUM_COLS.items()}
        # Fallback: read the range the trees were split on
        found = {k: [] for k in NUM_COLS}
        inv = {v: k for k, v in self.num_idx.items()}
        for est in self.rf.estimators_:
            t = est.tree_
            for f, thr in zip(t.feature, t.threshold):
                if f in inv:
                    found[inv[f]].append(thr)
        return {k: (float(min(v)), float(max(v))) for k, v in found.items()}

    def _background(self):
        """A few typical rows the explanation compares against."""
        n = len(self.cols)
        path = MODEL_DIR / "background.csv"
        if path.exists():
            with open(path, encoding="utf-8", newline="") as f:
                rows = list(csv.DictReader(f))
            if rows and all(c in rows[0] for c in self.cols):
                step = max(1, len(rows) // EXPLAIN_BACKGROUND)
                pick = rows[::step][:EXPLAIN_BACKGROUND]
                def num(x):
                    return 1.0 if x == "True" else 0.0 if x == "False" else float(x)

                return np.array([[num(r[c]) for c in self.cols] for r in pick], dtype=np.float32)
        # No file yet: make neutral rows (random numbers inside the real ranges, random categories)
        rng = np.random.RandomState(7)
        bg = np.zeros((EXPLAIN_BACKGROUND, n), dtype=np.float32)
        soil_choices = list(self.soil_groups.values())
        for r in range(EXPLAIN_BACKGROUND):
            for k, idx in self.num_idx.items():
                lo, hi = self.ranges[k]
                bg[r, idx] = rng.uniform(lo, hi)
            bg[r, rng.choice(self.type_all)] = 1
            bg[r, rng.choice(self.season_all)] = 1
            grp = soil_choices[rng.randint(len(soil_choices))]
            bg[r, grp[rng.randint(len(grp))]] = 1
        return bg

    # ---------- options for the screen ----------
    def has_soil(self, key): return key in self.soil_groups
    def has_type(self, key): return key in self.type_cols
    def has_season(self, key): return key in self.season_cols

    # ---------- prediction + explanation ----------
    def recommend(self, values: dict, crop_type, season, soil):
        """values: ph, temp, humidity, n, p, k already on the MODEL scale."""
        players: list[Group] = []
        for key, idx in self.num_idx.items():
            g = Group(key, "num", col=idx)
            g.value = float(values[key])
            players.append(g)
        if crop_type:
            players.append(Group("crop_type", "cat", variants=[self.type_cols[crop_type]], all_cols=self.type_all))
        if season:
            players.append(Group("season", "cat", variants=[self.season_cols[season]], all_cols=self.season_all))
        if soil:
            players.append(Group("soil_type", "cat", variants=self.soil_groups[soil], all_cols=self.soil_all))

        n = len(players)
        bg = self.background
        B = len(bg)
        L = max([len(p.variants) for p in players if p.kind == "cat"] or [1])

        blocks, weights, starts = [], [], []
        pos = 0
        for mask in range(1 << n):
            multi = any((mask >> i) & 1 and players[i].kind == "cat" and len(players[i].variants) > 1 for i in range(n))
            scen = range(L) if multi else [0]
            starts.append(pos)
            for s in scen:
                X = bg.copy()
                for i, p in enumerate(players):
                    if (mask >> i) & 1:
                        if p.kind == "num":
                            X[:, p.col] = p.value
                        else:
                            X[:, p.all_cols] = 0
                            X[:, p.variants[s % len(p.variants)]] = 1
                blocks.append(X)
                weights.append(np.full(B, 1.0 / (B * len(scen)), dtype=np.float64))
                pos += B

        X = np.vstack(blocks)
        w = np.concatenate(weights)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            proba = self.rf.predict_proba(X)
        v = np.add.reduceat(proba * w[:, None], np.array(starts), axis=0)  # (2^n, classes)

        fact = [math.factorial(k) for k in range(n + 1)]
        phi = np.zeros((n, self.n_classes))
        for i in range(n):
            bit = 1 << i
            for mask in range(1 << n):
                if mask & bit:
                    continue
                k = bin(mask).count("1")
                phi[i] += fact[k] * fact[n - k - 1] / fact[n] * (v[mask | bit] - v[mask])

        full = v[(1 << n) - 1]
        order = np.argsort(-full)[:TOP_K]
        results = []
        for c in order:
            label = self.crops.get(self.classes[c], {"en": f"Crop {self.classes[c]}", "hi": f"फसल {self.classes[c]}"})
            factors = sorted(
                ({"key": players[i].key, "effect": float(phi[i, c])} for i in range(n)),
                key=lambda f: -abs(f["effect"]),
            )[:FACTORS_SHOWN]
            results.append({
                "id": self.classes[c],
                "name_en": label["en"],
                "name_hi": label["hi"],
                "probability": float(full[c]),
                "base": float(v[0][c]),
                "factors": factors,
            })
        return results


@lru_cache(maxsize=1)
def get_model() -> CropModel:
    return CropModel()


def model_status() -> dict:
    path = MODEL_DIR / "rf_model.joblib"
    return {
        "model_file": path.exists(),
        "background_file": (MODEL_DIR / "background.csv").exists(),
        "meta_file": (MODEL_DIR / "meta.json").exists(),
        "crop_profiles_file": (MODEL_DIR / "crop_profiles.csv").exists(),
        "fertilizer_rules_file": (MODEL_DIR / "fertilizer_rules.json").exists(),
    }
