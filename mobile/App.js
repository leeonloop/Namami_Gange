import React, { useEffect, useState } from 'react';
import {
  ScrollView, View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { api } from './src/api';
import ForecastChart from './src/components/ForecastChart';
import ChatBox from './src/components/ChatBox';

// Namami Gange — React Native (Expo) app, Python FastAPI backend.
export default function App() {
  const [stations, setStations] = useState([]);
  const [stationId, setStationId] = useState('varanasi');
  const [current, setCurrent] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [days, setDays] = useState(7);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function load(id = stationId, d = days) {
    try {
      setError('');
      const [cur, fc, an] = await Promise.all([
        api.current(id), api.forecast(id, d), api.anomalies(id),
      ]);
      setCurrent(cur);
      setForecast(fc.forecast);
      setAnomalies(an.anomalies);
    } catch (e) {
      setError(`Cannot reach Python backend at ${api.baseUrl}. ` +
        'Start it with: python3 run.py (set EXPO_PUBLIC_API_URL to your laptop IP on a real phone).');
    }
  }

  useEffect(() => {
    api.stations()
      .then((d) => setStations(d.stations))
      .catch(() => setError(`Cannot reach Python backend at ${api.baseUrl}`));
    load();
  }, []);

  useEffect(() => { load(stationId, days); }, [stationId, days]);

  const s = current?.station;
  return (
    <ScrollView
      style={styles.root}
      refreshControl={<RefreshControl refreshing={refreshing}
        onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.h1}>🌊 Namami Gange</Text>
        <Text style={styles.sub}>SIH-1694 · Ganga Water Quality Forecasting</Text>
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {stations.map((st) => (
          <TouchableOpacity key={st.station_id}
            style={[styles.chip, st.station_id === stationId && styles.chipActive]}
            onPress={() => setStationId(st.station_id)}>
            <Text style={st.station_id === stationId ? styles.chipTextActive : styles.chipText}>
              {st.station_name} · {st.latest_wqi}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {!current && !error && <ActivityIndicator style={{ margin: 24 }} />}

      {s && (
        <View style={styles.card}>
          <Text style={styles.title}>{s.station_name} — {s.date} ({s.season})</Text>
          <View style={styles.grid}>
            {[['WQI', `${current.wqi} · ${current.category}`], ['pH', s.ph],
              ['DO mg/L', s.do_mg_l], ['BOD mg/L', s.bod_mg_l],
              ['Turbidity NTU', s.turbidity_ntu], ['TDS mg/L', s.tds_mg_l],
              ['Ammonia mg/L', s.ammonia_mg_l], ['Coliform', s.total_coliform_mpn_100ml],
            ].map(([k, v]) => (
              <View key={k} style={styles.metric}>
                <Text style={styles.metricLabel}>{k}</Text>
                <Text style={styles.metricValue}>{v}</Text>
              </View>
            ))}
          </View>
          <Text>{Object.entries(current.suitability)
            .map(([k, v]) => `${v ? '✅' : '❌'} ${k.replaceAll('_', ' ')}`).join('   ')}</Text>
          {current.alerts.map((a, i) => (
            <Text key={i} style={styles.alert}>⚠️ {a.message}</Text>
          ))}
        </View>
      )}

      <View style={styles.row}>
        {[7, 14, 30].map((d) => (
          <TouchableOpacity key={d}
            style={[styles.chip, days === d && styles.chipActive]}
            onPress={() => setDays(d)}>
            <Text style={days === d ? styles.chipTextActive : styles.chipText}>{d} days</Text>
          </TouchableOpacity>
        ))}
      </View>

      {current && (
        <ForecastChart
          history={current.history_30d.map((h) => h.wqi)} forecast={forecast} />
      )}

      <View style={styles.card}>
        <Text style={styles.title}>Forecast</Text>
        {forecast.map((f) => (
          <Text key={f.date} style={styles.line}>
            {f.date}: WQI {f.wqi} ({f.category}) · DO {f.do_mg_l} · BOD {f.bod_mg_l}
          </Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Anomaly alerts (last year)</Text>
        {anomalies.length === 0 && <Text>No anomalies detected.</Text>}
        {anomalies.slice(0, 8).map((a, i) => (
          <Text key={i} style={styles.alert}>📍 {a.date} — {a.message}</Text>
        ))}
      </View>

      <ChatBox stationId={stationId} />
      <Text style={styles.footer}>
        Demo dataset is synthetic, modelled on CPCB patterns — not real CPCB data.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0f7f5', paddingHorizontal: 14 },
  header: { backgroundColor: '#0b6e5d', borderRadius: 16, padding: 18, marginTop: 48 },
  h1: { color: '#fff', fontSize: 26, fontWeight: '800' },
  sub: { color: '#dff3ec', marginTop: 4 },
  error: { backgroundColor: '#ffe3e3', padding: 12, borderRadius: 10, marginVertical: 10 },
  chips: { marginVertical: 12 },
  chip: { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8 },
  chipActive: { backgroundColor: '#0b6e5d' },
  chipText: { color: '#14332c' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginVertical: 8 },
  title: { fontWeight: '700', fontSize: 16, marginBottom: 10, color: '#14332c' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  metric: { backgroundColor: '#eef7f4', borderRadius: 10, padding: 10, width: '31%' },
  metricLabel: { color: '#567', fontSize: 11 },
  metricValue: { fontSize: 17, fontWeight: '700' },
  alert: { backgroundColor: '#fff4e0', padding: 8, borderRadius: 8, marginVertical: 3 },
  row: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  line: { paddingVertical: 3, color: '#234' },
  footer: { color: '#789', fontSize: 12, marginVertical: 18, textAlign: 'center' },
});
