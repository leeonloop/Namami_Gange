"""Multi-day forecasting service.

Uses the best model per target trained by scripts/train_models.py
(saved to models/models.pkl). Forecasting is recursive: predict day+1,
append it to history, predict day+2, ... up to 30 days. If no trained
model file exists, falls back to a linear-trend + seasonal-naive blend
so the app still runs before training.
"""
import os
import pickle
from datetime import timedelta

import numpy as np

from .data import PARAMS, station_frame
from .ml import FEATURE_BASE, TARGETS
from .wqi import category

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH = os.path.join(BASE, "models", "models.pkl")

CLAMP = {"ph": (6.0, 9.2), "do_mg_l": (1.5, 13), "bod_mg_l": (0.2, 25),
         "turbidity_ntu": (1, 800), "wqi": (2, 99)}

_bundle = None


def load_models():
    global _bundle
    if _bundle is None and os.path.exists(MODEL_PATH):
        with open(MODEL_PATH, "rb") as f:
            _bundle = pickle.load(f)
    return _bundle


def _feature_vector(history, target, next_date, distance_km):
    """history: list of dicts (oldest..newest) with PARAMS + wqi."""
    cols = FEATURE_BASE + (["wqi"] if target == "wqi" else [])
    vec = []
    for col in cols:
        vec.append(history[-1][col])
        vec.append(history[-7][col])
    tvals = [h[target] for h in history]
    vec += [tvals[-14], tvals[-30],
            float(np.mean(tvals[-7:])), float(np.std(tvals[-7:])),
            float(np.mean(tvals[-30:])),
            float(np.sum([h["rainfall_mm"] for h in history[-7:]]))]
    doy = next_date.timetuple().tm_yday
    vec += [np.sin(2 * np.pi * doy / 365.0), np.cos(2 * np.pi * doy / 365.0),
            distance_km / 2600.0]
    return np.array([vec], dtype=float)


def _trend_fallback(history, target, step):
    vals = np.array([h[target] for h in history[-30:]], dtype=float)
    x = np.arange(len(vals))
    slope, intercept = np.polyfit(x, vals, 1)
    trend = intercept + slope * (len(vals) + step - 1)
    seasonal = history[-7 + (step - 1) % 7][target] if len(history) >= 7 else vals[-1]
    return 0.55 * trend + 0.45 * seasonal


def forecast(station_id, days=7):
    days = max(1, min(30, int(days)))
    sdf = station_frame(station_id)
    if sdf is None:
        return None
    sdf = sdf.tail(60)
    history = []
    for _, r in sdf.iterrows():
        h = {p: float(r[p]) for p in PARAMS}
        h["wqi"] = float(r["wqi"])
        history.append(h)
    last_date = sdf.iloc[-1]["date"].date()
    distance = float(sdf.iloc[-1]["distance_from_source_km"])
    bundle = load_models()
    out = []
    for step in range(1, days + 1):
        next_date = last_date + timedelta(days=step)
        pred = {}
        for target in TARGETS:
            if bundle and target in bundle["models"]:
                model = bundle["models"][target]
                value = float(model.predict(
                    _feature_vector(history, target, next_date, distance))[0])
                rmse = bundle["metrics"][target]["models"][bundle["metrics"][target]["best_model"]]["rmse"]
            else:
                value = _trend_fallback(history, target, step)
                rmse = 0.08 * max(1.0, abs(value))
            lo, hi = CLAMP[target]
            pred[target] = (max(lo, min(hi, value)), rmse * np.sqrt(step))
        # build next history row: predicted targets + carried-forward others
        nxt = dict(history[-1])
        for target in TARGETS:
            nxt[target] = pred[target][0]
        history.append(nxt)
        wqi = round(pred["wqi"][0], 1)
        out.append({
            "date": str(next_date), "horizon_days": step,
            "wqi": wqi, "category": category(wqi),
            "wqi_ci_low": round(max(0, wqi - 1.96 * pred["wqi"][1]), 1),
            "wqi_ci_high": round(min(100, wqi + 1.96 * pred["wqi"][1]), 1),
            **{t: round(pred[t][0], 2) for t in TARGETS if t != "wqi"},
            "model": (bundle["metrics"]["wqi"]["best_model"] if bundle else "trend+seasonal fallback"),
        })
    return {"station_id": station_id, "station_name": sdf.iloc[-1]["station_name"],
            "generated_from": str(last_date), "days": days, "forecast": out}
