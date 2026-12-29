"""FastAPI version of the Namami Gange service (production architecture).

Run:  pip install fastapi uvicorn && uvicorn app.main:app --port 8000
The stdlib app/server.py exposes the identical API with zero installs.
Public: dashboard/forecast/chat answers. Login required: subscriptions,
my-alerts, chat history, admin panel.
"""
try:
    from fastapi import FastAPI, Header, HTTPException
    from fastapi.responses import FileResponse
    from pydantic import BaseModel
except ImportError as exc:  # clear message instead of a stack trace
    raise SystemExit("FastAPI not installed. Run: pip install fastapi uvicorn\n"
                     "Or use the zero-dependency server: python3 run.py") from exc

import os

from . import accounts, service

accounts.init_db()
app = FastAPI(title="Namami Gange",
              description="Ganga water quality forecasting + RAG assistant "
                          "with user accounts and admin panel")
STATIC = os.path.join(os.path.dirname(__file__), "static", "index.html")


def _call(fn, *args):
    try:
        return fn(*args)
    except accounts.ApiError as exc:
        raise HTTPException(exc.status, exc.message)


def _token(authorization):
    return accounts.bearer_token(authorization)


class ChatRequest(BaseModel):
    question: str
    station_id: str | None = None


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class SubscribeRequest(BaseModel):
    station_id: str


class BroadcastRequest(BaseModel):
    station_id: str
    title: str
    message: str
    level: str = "info"


@app.get("/")
def index():
    return FileResponse(STATIC)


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
def chat(req: ChatRequest, authorization: str | None = Header(None)):
    if not req.question.strip():
        raise HTTPException(400, "question is required")
    return _call(service.chat_with_history, req.question, req.station_id,
                 _token(authorization))


# --------------------------------------------------------------------- auth
@app.post("/api/auth/register", status_code=201)
def register(req: RegisterRequest):
    return _call(accounts.register, req.name, req.email, req.password)


@app.post("/api/auth/login")
def login(req: LoginRequest):
    return _call(accounts.login, req.email, req.password)


@app.get("/api/auth/me")
def me(authorization: str | None = Header(None)):
    return _call(accounts.me, _token(authorization))


@app.post("/api/auth/logout")
def logout(authorization: str | None = Header(None)):
    return _call(accounts.logout, _token(authorization))


# --------------------------------------------------------------------- user
@app.get("/api/subscriptions")
def subscriptions(authorization: str | None = Header(None)):
    user = _call(accounts.authenticate, _token(authorization))
    return {"subscriptions": accounts.list_subscriptions(user["id"])}


@app.post("/api/subscriptions")
def subscribe(req: SubscribeRequest,
              authorization: str | None = Header(None)):
    return _call(accounts.subscribe, _token(authorization), req.station_id,
                 service._station_ids())


@app.delete("/api/subscriptions/{station_id}")
def unsubscribe(station_id: str, authorization: str | None = Header(None)):
    return _call(accounts.unsubscribe, _token(authorization), station_id)


@app.get("/api/my/alerts")
def my_alerts(authorization: str | None = Header(None)):
    return _call(accounts.my_alerts, _token(authorization),
                 service._generated_station_alerts)


@app.post("/api/my/alerts/{alert_id}/read")
def mark_read(alert_id: int, authorization: str | None = Header(None)):
    return _call(accounts.mark_alert_read, _token(authorization), alert_id)


@app.get("/api/my/chat-history")
def chat_history(authorization: str | None = Header(None)):
    return _call(accounts.chat_history, _token(authorization))


# -------------------------------------------------------------------- admin
@app.get("/api/admin/stats")
def admin_stats(authorization: str | None = Header(None)):
    return _call(service.admin_stats, _token(authorization))


@app.get("/api/admin/users")
def admin_users(authorization: str | None = Header(None)):
    return _call(accounts.admin_users, _token(authorization))


@app.post("/api/admin/users/{user_id}/toggle-active")
def admin_toggle(user_id: int, authorization: str | None = Header(None)):
    return _call(accounts.admin_toggle_active, _token(authorization), user_id)


@app.post("/api/admin/broadcast")
def admin_broadcast(req: BroadcastRequest,
                    authorization: str | None = Header(None)):
    return _call(accounts.admin_broadcast, _token(authorization),
                 req.station_id, req.title, req.message, req.level,
                 service._station_ids())


@app.get("/api/admin/anomalies")
def admin_anomalies(authorization: str | None = Header(None)):
    return _call(service.admin_anomalies, _token(authorization))
