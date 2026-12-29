# Namami Gange — AI-Driven Ganga Water Quality Forecasting System 🌊

Advanced ML + RAG project inspired by **SIH-1694: GangaYaan — AI-Driven
Ganga Water Quality Forecasting System** (Smart India Hackathon problem
statement). Project name: **Namami Gange**.

**Stack: React Native (Expo) mobile app + Python FastAPI backend only.**
No Node.js backend. The Python backend does API + ML forecasting +
anomaly detection + RAG/LLM chat, and also serves a simple static web
preview page as a secondary demo fallback.

## Architecture

```
┌─────────────────────────┐      HTTP/JSON       ┌──────────────────────────────┐
│  React Native (Expo)    │ ───────────────────▶ │  Python FastAPI backend      │
│  mobile/App.js          │   /api/stations      │  app/main.py (FastAPI)       │
│  station chips, WQI     │   /api/.../forecast  │  app/server.py (zero-install │
│  cards, SVG chart,      │   /api/.../anomalies │   stdlib fallback, same API) │
│  anomaly alerts,        │   POST /api/chat     │                              │
│  AI chat with sources   │                      │  ML: app/ml.py + forecast.py │
└─────────────────────────┘                      │  RAG: app/rag.py + llm.py    │
                                                 │  WQI: app/wqi.py             │
                                                 └──────────────┬───────────────┘
                                                                │
                              ┌─────────────────────────────────┼────────────────────┐
                              ▼                                 ▼                    ▼
                    data/ganga_water_quality.csv     knowledge/*.md (12 docs)  models/models.pkl
                    25,564 rows · 14 stations        chunk → TF-IDF index      trained by
                    5 years daily                    hybrid retrieval          scripts/train_models.py
```

**Why this stack?** React Native = one codebase for Android/iOS, matches
the Namami Gange app idea from the resume. Python FastAPI = ML/RAG
ecosystem lives in Python; FastAPI gives typed APIs + auto docs. Keeping
one Python backend avoids splitting ML logic across two servers.


## Theme — blue-green glass (water / Ganga)

Both the React Native app and the web preview use a blue-green water
theme with glassmorphism: frosted translucent cards over an aqua → teal →
deep-blue gradient with subtle wave accents, like looking at river water
through glass. Status colours stay muted and readable (government
monitoring-dashboard feel, no emoji overload). Shared design tokens live
in `mobile/src/theme.js`; the web preview mirrors the same system in CSS
(`backdrop-filter: blur`).

## User accounts + Admin panel

Total working product, not just a dashboard: citizens create an account,
subscribe to stations and receive alerts; admins manage users and
broadcast advisories.

**Demo accounts** (seeded automatically on first run, demo only):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@namamigange.in` | `Admin@123` |
| Citizen | `citizen@namamigange.in` | `Citizen@123` |

**Access model (deliberate decision):** the dashboard, forecast and chat
answers are **public** — anyone should be able to check whether Ganga
water is safe today without an account. Login is required only for
personal features: station alert subscriptions, My Alerts, saved chat
history, and the admin panel.

**User flow:** Register (create account) → login → subscribe to stations
(e.g. Varanasi) → My Alerts shows live generated alerts for subscribed
stations (threshold breaches + ML anomalies) plus admin broadcasts →
chat questions are saved to personal chat history → profile + logout.

**Admin flow:** login as admin → Admin panel: total/active users,
stations, dataset stats, model metrics summary (best model + RMSE/R² per
target), user list with activate/deactivate (deactivated users cannot
log in and their tokens stop working), broadcast an alert to all
subscribers of a station (stored in DB, appears in their My Alerts),
recent anomalies across all 14 stations.

**Security implementation** (`app/accounts.py`, stdlib only):
- SQLite database `data/app.db` (gitignored — contains password hashes,
  never commit it). Tables: users, subscriptions, alerts, chat_history,
  revoked_tokens.
- Passwords hashed with **PBKDF2-HMAC-SHA256**, 200k iterations, per-user
  random salt (`hashlib.pbkdf2_hmac`). Plain passwords never stored.
- **Signed tokens** (base64url JSON + HMAC-SHA256 signature, minimal-JWT
  style), 7-day expiry, logout revokes the token id server-side.
- Secret from env `NAMAMI_SECRET` (dev default in code — change in
  production, see `.env.example`).
- Role check on every admin endpoint (normal user → `403`), validation
  with clear error messages, generic "invalid email or password" (no
  user enumeration), duplicate email → `409`.

## Dataset — honest labelling

⚠️ **Synthetic demo data, NOT real CPCB data.** `data/ganga_water_quality.csv`
has **25,564 rows**: 14 stations (Gangotri → Uttarkashi → Rishikesh →
Haridwar → Bijnor → Kanpur → Prayagraj → Varanasi → Patna → Bhagalpur →
Farakka → Murshidabad → Kolkata → Diamond Harbour), daily for 5 years
(2021–2025), 19 columns: pH, DO, BOD, COD, turbidity, TDS, temperature,
ammonia, total coliform, flow, rainfall, season.

Generated by `scripts/generate_dataset.py` (seeded, reproducible),
modelled on CPCB patterns: downstream pollution gradient, monsoon
turbidity/coliform surge + TDS dilution, winter DO rise, festival
bathing spikes, industrial discharge events, AR(1) correlation,
~1.5% missing cells, ~0.3% outliers. See `data/DATA_DICTIONARY.md`.
**Real data plug-in:** export CPCB data to the same columns, replace the
CSV, rerun training — no code changes.

Cleaning pipeline (`app/data.py`): physical-range outlier clipping →
forward-fill ≤3 days within station → station median → WQI per row.

## ML — models compared, real metrics

Features: lags 1/7/14/30d, rolling mean/std 7/30d, rainfall sums, flow,
day-of-year sin/cos, downstream distance. **Time-based split** (last 20%
of dates = test) — random splits leak future into training.

scikit-learn/XGBoost were not available in the build environment, so
**Ridge regression and an ExtraTrees-style random forest are implemented
from scratch in NumPy** (`app/ml.py`), compared against a seasonal-naive
baseline. Best model per target is picked by RMSE and saved.

Real computed results (1-day-ahead, test from 2024-12-31, ~4,970 rows;
full file: `results/metrics.json`):

| Target | Seasonal Naive RMSE / R² | Ridge RMSE / R² | ExtraTrees RMSE / R² | Best |
|---|---|---|---|---|
| DO mg/L | 0.882 / 0.680 | 0.600 / 0.852 | **0.595 / 0.854** | ExtraTrees |
| BOD mg/L | 1.615 / 0.494 | 1.108 / 0.762 | **1.090 / 0.770** | ExtraTrees |
| pH | 0.220 / −0.154 | **0.151 / 0.459** | 0.151 / 0.458 | Ridge |
| Turbidity NTU | 59.38 / 0.114 | 42.15 / 0.554 | **40.37 / 0.591** | ExtraTrees |
| WQI | 5.399 / 0.825 | 3.648 / 0.920 | **3.595 / 0.922** | ExtraTrees |

Multi-horizon WQI (direct models): 7-day ExtraTrees RMSE 3.93, R² 0.907;
30-day RMSE 3.90, R² 0.908. Forecast endpoint does recursive 1-step
prediction up to 30 days with confidence intervals from test RMSE.

**Anomaly detection:** rolling 60-day z-score (threshold 3.5) on DO, BOD,
turbidity, ammonia per station → alerts in app/API.

**WQI:** weighted sub-index method (DO 25%, BOD 22%, pH 15%, turbidity
13%, TDS 10%, ammonia 10%, coliform 5%) → 0–100 score, category
Good/Moderate/Poor/Very Poor, CPCB-style suitability flags
(drinking-after-treatment / bathing / irrigation / aquatic life).

## RAG + LLM chat

12 knowledge docs (`knowledge/`: parameters, CPCB standards, pollution
sources, monsoon, treatment, health, forecasting, RAG design) → chunking
600 chars with 120 overlap, heading-aware → TF-IDF index (pure
Python/NumPy, no vector DB) → **hybrid retrieval** (75% TF-IDF cosine +
25% exact keyword overlap, helps city/parameter names) → top-4 chunks
with citations → LLM answer grounded in chunks + live station facts.

If `OPENAI_API_KEY` or `GEMINI_API_KEY` is set, that LLM generates the
answer; otherwise an **extractive fallback** answers offline from
retrieved sentences — demo works with no key. Keys never hard-coded.
Evaluation questions: `knowledge/EVAL_QUESTIONS.md`.

## How to run

### 1. Python backend (required)
```bash
cd namami-gange-ai
python3 scripts/generate_dataset.py   # optional, CSV already included
python3 scripts/train_models.py       # optional, models.pkl already included (~65s)
python3 run.py                        # zero-install server → http://localhost:8000
# OR production FastAPI:
pip install fastapi uvicorn numpy pandas
uvicorn app.main:app --host 0.0.0.0 --port 8000   # docs at /docs
```
Static web preview (secondary demo fallback): open http://localhost:8000

### 2. React Native (Expo) app
```bash
cd mobile
npm install
# real phone: point app at your laptop IP (phone localhost != laptop)
EXPO_PUBLIC_API_URL=http://<your-laptop-IP>:8000 npx expo start
# scan QR with Expo Go app. Android emulator: http://10.0.2.2:8000
```

### 3. Tests
```bash
python3 -m unittest discover -s tests -v
```

## API

| Endpoint | Description |
|---|---|
| `GET /api/health` | status, dataset size, stations, chunk count |
| `GET /api/stations` | 14 stations + latest WQI, downstream order |
| `GET /api/stations/{id}/current` | latest values, WQI, sub-scores, suitability, alerts, 30d history |
| `GET /api/stations/{id}/forecast?days=7` | 1–30 day forecast + confidence interval |
| `GET /api/stations/{id}/anomalies` | rolling z-score anomalies, last year |
| `GET /api/metrics` | real model evaluation metrics |
| `POST /api/chat` | `{question, station_id}` → RAG answer + sources + mode (public; Bearer token also saves to chat history) |
| `POST /api/auth/register` | create account `{name,email,password}` → `{token,user}` (201) |
| `POST /api/auth/login` | `{email,password}` → `{token,user}` |
| `GET /api/auth/me` | Bearer → profile + subscriptions |
| `POST /api/auth/logout` | Bearer → revokes token |
| `GET/POST /api/subscriptions` | Bearer → list / subscribe `{station_id}` |
| `DELETE /api/subscriptions/{station_id}` | Bearer → unsubscribe |
| `GET /api/my/alerts` | Bearer → broadcast + generated alerts for subscribed stations |
| `POST /api/my/alerts/{id}/read` | Bearer → mark alert read |
| `GET /api/my/chat-history` | Bearer → saved chat Q&A |
| `GET /api/admin/stats` | admin → users/stations/dataset/metrics summary |
| `GET /api/admin/users` | admin → user list (no password hashes) |
| `POST /api/admin/users/{id}/toggle-active` | admin → activate/deactivate user |
| `POST /api/admin/broadcast` | admin → alert to station subscribers |
| `GET /api/admin/anomalies` | admin → recent anomalies, all stations |

## Project structure

```
namami-gange-ai/
├── app/            Python backend: main.py (FastAPI), server.py (stdlib),
│                   service.py, accounts.py (auth/admin/SQLite), data.py,
│                   wqi.py, ml.py, forecast.py, rag.py, llm.py,
│                   static/index.html (glass web app: dashboard+auth+admin)
├── mobile/         React Native Expo app: App.js (tabs: Dashboard/Alerts/
│                   Assistant/Account+Admin), src/api.js, src/theme.js,
│                   src/components/ForecastChart.js, ChatBox.js
├── data/           ganga_water_quality.csv (25,564 rows) + DATA_DICTIONARY.md
├── knowledge/      12 RAG docs + EVAL_QUESTIONS.md
├── scripts/        generate_dataset.py, train_models.py
├── models/         models.pkl (trained best models)
├── results/        metrics.json (real computed metrics)
├── tests/          unittest suite (WQI, dataset, forecast, ML, RAG, auth/admin)
├── run.py  requirements.txt  .env.example  Dockerfile
```

## Interview talking points

- **Why public dashboard + login for personal features?** Water safety is
  public information; accounts exist for subscriptions/alerts/history.
  This mirrors real citizen-service design (open data, personal alerts).
- **Auth from stdlib:** PBKDF2 salted hashing + HMAC-signed expiring
  tokens + server-side revocation on logout; role-based admin guard on
  every admin route. No auth library needed to explain the fundamentals.
- **Admin broadcast → user alerts** is the same pipeline real advisories
  use; SMS/push (Twilio/FCM) is one delivery layer on top of stored alerts.

- **Why time-based split?** Random split leaks future weather/pollution
  patterns into training and inflates R². Last-20%-dates test mimics
  real deployment: train on past, predict future.
- **Why seasonal-naive baseline?** Rivers are strongly autocorrelated;
  if ML can't beat "same as last week", it's useless. Ours beats it on
  every target (WQI RMSE 5.40 → 3.59).
- **ExtraTrees vs Ridge:** trees win where interactions matter
  (monsoon × rainfall → turbidity); Ridge wins on pH, which is mostly
  linear/stable. Model choice per target by RMSE, not one-size-fits-all.
- **Implemented ML from scratch:** no sklearn in env, so ridge
  (closed-form) and randomised trees are NumPy implementations — can
  explain every line, and swapping in sklearn/XGBoost later is trivial.
- **RAG design:** chunk overlap prevents losing context at boundaries;
  hybrid TF-IDF + keyword beats pure TF-IDF on names/numbers; citations
  + extractive fallback = no hallucination, works offline, LLM optional.
- **Limitations:** synthetic data (labelled honestly), no real IoT/CPCB
  feed yet, recursive forecast error compounds after ~14 days, TF-IDF
  misses synonyms that embeddings would catch.
- **Future scope:** real CPCB API + IoT sensors, embedding retrieval
  (sentence-transformers + FAISS), XGBoost/LSTM comparison, upstream →
  downstream spatial features, Hindi voice alerts for pilgrims, push
  notifications on anomaly detection.

Built by Leelam Yadu — Backend + AI Engineer portfolio project.
