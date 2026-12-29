"""FastAPI version of the ML/RAG service (production architecture).

Run:  pip install fastapi uvicorn && uvicorn app.main:app --port 8000
The stdlib app/server.py exposes the identical API with zero installs.
"""
try:
    from fastapi import FastAPI, HTTPException
    from pydantic import BaseModel
except ImportError as exc:  # clear message instead of a stack trace
    raise SystemExit("FastAPI not installed. Run: pip install fastapi uvicorn\n"
                     "Or use the zero-dependency server: python3 run.py") from exc

from . import service

app = FastAPI(title="Namami Gange - ML/RAG Service",
              description="SIH-1694 Ganga water quality forecasting + RAG assistant")


class ChatRequest(BaseModel):
    question: str
    station_id: str | None = None


@app.get("/api/health")
def health():
    return service.health()


@app.get("/api/stations")
def stations():
    return service.list_stations()


@app.get("/api/stations/{station_id}/current")
def current(station_id: str):
    result = service.current(station_id)
    if not result:
        raise HTTPException(404, "station not found")
    return result


@app.get("/api/stations/{station_id}/forecast")
def forecast(station_id: str, days: int = 7):
    result = service.forecast(station_id, days)
    if not result:
        raise HTTPException(404, "station not found")
    return result


@app.get("/api/stations/{station_id}/anomalies")
def anomalies(station_id: str):
    result = service.anomalies(station_id)
    if not result:
        raise HTTPException(404, "station not found")
    return result


@app.get("/api/metrics")
def metrics():
    return service.metrics()


@app.post("/api/chat")
def chat(req: ChatRequest):
    if not req.question.strip():
        raise HTTPException(400, "question is required")
    return service.chat(req.question, req.station_id)
