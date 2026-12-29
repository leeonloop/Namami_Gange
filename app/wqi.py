"""Water Quality Index (WQI): weighted sub-index method, score 0-100.

Each parameter maps to a 0-100 sub-score using CPCB/WHO-style thresholds,
then a weighted average gives the final WQI. Higher = cleaner.
Weights reflect health/ecology importance: DO and BOD dominate.
"""

WEIGHTS = {"do_mg_l": 0.25, "bod_mg_l": 0.22, "ph": 0.15,
           "turbidity_ntu": 0.13, "tds_mg_l": 0.10,
           "ammonia_mg_l": 0.10, "total_coliform_mpn_100ml": 0.05}


def _interp(x, points):
    """Piecewise-linear interpolation over sorted (value, score) points."""
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return points[-1][1]


def sub_scores(row):
    """row: dict with parameter values (may contain None)."""
    import math
    s = {}
    if row.get("do_mg_l") is not None:
        s["do_mg_l"] = _interp(row["do_mg_l"], [(0, 0), (3, 25), (5, 55), (6, 75), (8, 95), (10, 100)])
    if row.get("bod_mg_l") is not None:
        s["bod_mg_l"] = _interp(row["bod_mg_l"], [(0, 100), (2, 90), (3, 75), (5, 50), (8, 28), (12, 12), (20, 0)])
    if row.get("ph") is not None:
        s["ph"] = _interp(row["ph"], [(5.5, 10), (6.5, 65), (7.0, 95), (7.5, 100), (8.5, 85), (9.0, 50), (9.5, 15)])
    if row.get("turbidity_ntu") is not None:
        s["turbidity_ntu"] = _interp(row["turbidity_ntu"], [(0, 100), (5, 92), (25, 72), (50, 52), (100, 32), (250, 14), (500, 0)])
    if row.get("tds_mg_l") is not None:
        s["tds_mg_l"] = _interp(row["tds_mg_l"], [(0, 95), (250, 92), (500, 75), (800, 48), (1200, 20), (2000, 0)])
    if row.get("ammonia_mg_l") is not None:
        s["ammonia_mg_l"] = _interp(row["ammonia_mg_l"], [(0, 100), (0.2, 88), (0.5, 65), (1.0, 40), (2.0, 16), (4.0, 0)])
    if row.get("total_coliform_mpn_100ml") is not None:
        log_c = math.log10(max(1.0, row["total_coliform_mpn_100ml"]))
        s["total_coliform_mpn_100ml"] = _interp(log_c, [(1, 100), (2, 88), (2.7, 70), (3.7, 42), (4.7, 18), (6, 0)])
    return s


def category(wqi):
    if wqi >= 80:
        return "Good"
    if wqi >= 60:
        return "Moderate"
    if wqi >= 40:
        return "Poor"
    return "Very Poor"


def compute_wqi(row):
    """Return (wqi, category, sub_scores). Missing params are re-weighted out."""
    s = sub_scores(row)
    if not s:
        return None, "Unknown", {}
    total_w = sum(WEIGHTS[k] for k in s)
    wqi = sum(s[k] * WEIGHTS[k] for k in s) / total_w
    return round(wqi, 1), category(wqi), {k: round(v, 1) for k, v in s.items()}


def suitability(row):
    """CPCB designated-best-use style checks (simplified, for guidance only)."""
    ph, do, bod = row.get("ph"), row.get("do_mg_l"), row.get("bod_mg_l")
    coli = row.get("total_coliform_mpn_100ml")
    def ok(*conds):
        return all(c for c in conds if c is not None) and any(c is not None for c in conds)
    return {
        "drinking_after_treatment": ok(ph and 6.5 <= ph <= 8.5, do and do >= 4, bod and bod <= 3),
        "bathing": ok(ph and 6.5 <= ph <= 8.5, do and do >= 5, bod and bod <= 3,
                      coli and coli <= 2500),
        "irrigation": ok(ph and 6.0 <= ph <= 8.5, row.get("tds_mg_l") and row["tds_mg_l"] <= 1500),
        "aquatic_life": ok(do and do >= 4, ph and 6.5 <= ph <= 8.5),
    }


def alerts(row):
    """Threshold alerts a monitoring dashboard would raise."""
    out = []
    if row.get("do_mg_l") is not None and row["do_mg_l"] < 4:
        out.append({"level": "critical", "message": f"Dissolved oxygen critically low ({row['do_mg_l']} mg/L < 4): aquatic life at risk"})
    elif row.get("do_mg_l") is not None and row["do_mg_l"] < 5:
        out.append({"level": "warning", "message": f"Dissolved oxygen low ({row['do_mg_l']} mg/L < 5): below bathing standard"})
    if row.get("bod_mg_l") is not None and row["bod_mg_l"] > 6:
        out.append({"level": "critical", "message": f"BOD very high ({row['bod_mg_l']} mg/L > 6): heavy organic pollution"})
    elif row.get("bod_mg_l") is not None and row["bod_mg_l"] > 3:
        out.append({"level": "warning", "message": f"BOD above bathing limit ({row['bod_mg_l']} mg/L > 3)"})
    if row.get("ph") is not None and not (6.5 <= row["ph"] <= 8.5):
        out.append({"level": "warning", "message": f"pH outside 6.5-8.5 range ({row['ph']})"})
    if row.get("ammonia_mg_l") is not None and row["ammonia_mg_l"] > 1.0:
        out.append({"level": "warning", "message": f"Ammonia high ({row['ammonia_mg_l']} mg/L): possible sewage/industrial input"})
    if row.get("turbidity_ntu") is not None and row["turbidity_ntu"] > 100:
        out.append({"level": "info", "message": f"Turbidity very high ({row['turbidity_ntu']} NTU): monsoon sediment or runoff"})
    return out
