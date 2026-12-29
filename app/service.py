"""Shared service layer used by both the stdlib server and FastAPI app."""
import json
import os

from .data import PARAMS, load_dataset, row_to_dict, station_frame, stations
from .forecast import forecast as forecast_service
from .llm import chat as llm_chat
from .ml import detect_anomalies
from .rag import get_index
from .wqi import alerts, compute_wqi, suitability

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def health():
    df = load_dataset()
    return {"status": "ok", "service": "namami-gange-ml-rag",
            "dataset_rows": int(len(df)), "stations": int(df.station_id.nunique()),
            "date_range": [str(df.date.min().date()), str(df.date.max().date())],
            "knowledge_chunks": len(get_index().chunks),
            "data_note": "Synthetic demo data modelled on CPCB patterns, not real CPCB data"}


def list_stations():
    return {"stations": stations()}


def current(station_id):
    sdf = station_frame(station_id)
    if sdf is None:
        return None
    row = sdf.iloc[-1]
    values = {p: float(row[p]) for p in PARAMS}
    wqi, cat, subs = compute_wqi(values)
    history = [row_to_dict(r) | {"wqi": round(float(r["wqi"]), 1)}
               for _, r in sdf.tail(30).iterrows()]
    return {"station": row_to_dict(row), "wqi": wqi, "category": cat,
            "sub_scores": subs, "suitability": suitability(values),
            "alerts": alerts(values), "history_30d": history}


def forecast(station_id, days=7):
    return forecast_service(station_id, days)


def anomalies(station_id):
    sdf = station_frame(station_id)
    if sdf is None:
        return None
    return {"station_id": station_id, "anomalies": detect_anomalies(sdf.tail(365))}


def metrics():
    path = os.path.join(BASE, "results", "metrics.json")
    if not os.path.exists(path):
        return {"error": "models not trained yet; run python3 scripts/train_models.py"}
    with open(path) as f:
        return json.load(f)


def chat(question, station_id=None):
    facts = ""
    if station_id:
        cur = current(station_id)
        if cur:
            s = cur["station"]
            fc = forecast(station_id, 7)
            facts = (f"Latest data for {s['station_name']} on {s['date']}: "
                     f"WQI {cur['wqi']} ({cur['category']}), pH {s['ph']}, "
                     f"DO {s['do_mg_l']} mg/L, BOD {s['bod_mg_l']} mg/L, "
                     f"turbidity {s['turbidity_ntu']} NTU, ammonia {s['ammonia_mg_l']} mg/L, "
                     f"coliform {s['total_coliform_mpn_100ml']} MPN/100ml. "
                     "Suitability: " + ", ".join(f"{k}={'yes' if v else 'no'}" for k, v in cur["suitability"].items()) + ". "
                     f"7-day WQI forecast: {[f['wqi'] for f in fc['forecast']]}.")
    return llm_chat(question, facts)


# ------------------------------------------------------- accounts / admin
from . import accounts  # noqa: E402


def _station_ids():
    return {s["station_id"] for s in stations()}


def _generated_station_alerts(station_id):
    """Live alerts for a subscribed station: threshold + recent anomalies."""
    cur = current(station_id)
    if not cur:
        return []
    name = cur["station"]["station_name"]
    out = [{"title": f"{name} water quality alert", "message": a["message"],
            "level": a.get("level", "warning"), "station_name": name}
           for a in cur["alerts"]]
    for anomaly in anomalies(station_id)["anomalies"][:3]:
        out.append({"title": f"{name} anomaly detected",
                    "message": anomaly["message"], "level": "warning",
                    "station_name": name})
    return out


def admin_stats(token):
    counts = accounts.admin_counts(token)  # raises 403 for non-admins
    df = load_dataset()
    summary = []
    raw = metrics()
    for target, info in raw.get("one_day_ahead", {}).items():
        best = info["best_model"]
        summary.append({"target": target, "best_model": best,
                        "rmse": info["models"][best]["rmse"],
                        "r2": info["models"][best]["r2"]})
    return {**counts, "total_stations": int(df.station_id.nunique()),
            "dataset_rows": int(len(df)),
            "date_range": [str(df.date.min().date()),
                           str(df.date.max().date())],
            "metrics_summary": summary}


def admin_anomalies(token, limit=50):
    accounts.require_admin(token)
    out = []
    for station in stations():
        for anomaly in anomalies(station["station_id"])["anomalies"]:
            out.append({**anomaly, "station_id": station["station_id"],
                        "station_name": station["station_name"]})
    out.sort(key=lambda a: a["date"], reverse=True)
    return {"anomalies": out[:limit]}


def chat_with_history(question, station_id=None, token=None):
    """Public chat; if logged in, the Q&A is saved to chat history."""
    result = chat(question, station_id)
    if token:
        user = accounts.authenticate(token)
        accounts.save_chat(user["id"], question, result.get("answer", ""),
                           station_id)
    return result
