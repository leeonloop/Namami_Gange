#!/usr/bin/env python3
"""
Generate a large, realistic SYNTHETIC Ganga water-quality dataset.

Honest labelling: this is NOT real CPCB data. It is modelled on published
CPCB Ganga monitoring patterns:
  * water quality degrades downstream (clean at Gangotri/Haridwar, stressed
    at Kanpur/Varanasi/Patna/Kolkata due to urban + industrial load),
  * monsoon (Jun-Sep) raises flow, turbidity and coliform, dilutes TDS,
  * winter raises dissolved oxygen, summer lowers it,
  * festival bathing (Makar Sankranti, Chhath, Diwali period) spikes
    BOD / coliform / turbidity for a few days,
  * occasional industrial discharge events spike COD / ammonia / BOD.
Seeded and reproducible. To use real data later, replace the CSV with CPCB
exports keeping the same columns (see data/DATA_DICTIONARY.md).
"""
import csv
import math
import os
import random
from datetime import date, timedelta

SEED = 42
START = date(2021, 1, 1)
DAYS = 1826  # 2021-01-01 .. 2025-12-31 (5 years incl. leap year)

# id, name, state, lat, lon, km from Gangotri, pollution load 0..1
STATIONS = [
    ("gangotri",   "Gangotri",   "Uttarakhand",   30.9947, 78.9398,    0, 0.02),
    ("uttarkashi", "Uttarkashi", "Uttarakhand",   30.7268, 78.4354,  100, 0.08),
    ("rishikesh",  "Rishikesh",  "Uttarakhand",   30.0869, 78.2676,  260, 0.15),
    ("haridwar",   "Haridwar",   "Uttarakhand",   29.9457, 78.1642,  310, 0.22),
    ("bijnor",     "Bijnor",     "Uttar Pradesh", 29.3724, 78.1350,  430, 0.30),
    ("kanpur",     "Kanpur",     "Uttar Pradesh", 26.4499, 80.3319,  950, 0.85),
    ("prayagraj",  "Prayagraj",  "Uttar Pradesh", 25.4358, 81.8463, 1180, 0.70),
    ("varanasi",   "Varanasi",   "Uttar Pradesh", 25.3176, 82.9739, 1340, 0.80),
    ("patna",      "Patna",      "Bihar",         25.5941, 85.1376, 1750, 0.75),
    ("bhagalpur",  "Bhagalpur",  "Bihar",         25.2425, 86.9842, 1980, 0.60),
    ("farakka",    "Farakka",    "West Bengal",   24.8000, 87.9167, 2220, 0.55),
    ("murshidabad","Murshidabad","West Bengal",   24.1800, 88.2700, 2350, 0.58),
    ("kolkata",    "Kolkata",    "West Bengal",   22.5726, 88.3639, 2525, 0.82),
    ("diamond_harbour", "Diamond Harbour", "West Bengal", 22.1900, 88.1900, 2600, 0.65),
]

# festival windows (month, day, length_days, intensity): bathing / immersion
FESTIVALS = [(1, 14, 4, 1.0), (10, 20, 6, 0.8), (11, 1, 5, 1.2), (2, 15, 3, 0.7)]


def season_of(month):
    if month in (6, 7, 8, 9):
        return "monsoon"
    if month in (10, 11):
        return "post-monsoon"
    if month in (12, 1, 2):
        return "winter"
    return "summer"


def festival_intensity(d):
    total = 0.0
    for m, day, length, inten in FESTIVALS:
        start = date(d.year, m, day)
        if start <= d < start + timedelta(days=length):
            total += inten
    return total


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def main():
    rng = random.Random(SEED)
    out = os.path.join(os.path.dirname(__file__), "..", "data", "ganga_water_quality.csv")
    rows = []
    for sid, name, state, lat, lon, km, load in STATIONS:
        # AR(1) state so consecutive days are correlated, like real rivers
        ar = {k: 0.0 for k in ("do", "bod", "turb", "ph", "tds")}
        event_days_left = 0
        for i in range(DAYS):
            d = START + timedelta(days=i)
            doy = d.timetuple().tm_yday
            season = season_of(d.month)
            monsoon = 1.0 if season == "monsoon" else 0.0
            # smooth annual cycles
            temp_cycle = math.sin(2 * math.pi * (doy - 100) / 365.0)
            rainfall = 0.0
            if season == "monsoon":
                rainfall = max(0.0, rng.gauss(18, 22)) if rng.random() < 0.65 else rng.uniform(0, 3)
            elif rng.random() < 0.08:
                rainfall = rng.uniform(0, 8)
            fest = festival_intensity(d)
            # rare industrial discharge event (more likely at high-load stations)
            if event_days_left == 0 and rng.random() < 0.004 + 0.01 * load:
                event_days_left = rng.randint(2, 5)
            event = 1.0 if event_days_left > 0 else 0.0
            if event_days_left > 0:
                event_days_left -= 1

            for k in ar:
                ar[k] = 0.72 * ar[k] + rng.gauss(0, 1)

            temperature = clamp(21 + 8.5 * temp_cycle - 2.5 * monsoon + 0.002 * km + rng.gauss(0, 1.2), 4, 38)
            flow = max(20.0, (60 + 0.55 * km) * (1 + 2.6 * monsoon * (0.6 + rainfall / 40.0))
                       * (1 + 0.15 * math.sin(2 * math.pi * doy / 365.0)) * rng.uniform(0.85, 1.15))
            ph = clamp(7.55 + 0.25 * (1 - load) - 0.18 * load + 0.10 * ar["ph"] + rng.gauss(0, 0.08), 6.2, 8.9)
            do = clamp(9.2 - 4.6 * load - 0.055 * (temperature - 15) + 0.7 * monsoon
                       - 0.5 * fest * load - 1.1 * event + 0.35 * ar["do"] + rng.gauss(0, 0.25), 1.8, 12.5)
            bod = clamp(0.9 + 6.5 * load + 1.6 * fest * (0.3 + load) + 3.2 * event
                        - 0.8 * monsoon + 0.5 * ar["bod"] + rng.gauss(0, 0.35), 0.3, 22)
            cod = clamp(bod * rng.uniform(2.1, 2.9) + 4 * event + rng.gauss(0, 1.5), 2, 65)
            turbidity = clamp(6 + 55 * load + 130 * monsoon * (0.4 + rainfall / 35.0)
                              + 18 * fest + 9 * ar["turb"] + rng.gauss(0, 6), 1, 650)
            tds = clamp(120 + 330 * load - 85 * monsoon + 28 * ar["tds"] + rng.gauss(0, 14), 45, 950)
            ammonia = clamp(0.03 + 1.15 * load ** 2 + 0.9 * event + rng.gauss(0, 0.08), 0.01, 4.5)
            coliform = clamp(10 ** (2.1 + 2.5 * load + 0.55 * monsoon + 0.5 * fest
                                    + rng.gauss(0, 0.28)), 40, 900000)

            vals = [ph, do, bod, cod, turbidity, tds, temperature, ammonia, coliform, flow, rainfall]
            # inject outliers (sensor glitches) in ~0.3% of numeric cells
            vals = [v * rng.uniform(2.5, 4.0) if rng.random() < 0.003 else v for v in vals]
            # inject missing values in ~1.5% of numeric cells
            vals = ["" if rng.random() < 0.015 else round(v, 2) for v in vals]

            rows.append([d.isoformat(), sid, name, state, lat, lon, km] + vals + [season])

    rows.sort(key=lambda r: (r[0], r[6]))
    header = ["date", "station_id", "station_name", "state", "latitude", "longitude",
              "distance_from_source_km", "ph", "do_mg_l", "bod_mg_l", "cod_mg_l",
              "turbidity_ntu", "tds_mg_l", "temperature_c", "ammonia_mg_l",
              "total_coliform_mpn_100ml", "flow_m3_s", "rainfall_mm", "season"]
    with open(out, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    print(f"Wrote {len(rows)} rows x {len(header)} cols to {os.path.normpath(out)}")


if __name__ == "__main__":
    main()
