"""Dataset loading + cleaning pipeline.

Cleaning steps (interview talking point):
  1. parse dates, sort by station/date
  2. physical-range clipping to remove sensor-glitch outliers
  3. missing values: forward-fill within station (max 3 days), then
     station median - never fill across stations
  4. compute WQI for every row
"""
import os

import numpy as np
import pandas as pd

from .wqi import compute_wqi

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(BASE, "data", "ganga_water_quality.csv")

PARAMS = ["ph", "do_mg_l", "bod_mg_l", "cod_mg_l", "turbidity_ntu", "tds_mg_l",
          "temperature_c", "ammonia_mg_l", "total_coliform_mpn_100ml",
          "flow_m3_s", "rainfall_mm"]

# physically plausible ranges; values outside are treated as sensor outliers
RANGES = {"ph": (5.0, 10.0), "do_mg_l": (0, 15), "bod_mg_l": (0, 40),
          "cod_mg_l": (0, 120), "turbidity_ntu": (0, 1000), "tds_mg_l": (0, 2000),
          "temperature_c": (0, 45), "ammonia_mg_l": (0, 8),
          "total_coliform_mpn_100ml": (0, 2_000_000), "flow_m3_s": (0, 60000),
          "rainfall_mm": (0, 400)}

_cache = None


def load_dataset():
    global _cache
    if _cache is not None:
        return _cache
    df = pd.read_csv(CSV_PATH, parse_dates=["date"])
    df = df.sort_values(["station_id", "date"]).reset_index(drop=True)
    for col, (lo, hi) in RANGES.items():
        df.loc[(df[col] < lo) | (df[col] > hi), col] = np.nan
    df[PARAMS] = df.groupby("station_id")[PARAMS].transform(
        lambda s: s.ffill(limit=3).fillna(s.median()))
    wqi = df.apply(lambda r: compute_wqi({p: r[p] for p in PARAMS})[0], axis=1)
    df["wqi"] = wqi
    _cache = df
    return df


def stations():
    df = load_dataset()
    meta = (df.groupby("station_id")
              .agg(station_name=("station_name", "first"), state=("state", "first"),
                   latitude=("latitude", "first"), longitude=("longitude", "first"),
                   distance_from_source_km=("distance_from_source_km", "first"),
                   records=("date", "count"), last_date=("date", "max"))
              .reset_index().sort_values("distance_from_source_km"))
    out = []
    for _, r in meta.iterrows():
        latest = df[df.station_id == r.station_id].iloc[-1]
        wqi, cat, _ = compute_wqi({p: latest[p] for p in PARAMS})
        out.append({"station_id": r.station_id, "station_name": r.station_name,
                    "state": r.state, "latitude": r.latitude, "longitude": r.longitude,
                    "distance_from_source_km": int(r.distance_from_source_km),
                    "records": int(r.records), "last_date": str(r.last_date.date()),
                    "latest_wqi": wqi, "latest_category": cat})
    return out


def station_frame(station_id):
    df = load_dataset()
    sdf = df[df.station_id == station_id]
    return sdf if len(sdf) else None


def row_to_dict(row):
    d = {"date": str(row["date"].date()), "station_id": row["station_id"],
         "station_name": row["station_name"], "season": row["season"]}
    for p in PARAMS:
        d[p] = None if pd.isna(row[p]) else round(float(row[p]), 2)
    return d
