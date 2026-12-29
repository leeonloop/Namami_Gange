import React, { useCallback, useEffect, useState } from 'react';
import {
  ScrollView, View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { api } from './src/api';
import ForecastChart from './src/components/ForecastChart';
import ChatBox from './src/components/ChatBox';
import {
  colors, card, sectionTitle, sectionSub, categoryColor, scoreStatus,
} from './src/theme';

// Namami Gange — React Native (Expo) app, Python FastAPI backend.
// Dashboard for Ganga water-quality monitoring stations: current WQI,
// parameter status, ML forecast, anomaly alerts and a RAG assistant.

// Parameter rows shown in the grid. `key` matches the API station object
// and the sub_scores object, so status colours come from the backend.
const PARAMETERS = [
  { key: 'ph', label: 'pH', unit: '' },
  { key: 'do_mg_l', label: 'Dissolved oxygen', unit: 'mg/L' },
  { key: 'bod_mg_l', label: 'BOD', unit: 'mg/L' },
  { key: 'turbidity_ntu', label: 'Turbidity', unit: 'NTU' },
  { key: 'tds_mg_l', label: 'TDS', unit: 'mg/L' },
  { key: 'ammonia_mg_l', label: 'Ammonia', unit: 'mg/L' },
  { key: 'total_coliform_mpn_100ml', label: 'Total coliform', unit: 'MPN/100ml' },
  { key: 'temperature_c', label: 'Temperature', unit: '°C' },
];

function formatValue(value) {
  if (value == null) return '—';
  return value >= 10000 ? Math.round(value).toLocaleString('en-IN') : value;
}

function prettyDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function App() {
  const [stations, setStations] = useState([]);
  const [stationId, setStationId] = useState('varanasi');
  const [current, setCurrent] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (id, d) => {
    try {
      setError('');
      const [cur, fc, an] = await Promise.all([
        api.current(id), api.forecast(id, d), api.anomalies(id),
      ]);
      setCurrent(cur);
      setForecast(fc.forecast);
      setAnomalies(an.anomalies);
    } catch (e) {
      setError(`Cannot reach the Python backend at ${api.baseUrl}. ` +
        'Start it with: python3 run.py (on a real phone, set EXPO_PUBLIC_API_URL to your laptop IP).');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.stations()
      .then((d) => setStations(d.stations))
      .catch(() => setError(`Cannot reach the Python backend at ${api.baseUrl}.`));
  }, []);

  useEffect(() => { load(stationId, days); }, [stationId, days, load]);

  const s = current?.station;
  const selected = stations.find((st) => st.station_id === stationId);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.teal}
          onRefresh={async () => {
            setRefreshing(true);
            await load(stationId, days);
            setRefreshing(false);
          }}
        />
      )}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <View style={styles.headerRule} />
        <Text style={styles.h1}>Namami Gange</Text>
        <Text style={styles.sub}>Ganga Water Quality Forecasting System</Text>
        <Text style={styles.headerMeta}>SIH-1694 · Monitoring dashboard</Text>
      </View>

      {!!error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>Backend not reachable</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={() => load(stationId, days)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      <Text style={styles.label}>Monitoring station</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        {stations.map((st) => {
          const active = st.station_id === stationId;
          return (
            <TouchableOpacity
              key={st.station_id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setStationId(st.station_id)}>
              <View style={[styles.dot, { backgroundColor: categoryColor(st.latest_category) }]} />
              <View>
                <Text style={[styles.chipName, active && styles.chipNameActive]}>
                  {st.station_name}
                </Text>
                <Text style={[styles.chipMeta, active && styles.chipMetaActive]}>
                  WQI {st.latest_wqi}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading && !current && (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.teal} />
          <Text style={styles.loadingText}>Loading station data…</Text>
        </View>
      )}

      {s && (
        <View style={card}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroStation}>
                {s.station_name}{selected?.state ? `, ${selected.state}` : ''}
              </Text>
              <Text style={styles.heroDate}>
                {prettyDate(s.date)} · {s.season} season
              </Text>
            </View>
            <View style={[styles.categoryPill, { backgroundColor: categoryColor(current.category) }]}>
              <Text style={styles.categoryText}>{current.category}</Text>
            </View>
          </View>

          <View style={styles.heroMain}>
            <Text style={[styles.wqiValue, { color: categoryColor(current.category) }]}>
              {current.wqi}
            </Text>
            <View>
              <Text style={styles.wqiLabel}>Water Quality Index</Text>
              <Text style={styles.wqiScale}>Scale 0–100 · higher is cleaner</Text>
            </View>
          </View>

          {/* WQI scale with marker at the current score */}
          <View style={styles.scaleTrack}>
            <View style={[styles.scaleZone, { flex: 40, backgroundColor: colors.poorBg }]} />
            <View style={[styles.scaleZone, { flex: 20, backgroundColor: colors.watchBg }]} />
            <View style={[styles.scaleZone, { flex: 20, backgroundColor: '#f3e2c7' }]} />
            <View style={[styles.scaleZone, { flex: 20, backgroundColor: colors.goodBg }]} />
            <View style={[styles.scaleMarker, { left: `${Math.min(98, Math.max(1, current.wqi))}%` }]} />
          </View>
          <View style={styles.scaleLabels}>
            <Text style={styles.scaleLabel}>Very Poor</Text>
            <Text style={styles.scaleLabel}>Poor</Text>
            <Text style={styles.scaleLabel}>Moderate</Text>
            <Text style={styles.scaleLabel}>Good</Text>
          </View>

          <Text style={[styles.label, { marginTop: 16 }]}>Suitable for</Text>
          <View style={styles.badges}>
            {Object.entries(current.suitability).map(([k, v]) => (
              <View key={k} style={[styles.badge, v ? styles.badgeYes : styles.badgeNo]}>
                <Text style={[styles.badgeText, { color: v ? colors.good : colors.poor }]}>
                  {v ? 'Yes' : 'No'} · {k.replaceAll('_', ' ')}
                </Text>
              </View>
            ))}
          </View>

          {current.alerts.length > 0 && (
            <View style={{ marginTop: 14 }}>
              {current.alerts.map((a, i) => (
                <View key={i} style={[
                  styles.alert,
                  a.level === 'critical' ? styles.alertCritical : styles.alertWarning,
                ]}>
                  <Text style={styles.alertLevel}>{a.level.toUpperCase()}</Text>
                  <Text style={styles.alertText}>{a.message}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {s && (
        <View style={card}>
          <Text style={sectionTitle}>Parameters</Text>
          <Text style={sectionSub}>Status from CPCB-style sub-scores computed by the backend</Text>
          <View style={styles.grid}>
            {PARAMETERS.map(({ key, label, unit }) => {
              // Temperature has no CPCB sub-score, so it is shown as recorded only.
              const status = key in (current.sub_scores || {})
                ? scoreStatus(current.sub_scores[key])
                : { label: 'Recorded', color: colors.muted };
              return (
                <View key={key} style={styles.metric}>
                  <View style={styles.metricTop}>
                    <Text style={styles.metricLabel}>{label}</Text>
                    <View style={[styles.dot, { backgroundColor: status.color }]} />
                  </View>
                  <Text style={styles.metricValue}>
                    {formatValue(s[key])}
                    {unit ? <Text style={styles.metricUnit}> {unit}</Text> : null}
                  </Text>
                  <Text style={[styles.metricStatus, { color: status.color }]}>{status.label}</Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.forecastHead}>
        <Text style={[styles.label, { marginBottom: 0 }]}>Forecast period</Text>
        <View style={styles.segmented}>
          {[7, 14, 30].map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.segment, days === d && styles.segmentActive]}
              onPress={() => setDays(d)}>
              <Text style={[styles.segmentText, days === d && styles.segmentTextActive]}>
                {d} days
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {current && (
        <ForecastChart
          history={current.history_30d.map((h) => h.wqi)}
          forecast={forecast}
          days={days}
        />
      )}

      <View style={card}>
        <Text style={sectionTitle}>Forecast detail</Text>
        <Text style={sectionSub}>
          {forecast[0]?.model ? `Model: ${forecast[0].model}` : 'ML forecast'}
        </Text>
        {forecast.length === 0 && <Text style={styles.empty}>No forecast available.</Text>}
        {forecast.map((f, i) => (
          <View key={f.date} style={[styles.tableRow, i % 2 === 1 && styles.tableRowAlt]}>
            <Text style={[styles.cell, styles.cellDate]}>{prettyDate(f.date)}</Text>
            <Text style={[styles.cell, { color: categoryColor(f.category), fontWeight: '700' }]}>
              WQI {f.wqi}
            </Text>
            <Text style={styles.cell}>DO {f.do_mg_l}</Text>
            <Text style={styles.cell}>BOD {f.bod_mg_l}</Text>
          </View>
        ))}
      </View>

      <View style={card}>
        <Text style={sectionTitle}>Anomaly alerts</Text>
        <Text style={sectionSub}>Unusual readings detected in the last year (rolling z-score)</Text>
        {anomalies.length === 0 && (
          <Text style={styles.empty}>No anomalies detected at this station.</Text>
        )}
        {anomalies.slice(0, 8).map((a, i) => (
          <View key={i} style={styles.anomalyRow}>
            <Text style={styles.anomalyDate}>{prettyDate(a.date)}</Text>
            <Text style={styles.anomalyText}>{a.message}</Text>
          </View>
        ))}
      </View>

      <ChatBox stationId={stationId} />

      <Text style={styles.footer}>
        Demo dataset is synthetic, modelled on CPCB Ganga monitoring patterns —
        not real CPCB data. Suitability checks are simplified guidance only.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 14, paddingBottom: 8 },
  header: {
    backgroundColor: colors.tealDark, borderRadius: 12,
    paddingHorizontal: 18, paddingTop: 20, paddingBottom: 18,
    marginTop: 48, marginBottom: 16, overflow: 'hidden',
  },
  headerRule: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 4,
    backgroundColor: colors.saffron,
  },
  h1: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: 0.2 },
  sub: { color: '#cfe3de', fontSize: 14, marginTop: 3 },
  headerMeta: { color: '#8fb5ad', fontSize: 12, marginTop: 8 },
  label: {
    fontSize: 12, fontWeight: '700', color: colors.muted,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8,
  },
  errorCard: {
    backgroundColor: colors.poorBg, borderRadius: 12, padding: 14, marginBottom: 12,
  },
  errorTitle: { fontWeight: '700', color: colors.poor, marginBottom: 4 },
  errorText: { color: colors.ink, fontSize: 13, lineHeight: 18 },
  retry: {
    alignSelf: 'flex-start', marginTop: 10, backgroundColor: colors.teal,
    borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7,
  },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  chips: { marginBottom: 14 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8,
  },
  chipActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipName: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  chipNameActive: { color: '#fff' },
  chipMeta: { color: colors.muted, fontSize: 11 },
  chipMetaActive: { color: '#cfe3de' },
  loading: { alignItems: 'center', paddingVertical: 32, gap: 10 },
  loadingText: { color: colors.muted, fontSize: 13 },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroStation: { fontSize: 18, fontWeight: '700', color: colors.ink },
  heroDate: { color: colors.muted, fontSize: 12, marginTop: 2 },
  categoryPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  categoryText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  wqiValue: { fontSize: 52, fontWeight: '800', lineHeight: 56 },
  wqiLabel: { fontSize: 14, fontWeight: '600', color: colors.ink },
  wqiScale: { fontSize: 12, color: colors.muted, marginTop: 2 },
  scaleTrack: {
    flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'visible',
    marginTop: 14, position: 'relative',
  },
  scaleZone: { height: 8 },
  scaleMarker: {
    position: 'absolute', top: -3, width: 3, height: 14,
    backgroundColor: colors.ink, borderRadius: 2, marginLeft: -1.5,
  },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  scaleLabel: { fontSize: 10, color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeYes: { backgroundColor: colors.goodBg },
  badgeNo: { backgroundColor: colors.poorBg },
  badgeText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  alert: {
    borderLeftWidth: 3, borderRadius: 6, padding: 10, marginTop: 8,
  },
  alertWarning: { backgroundColor: colors.watchBg, borderLeftColor: colors.watch },
  alertCritical: { backgroundColor: colors.poorBg, borderLeftColor: colors.poor },
  alertLevel: { fontSize: 10, fontWeight: '800', color: colors.muted, letterSpacing: 0.6 },
  alertText: { color: colors.ink, fontSize: 13, marginTop: 2, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: {
    width: '48%', borderWidth: 1, borderColor: colors.border,
    borderRadius: 10, padding: 12,
  },
  metricTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  metricValue: { fontSize: 20, fontWeight: '700', color: colors.ink, marginTop: 6 },
  metricUnit: { fontSize: 12, fontWeight: '500', color: colors.muted },
  metricStatus: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  forecastHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 10,
  },
  segmented: {
    flexDirection: 'row', backgroundColor: colors.tealSoft,
    borderRadius: 10, padding: 3,
  },
  segment: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  segmentActive: { backgroundColor: colors.teal },
  segmentText: { color: colors.tealDark, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: '#fff' },
  empty: { color: colors.muted, fontSize: 13 },
  tableRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 8, paddingHorizontal: 8, borderRadius: 6,
  },
  tableRowAlt: { backgroundColor: colors.bg },
  cell: { color: colors.ink, fontSize: 13 },
  cellDate: { color: colors.muted, minWidth: 92 },
  anomalyRow: {
    borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 9,
  },
  anomalyDate: { fontSize: 12, fontWeight: '700', color: colors.watch },
  anomalyText: { color: colors.ink, fontSize: 13, marginTop: 2, lineHeight: 18 },
  footer: {
    color: colors.muted, fontSize: 12, lineHeight: 17,
    marginVertical: 16, textAlign: 'center', paddingHorizontal: 8,
  },
});
