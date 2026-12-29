#!/usr/bin/env python3
"""Train + evaluate models, save models/models.pkl and results/metrics.json.

Real computed metrics only - nothing is hard-coded. Time-based split:
last 20% of dates are the test set.
"""
import json
import os
import pickle
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.data import load_dataset
from app.ml import TARGETS, evaluate_target

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    df = load_dataset()
    print(f"Dataset: {len(df)} rows, {df.station_id.nunique()} stations, "
          f"{df.date.min().date()} .. {df.date.max().date()}")
    models, metrics = {}, {}
    for target in TARGETS:
        t0 = time.time()
        info, model, _ = evaluate_target(df, target, horizon=1)
        models[target], metrics[target] = model, info
        print(f"{target:16s} best={info['best_model']:15s} "
              + " ".join(f"{k}:MAE={v['mae']},RMSE={v['rmse']},R2={v['r2']}"
                         for k, v in info["models"].items())
              + f"  ({time.time()-t0:.1f}s)")
    # multi-horizon check for WQI: direct models at 7 and 30 days
    horizon_metrics = {}
    for h in (7, 30):
        info, _, _ = evaluate_target(df, "wqi", horizon=h, n_trees=25)
        horizon_metrics[str(h)] = info
        print(f"wqi horizon={h}d  " + " ".join(
            f"{k}:MAE={v['mae']},RMSE={v['rmse']},R2={v['r2']}"
            for k, v in info["models"].items()))

    os.makedirs(os.path.join(BASE, "models"), exist_ok=True)
    os.makedirs(os.path.join(BASE, "results"), exist_ok=True)
    with open(os.path.join(BASE, "models", "models.pkl"), "wb") as f:
        pickle.dump({"models": models, "metrics": metrics}, f)
    with open(os.path.join(BASE, "results", "metrics.json"), "w") as f:
        json.dump({"one_day_ahead": metrics, "wqi_multi_horizon": horizon_metrics},
                  f, indent=2, default=str)
    print("Saved models/models.pkl and results/metrics.json")


if __name__ == "__main__":
    main()
