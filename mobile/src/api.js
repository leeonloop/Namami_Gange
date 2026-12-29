// API client for the Python FastAPI backend.
//
// On a real phone, localhost = the phone itself, so set your laptop IP:
//   EXPO_PUBLIC_API_URL=http://192.168.1.10:8000 npx expo start
// Android emulator can use http://10.0.2.2:8000
//
// Auth: the bearer token lives in module state only. AsyncStorage is not
// installed in this project, so the session intentionally lasts for the
// app run; signing in again after a restart is expected. Every request
// sends the token when one is set, which is also how POST /api/chat
// knows to save history for signed-in users (it works anonymously too).
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

let authToken = null;

export function setToken(token) {
  authToken = token || null;
}

export function getToken() {
  return authToken;
}

// One request helper for the whole contract. Server errors arrive as
// { error: "message" } (400/401/403/409); surface that message verbatim
// so forms can show exactly what the backend rejected.
async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (networkError) {
    const err = new Error(
      `Cannot reach the backend at ${BASE_URL}. ` +
      'Start it with: python3 run.py (on a real phone, set EXPO_PUBLIC_API_URL to your laptop IP).',
    );
    err.isNetworkError = true;
    throw err;
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }

  if (!res.ok) {
    const message =
      (data && (data.error || data.detail || data.message)) ||
      `Request failed (${res.status}). Please try again.`;
    const err = new Error(
      typeof message === 'string' ? message : `Request failed (${res.status}).`,
    );
    err.status = res.status;
    throw err;
  }
  return data || {};
}

const enc = encodeURIComponent;

export const api = {
  baseUrl: BASE_URL,
  setToken,
  getToken,

  // ---- Public monitoring data ----
  health: () => request('/api/health'),
  stations: () => request('/api/stations'),
  current: (id) => request(`/api/stations/${enc(id)}/current`),
  forecast: (id, days = 7) => request(`/api/stations/${enc(id)}/forecast?days=${days}`),
  anomalies: (id) => request(`/api/stations/${enc(id)}/anomalies`),
  chat: (question, station_id) =>
    request('/api/chat', { method: 'POST', body: { question, station_id } }),

  // ---- Auth ----
  register: (name, email, password) =>
    request('/api/auth/register', { method: 'POST', body: { name, email, password } }),
  login: (email, password) =>
    request('/api/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // ---- Signed-in user ----
  subscriptions: () => request('/api/subscriptions'),
  subscribe: (station_id) =>
    request('/api/subscriptions', { method: 'POST', body: { station_id } }),
  unsubscribe: (station_id) =>
    request(`/api/subscriptions/${enc(station_id)}`, { method: 'DELETE' }),
  myAlerts: () => request('/api/my/alerts'),
  chatHistory: () => request('/api/my/chat-history'),

  // ---- Admin (role = admin, otherwise the API returns 403) ----
  adminStats: () => request('/api/admin/stats'),
  adminUsers: () => request('/api/admin/users'),
  adminToggleActive: (userId) =>
    request(`/api/admin/users/${enc(userId)}/toggle-active`, { method: 'POST' }),
  adminBroadcast: (station_id, title, message, level) =>
    request('/api/admin/broadcast', {
      method: 'POST',
      body: { station_id, title, message, level },
    }),
  adminAnomalies: () => request('/api/admin/anomalies'),
};
