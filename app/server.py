"""Zero-dependency HTTP server (Python stdlib) so the demo always runs.

In production architecture this Python ML/RAG service is FastAPI
(app/main.py); this stdlib server exposes the identical API for
environments without pip installs. Node gateway proxies to either.
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import service

STATIC = os.path.join(os.path.dirname(__file__), "static", "index.html")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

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
            elif len(parts) == 4 and parts[:2] == ["api", "stations"]:
                sid, action = parts[2], parts[3]
                if action == "current":
                    result = service.current(sid)
                elif action == "forecast":
                    result = service.forecast(sid, int(qs.get("days", ["7"])[0]))
                elif action == "anomalies":
                    result = service.anomalies(sid)
                else:
                    result = None
                self._json(result or {"error": "not found"}, 200 if result else 404)
            else:
                self._json({"error": "not found", "path": path}, 404)
        except Exception as exc:
            self._json({"error": str(exc)}, 500)

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/")
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length) or b"{}")
            if path == "/api/chat":
                question = str(payload.get("question", "")).strip()
                if not question:
                    return self._json({"error": "question is required"}, 400)
                self._json(service.chat(question, payload.get("station_id")))
            else:
                self._json({"error": "not found"}, 404)
        except Exception as exc:
            self._json({"error": str(exc)}, 500)


def run(port=8000):
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"Namami Gange ML/RAG service on http://localhost:{port}")
    server.serve_forever()


if __name__ == "__main__":
    run(int(os.environ.get("PORT", "8000")))
