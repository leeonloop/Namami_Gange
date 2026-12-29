"""Zero-dependency HTTP server (Python stdlib) so the demo always runs.

In production architecture this Python service is FastAPI (app/main.py);
this stdlib server exposes the identical API for environments without
pip installs. Public: dashboard/forecast/chat answers. Login required:
subscriptions, my-alerts, chat history, admin panel.
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import accounts, service

STATIC = os.path.join(os.path.dirname(__file__), "static", "index.html")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers",
                         "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods",
                         "GET, POST, DELETE, OPTIONS")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _token(self):
        return accounts.bearer_token(self.headers.get("Authorization"))

    def do_OPTIONS(self):
        self._json({})

    def do_GET(self):
        parsed = urlparse(self.path)
        path, qs = parsed.path.rstrip("/") or "/", parse_qs(parsed.query)
        parts = [p for p in path.split("/") if p]
        try:
            if path == "/":
                with open(STATIC, "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif path == "/api/health":
                self._json(service.health())
            elif path == "/api/stations":
                self._json(service.list_stations())
            elif path == "/api/metrics":
                self._json(service.metrics())
            elif path == "/api/auth/me":
                self._json(accounts.me(self._token()))
            elif path == "/api/subscriptions":
                user = accounts.authenticate(self._token())
                self._json({"subscriptions":
                            accounts.list_subscriptions(user["id"])})
            elif path == "/api/my/alerts":
                self._json(accounts.my_alerts(
                    self._token(), service._generated_station_alerts))
            elif path == "/api/my/chat-history":
                self._json(accounts.chat_history(self._token()))
            elif path == "/api/admin/stats":
                self._json(service.admin_stats(self._token()))
            elif path == "/api/admin/users":
                self._json(accounts.admin_users(self._token()))
            elif path == "/api/admin/anomalies":
                self._json(service.admin_anomalies(self._token()))
            elif len(parts) == 4 and parts[:2] == ["api", "stations"]:
                sid, action = parts[2], parts[3]
                if action == "current":
                    result = service.current(sid)
                elif action == "forecast":
                    result = service.forecast(
                        sid, int(qs.get("days", ["7"])[0]))
                elif action == "anomalies":
                    result = service.anomalies(sid)
                else:
                    result = None
                self._json(result or {"error": "not found"},
                           200 if result else 404)
            else:
                self._json({"error": "not found", "path": path}, 404)
        except accounts.ApiError as exc:
            self._json({"error": exc.message}, exc.status)
        except Exception as exc:
            self._json({"error": str(exc)}, 500)

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/")
        parts = [p for p in path.split("/") if p]
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length) or b"{}")
            if path == "/api/chat":
                question = str(payload.get("question", "")).strip()
                if not question:
                    return self._json({"error": "question is required"}, 400)
                self._json(service.chat_with_history(
                    question, payload.get("station_id"), self._token()))
            elif path == "/api/auth/register":
                self._json(accounts.register(payload.get("name"),
                                             payload.get("email"),
                                             payload.get("password")), 201)
            elif path == "/api/auth/login":
                self._json(accounts.login(payload.get("email"),
                                          payload.get("password")))
            elif path == "/api/auth/logout":
                self._json(accounts.logout(self._token()))
            elif path == "/api/subscriptions":
                self._json(accounts.subscribe(
                    self._token(), payload.get("station_id"),
                    service._station_ids()))
            elif (len(parts) == 5 and parts[:3] == ["api", "my", "alerts"]
                  and parts[4] == "read"):
                self._json(accounts.mark_alert_read(
                    self._token(), int(parts[3])))
            elif path == "/api/admin/broadcast":
                self._json(accounts.admin_broadcast(
                    self._token(), payload.get("station_id"),
                    payload.get("title"), payload.get("message"),
                    payload.get("level"), service._station_ids()))
            elif (len(parts) == 5 and parts[:3] == ["api", "admin", "users"]
                  and parts[4] == "toggle-active"):
                self._json(accounts.admin_toggle_active(
                    self._token(), int(parts[3])))
            else:
                self._json({"error": "not found"}, 404)
        except accounts.ApiError as exc:
            self._json({"error": exc.message}, exc.status)
        except Exception as exc:
            self._json({"error": str(exc)}, 500)

    def do_DELETE(self):
        path = urlparse(self.path).path.rstrip("/")
        parts = [p for p in path.split("/") if p]
        try:
            if len(parts) == 3 and parts[:2] == ["api", "subscriptions"]:
                self._json(accounts.unsubscribe(self._token(), parts[2]))
            else:
                self._json({"error": "not found"}, 404)
        except accounts.ApiError as exc:
            self._json({"error": exc.message}, exc.status)
        except Exception as exc:
            self._json({"error": str(exc)}, 500)


def run(port=8000):
    accounts.init_db()  # create tables + seed demo admin/citizen
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Namami Gange service on http://localhost:{port}")
    server.serve_forever()


if __name__ == "__main__":
    run(int(os.environ.get("PORT", "8000")))
