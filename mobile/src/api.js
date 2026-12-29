// API client for the Python FastAPI backend.
// On a real phone, localhost = the phone itself, so set your laptop IP:
//   EXPO_PUBLIC_API_URL=http://192.168.1.10:8000 npx expo start
// Android emulator can use http://10.0.2.2:8000
const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json();
}

export const api = {
  baseUrl: BASE_URL,
  health: () => get('/api/health'),
  stations: () => get('/api/stations'),
  current: (id) => get(`/api/stations/${id}/current`),
  forecast: (id, days = 7) => get(`/api/stations/${id}/forecast?days=${days}`),
  anomalies: (id) => get(`/api/stations/${id}/anomalies`),
  chat: async (question, station_id) => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, station_id }),
    });
    if (!res.ok) throw new Error(`API ${res.status}: /api/chat`);
    return res.json();
  },
};
