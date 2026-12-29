"""User accounts, auth, subscriptions, alerts and admin (SQLite, stdlib only).

Security design (competition talking points):
  * Passwords: PBKDF2-HMAC-SHA256 (hashlib.pbkdf2_hmac), 200k iterations,
    per-user 16-byte random salt. Plain passwords are never stored.
  * Tokens: stateless signed tokens (base64url JSON payload + HMAC-SHA256
    signature, like a minimal JWT), 7-day expiry. Logout revokes the token
    id (jti) in a denylist table, so logout really invalidates the token.
  * Secret from env NAMAMI_SECRET; the dev default is documented in README
    and must be changed in production.
  * Role check on every admin endpoint (403 for normal users); deactivated
    users cannot log in and their existing tokens stop working.

Access model decision: the citizen dashboard, forecast and chat answers are
PUBLIC (anyone should be able to check if Ganga water is safe). Login is
required only for personal features: station alert subscriptions, my-alerts,
saved chat history, and the admin panel.
"""
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timezone

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN_TTL_SECONDS = 7 * 24 * 3600
PBKDF2_ITERATIONS = 200_000
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

# Demo accounts seeded on first run (documented in README - demo only).
DEMO_ADMIN = ("Admin", "admin@namamigange.in", "Admin@123", "admin")
DEMO_USER = ("Citizen Demo", "citizen@namamigange.in", "Citizen@123", "user")

_db_path_override = None


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def set_db_path(path):
    """Used by tests to point at a throwaway database."""
    global _db_path_override
    _db_path_override = path


def db_path():
    if _db_path_override:
        return _db_path_override
    return os.environ.get("NAMAMI_DB_PATH",
                          os.path.join(BASE, "data", "app.db"))


def _secret():
    return os.environ.get("NAMAMI_SECRET",
                          "namami-gange-dev-secret-change-in-production")


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _connect():
    path = db_path()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    """Create tables if needed and seed demo accounts on an empty DB."""
    conn = _connect()
    try:
        conn.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS subscriptions (
            user_id INTEGER NOT NULL REFERENCES users(id),
            station_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (user_id, station_id)
        );
        CREATE TABLE IF NOT EXISTS alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            station_id TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            level TEXT NOT NULL DEFAULT 'info',
            source TEXT NOT NULL DEFAULT 'broadcast',
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS chat_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            station_id TEXT,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS revoked_tokens (
            jti TEXT PRIMARY KEY,
            expires_at INTEGER NOT NULL
        );
        """)
        count = conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"]
        if count == 0:
            for name, email, password, role in (DEMO_ADMIN, DEMO_USER):
                conn.execute(
                    "INSERT INTO users (name,email,password_hash,role,created_at)"
                    " VALUES (?,?,?,?,?)",
                    (name, email, hash_password(password), role, _now()))
            # Demo citizen subscribes to Varanasi so My Alerts is not empty.
            citizen = conn.execute(
                "SELECT id FROM users WHERE email=?", (DEMO_USER[1],)).fetchone()
            conn.execute(
                "INSERT OR IGNORE INTO subscriptions VALUES (?,?,?)",
                (citizen["id"], "varanasi", _now()))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------- passwords
def hash_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt,
                                  PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password, stored):
    try:
        _, iterations, salt_hex, digest_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(),
                                      bytes.fromhex(salt_hex), int(iterations))
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, AttributeError):
        return False


# ------------------------------------------------------------------- tokens
def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def make_token(user):
    payload = {"uid": user["id"], "role": user["role"],
               "exp": int(time.time()) + TOKEN_TTL_SECONDS,
               "jti": secrets.token_hex(16)}
    body = _b64(json.dumps(payload).encode())
    sig = hmac.new(_secret().encode(), body.encode(), hashlib.sha256).digest()
    return f"{body}.{_b64(sig)}"


def _parse_token(token):
    try:
        body, sig = token.split(".")
        expected = hmac.new(_secret().encode(), body.encode(),
                            hashlib.sha256).digest()
        if not hmac.compare_digest(_unb64(sig), expected):
            raise ApiError(401, "invalid token")
        payload = json.loads(_unb64(body))
    except ApiError:
        raise
    except Exception:
        raise ApiError(401, "invalid token")
    if payload.get("exp", 0) < time.time():
        raise ApiError(401, "token expired, please log in again")
    return payload


def public_user(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"],
            "role": row["role"], "is_active": bool(row["is_active"]),
            "created_at": row["created_at"]}


def authenticate(token):
    """Return the user row for a Bearer token, or raise ApiError(401)."""
    if not token:
        raise ApiError(401, "login required")
    init_db()
    payload = _parse_token(token)
    conn = _connect()
    try:
        if conn.execute("SELECT 1 FROM revoked_tokens WHERE jti=?",
                        (payload["jti"],)).fetchone():
            raise ApiError(401, "token revoked, please log in again")
        user = conn.execute("SELECT * FROM users WHERE id=?",
                            (payload["uid"],)).fetchone()
    finally:
        conn.close()
    if not user:
        raise ApiError(401, "user not found")
    if not user["is_active"]:
        raise ApiError(403, "account is deactivated, contact admin")
    return user


def require_admin(token):
    user = authenticate(token)
    if user["role"] != "admin":
        raise ApiError(403, "admin access required")
    return user


def bearer_token(header_value):
    if header_value and header_value.lower().startswith("bearer "):
        return header_value[7:].strip()
    return None


# --------------------------------------------------------------------- auth
def register(name, email, password):
    init_db()
    name = (name or "").strip()
    email = (email or "").strip().lower()
    password = password or ""
    if len(name) < 2:
        raise ApiError(400, "name must be at least 2 characters")
    if not EMAIL_RE.match(email):
        raise ApiError(400, "enter a valid email address")
    if len(password) < 8:
        raise ApiError(400, "password must be at least 8 characters")
    conn = _connect()
    try:
        if conn.execute("SELECT 1 FROM users WHERE email=?",
                        (email,)).fetchone():
            raise ApiError(409, "account already exists with this email")
        cur = conn.execute(
            "INSERT INTO users (name,email,password_hash,role,created_at)"
            " VALUES (?,?,?,'user',?)",
            (name, email, hash_password(password), _now()))
        conn.commit()
        user = conn.execute("SELECT * FROM users WHERE id=?",
                            (cur.lastrowid,)).fetchone()
    finally:
        conn.close()
    return {"token": make_token(user), "user": public_user(user)}


def login(email, password):
    init_db()
    email = (email or "").strip().lower()
    conn = _connect()
    try:
        user = conn.execute("SELECT * FROM users WHERE email=?",
                            (email,)).fetchone()
    finally:
        conn.close()
    # Same message for unknown email and wrong password (no user enumeration).
    if not user or not verify_password(password or "", user["password_hash"]):
        raise ApiError(401, "invalid email or password")
    if not user["is_active"]:
        raise ApiError(403, "account is deactivated, contact admin")
    return {"token": make_token(user), "user": public_user(user)}


def me(token):
    user = authenticate(token)
    return {"user": public_user(user),
            "subscriptions": list_subscriptions(user["id"])}


def logout(token):
    payload = _parse_token(token or "")
    init_db()
    conn = _connect()
    try:
        conn.execute("INSERT OR IGNORE INTO revoked_tokens VALUES (?,?)",
                     (payload["jti"], payload["exp"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


# ------------------------------------------------------------- subscriptions
def list_subscriptions(user_id):
    init_db()
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT station_id FROM subscriptions WHERE user_id=?"
            " ORDER BY station_id", (user_id,)).fetchall()
        return [r["station_id"] for r in rows]
    finally:
        conn.close()


def subscribe(token, station_id, valid_station_ids):
    user = authenticate(token)
    if station_id not in valid_station_ids:
        raise ApiError(400, f"unknown station: {station_id}")
    conn = _connect()
    try:
        conn.execute("INSERT OR IGNORE INTO subscriptions VALUES (?,?,?)",
                     (user["id"], station_id, _now()))
        conn.commit()
    finally:
        conn.close()
    return {"subscriptions": list_subscriptions(user["id"])}


def unsubscribe(token, station_id):
    user = authenticate(token)
    conn = _connect()
    try:
        conn.execute("DELETE FROM subscriptions WHERE user_id=? AND station_id=?",
                     (user["id"], station_id))
        conn.commit()
    finally:
        conn.close()
    return {"subscriptions": list_subscriptions(user["id"])}


# ------------------------------------------------------------------- alerts
def my_alerts(token, station_alerts_fn):
    """Stored broadcast alerts + live generated alerts for subscribed stations.

    station_alerts_fn(station_id) -> list of {title,message,level,station_name}
    supplied by the service layer (keeps this module dataset-free/testable).
    """
    user = authenticate(token)
    init_db()
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT * FROM alerts WHERE user_id=? ORDER BY id DESC LIMIT 50",
            (user["id"],)).fetchall()
    finally:
        conn.close()
    alerts = [{"id": r["id"], "station_id": r["station_id"],
               "station_name": r["station_id"].title(), "title": r["title"],
               "message": r["message"], "level": r["level"],
               "source": r["source"], "is_read": bool(r["is_read"]),
               "created_at": r["created_at"]} for r in rows]
    for station_id in list_subscriptions(user["id"]):
        for item in station_alerts_fn(station_id):
            alerts.append({"id": None, "station_id": station_id,
                           "station_name": item.get("station_name", station_id),
                           "title": item["title"], "message": item["message"],
                           "level": item.get("level", "warning"),
                           "source": "system", "is_read": False,
                           "created_at": _now()})
    return {"alerts": alerts}


def mark_alert_read(token, alert_id):
    user = authenticate(token)
    conn = _connect()
    try:
        conn.execute("UPDATE alerts SET is_read=1 WHERE id=? AND user_id=?",
                     (alert_id, user["id"]))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}


# -------------------------------------------------------------- chat history
def save_chat(user_id, question, answer, station_id):
    init_db()
    conn = _connect()
    try:
        conn.execute(
            "INSERT INTO chat_history (user_id,question,answer,station_id,created_at)"
            " VALUES (?,?,?,?,?)",
            (user_id, question, answer, station_id, _now()))
        conn.commit()
    finally:
        conn.close()


def chat_history(token, limit=50):
    user = authenticate(token)
    init_db()
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT * FROM chat_history WHERE user_id=? ORDER BY id DESC LIMIT ?",
            (user["id"], limit)).fetchall()
    finally:
        conn.close()
    return {"history": [{"id": r["id"], "question": r["question"],
                         "answer": r["answer"], "station_id": r["station_id"],
                         "created_at": r["created_at"]} for r in rows]}


# -------------------------------------------------------------------- admin
def admin_users(token):
    require_admin(token)
    init_db()
    conn = _connect()
    try:
        rows = conn.execute(
            "SELECT u.*, (SELECT COUNT(*) FROM subscriptions s"
            " WHERE s.user_id=u.id) AS subs FROM users u ORDER BY u.id").fetchall()
    finally:
        conn.close()
    return {"users": [public_user(r) | {"subscriptions_count": r["subs"]}
                      for r in rows]}


def admin_toggle_active(token, user_id):
    admin = require_admin(token)
    if int(user_id) == admin["id"]:
        raise ApiError(400, "you cannot deactivate your own account")
    conn = _connect()
    try:
        target = conn.execute("SELECT * FROM users WHERE id=?",
                              (user_id,)).fetchone()
        if not target:
            raise ApiError(404, "user not found")
        if target["role"] == "admin":
            raise ApiError(400, "admin accounts cannot be deactivated")
        conn.execute("UPDATE users SET is_active=? WHERE id=?",
                     (0 if target["is_active"] else 1, user_id))
        conn.commit()
        updated = conn.execute("SELECT * FROM users WHERE id=?",
                               (user_id,)).fetchone()
    finally:
        conn.close()
    return {"user": public_user(updated)}


def admin_broadcast(token, station_id, title, message, level,
                    valid_station_ids):
    require_admin(token)
    title = (title or "").strip()
    message = (message or "").strip()
    level = (level or "info").strip().lower()
    if station_id not in valid_station_ids:
        raise ApiError(400, f"unknown station: {station_id}")
    if len(title) < 3 or len(message) < 3:
        raise ApiError(400, "title and message are required")
    if level not in ("info", "warning", "critical"):
        raise ApiError(400, "level must be info, warning or critical")
    conn = _connect()
    try:
        subscribers = conn.execute(
            "SELECT user_id FROM subscriptions WHERE station_id=?",
            (station_id,)).fetchall()
        for sub in subscribers:
            conn.execute(
                "INSERT INTO alerts (user_id,station_id,title,message,level,"
                "source,created_at) VALUES (?,?,?,?,?,'broadcast',?)",
                (sub["user_id"], station_id, title, message, level, _now()))
        conn.commit()
    finally:
        conn.close()
    return {"ok": True, "recipients": len(subscribers)}


def admin_counts(token):
    require_admin(token)
    init_db()
    conn = _connect()
    try:
        q = lambda sql: conn.execute(sql).fetchone()["c"]
        return {
            "total_users": q("SELECT COUNT(*) c FROM users"),
            "active_users": q("SELECT COUNT(*) c FROM users WHERE is_active=1"),
            "total_subscriptions": q("SELECT COUNT(*) c FROM subscriptions"),
            "total_broadcasts": q(
                "SELECT COUNT(*) c FROM alerts WHERE source='broadcast'"),
            "total_chat_questions": q("SELECT COUNT(*) c FROM chat_history"),
        }
    finally:
        conn.close()
