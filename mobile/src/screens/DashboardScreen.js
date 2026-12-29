import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { api } from '../api';
import ForecastChart from '../components/ForecastChart';
import StationChips from '../components/StationChips';
import {
  EmptyState, ErrorBanner, GlassCard, LoadingState, Pill, SectionHeader, Segmented,
} from '../components/ui';
import {
  categoryBg, categoryColor, colors, label as labelStyle, levelStyle,
  radius, scoreStatus,
} from '../theme';
import { formatValue, prettyDate, titleCase } from '../utils/format';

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

function anomalyText(a) {
  if (a.message) return a.message;
  const parts = [];
  if (a.parameter) parts.push(titleCase(a.parameter));
  if (a.value != null) parts.push(`recorded ${formatValue(a.value)}`);
  if (a.severity || a.level) parts.push(`(${a.severity || a.level})`);
  return parts.length ? parts.join(' ') : 'Unusual reading detected.';
}

export default function DashboardScreen({
  stations, stationId, onSelectStation, stationsError, onRetryStations,
  user, subscriptions, onToggleSubscription, subscriptionBusy, onGoAccount,
}) {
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
      setForecast(Array.isArray(fc.forecast) ? fc.forecast : []);
      setAnomalies(Array.isArray(an.anomalies) ? an.anomalies : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(stationId, days); }, [stationId, days, load]);

  const s = current && current.station;
  const selected = stations.find((st) => st.station_id === stationId);
  const subscribed = subscriptions.includes(stationId);
  const suitability = (current && current.suitability) || {};
  const stationAlerts = (current && current.alerts) || [];
  const history = ((current && current.history_30d) || [])
    .map((h) => (h && typeof h === 'object' ? h.wqi : h));

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          tintColor="#ffffff"
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([load(stationId, days), onRetryStations()]);
            setRefreshing(false);
          }}
        />
      )}>
      <Text style={[labelStyle, styles.onWaterLabel]}>Monitoring station</Text>
      <StationChips stations={stations} stationId={stationId} onSelect={onSelectStation} />

      <ErrorBanner
        message={stationsError || error}
        onRetry={() => { onRetryStations(); load(stationId, days); }}
      />

      {loading && !current && <LoadingState text="Loading station data…" />}

      {s && (
        <GlassCard>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroStation}>
                {s.station_name || (selected && selected.station_name) || stationId}
                {selected && selected.state ? `, ${selected.state}` : ''}
              </Text>
              <Text style={styles.heroDate}>
                {prettyDate(s.date)}{s.season ? ` · ${titleCase(s.season)} season` : ''}
              </Text>
            </View>
            <Pill
              text={current.category || '—'}
              color="#ffffff"
              bg={categoryColor(current.category)}
            />
          </View>

          <View style={styles.heroMain}>
            <View style={[styles.wqiRing, { borderColor: categoryColor(current.category) }]}>
              <Text style={[styles.wqiValue, { color: categoryColor(current.category) }]}>
                {formatValue(current.wqi)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.wqiLabel}>Water Quality Index</Text>
              <Text style={styles.wqiScale}>Scale 0–100 · higher is cleaner</Text>
              {user ? (
                <TouchableOpacity
                  style={[styles.followBtn, subscribed && styles.followBtnActive]}
                  onPress={() => onToggleSubscription(stationId)}
                  disabled={subscriptionBusy === stationId}>
                  <Text style={[styles.followText, subscribed && styles.followTextActive]}>
                    {subscriptionBusy === stationId
                      ? 'Updating…'
                      : subscribed ? 'Following this station' : 'Follow this station'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.followBtn} onPress={onGoAccount}>
                  <Text style={styles.followText}>Sign in to follow & get alerts</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* WQI scale with marker at the current score */}
          <View style={styles.scaleTrack}>
            <View style={[styles.scaleZone, styles.zoneFirst, { flex: 40, backgroundColor: 'rgba(176,58,46,0.35)' }]} />
            <View style={[styles.scaleZone, { flex: 20, backgroundColor: 'rgba(198,90,30,0.35)' }]} />
            <View style={[styles.scaleZone, { flex: 20, backgroundColor: 'rgba(214,144,20,0.38)' }]} />
            <View style={[styles.scaleZone, styles.zoneLast, { flex: 20, backgroundColor: 'rgba(23,122,76,0.38)' }]} />
            <View
              style={[
                styles.scaleMarker,
                { left: `${Math.min(98, Math.max(1, Number(current.wqi) || 0))}%` },
              ]}
            />
          </View>
          <View style={styles.scaleLabels}>
            <Text style={styles.scaleLabel}>Very Poor</Text>
            <Text style={styles.scaleLabel}>Poor</Text>
            <Text style={styles.scaleLabel}>Moderate</Text>
            <Text style={styles.scaleLabel}>Good</Text>
          </View>

          {Object.keys(suitability).length > 0 && (
            <>
              <Text style={[labelStyle, { marginTop: 18 }]}>Suitable for</Text>
              <View style={styles.badges}>
                {Object.entries(suitability).map(([k, v]) => (
                  <View key={k} style={[styles.badge, v ? styles.badgeYes : styles.badgeNo]}>
                    <Text style={[styles.badgeText, { color: v ? colors.good : colors.poor }]}>
                      {v ? 'Yes' : 'No'} · {titleCase(k)}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {stationAlerts.length > 0 && (
            <View style={{ marginTop: 14 }}>
              {stationAlerts.map((a, i) => {
                const ls = levelStyle(a.level);
                return (
                  <View
                    key={i}
                    style={[styles.alert, { backgroundColor: ls.bg, borderLeftColor: ls.color }]}>
                    <Text style={[styles.alertLevel, { color: ls.color }]}>{ls.label}</Text>
                    <Text style={styles.alertText}>{a.message}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </GlassCard>
      )}

      {s && (
        <GlassCard>
          <SectionHeader
            title="Parameters"
            sub="Status from CPCB-style sub-scores computed by the backend"
          />
          <View style={styles.grid}>
            {PARAMETERS.map(({ key, label, unit }) => {
              // Temperature has no CPCB sub-score, so it is shown as recorded only.
              const status = current.sub_scores && key in current.sub_scores
                ? scoreStatus(current.sub_scores[key])
                : { label: 'Recorded', color: colors.muted, bg: colors.track };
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
                  <View style={[styles.metricStatusPill, { backgroundColor: status.bg }]}>
                    <Text style={[styles.metricStatus, { color: status.color }]}>
                      {status.label}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        </GlassCard>
      )}

      <View style={styles.forecastHead}>
        <Text style={[labelStyle, styles.onWaterLabel, { marginBottom: 0 }]}>Forecast period</Text>
        <View style={{ width: 196 }}>
          <Segmented
            options={[
              { label: '7 days', value: 7 },
              { label: '14 days', value: 14 },
              { label: '30 days', value: 30 },
            ]}
            value={days}
            onChange={setDays}
          />
        </View>
      </View>

      {current && <ForecastChart history={history} forecast={forecast} days={days} />}

      <GlassCard>
        <SectionHeader
          title="Forecast detail"
          sub={forecast[0] && forecast[0].model ? `Model: ${forecast[0].model}` : 'ML forecast'}
        />
        {forecast.length === 0
          ? <EmptyState title="No forecast available" sub="Pull to refresh, or check that the backend is running." />
          : forecast.map((f, i) => (
            <View key={f.date || i} style={[styles.tableRow, i % 2 === 1 && styles.tableRowAlt]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cellDate}>{prettyDate(f.date)}</Text>
                <Text style={styles.cellSub}>
                  DO {formatValue(f.do_mg_l)} · BOD {formatValue(f.bod_mg_l)} · pH {formatValue(f.ph)}
                  {f.turbidity_ntu != null ? ` · Turbidity ${formatValue(f.turbidity_ntu)} NTU` : ''}
                </Text>
              </View>
              <View style={styles.wqiCell}>
                <View style={[styles.wqiChip, { backgroundColor: categoryBg(f.category) }]}>
                  <Text style={[styles.wqiChipText, { color: categoryColor(f.category) }]}>
                    WQI {formatValue(f.wqi)}
                  </Text>
                </View>
                {(f.wqi_ci_low != null || f.wqi_ci_high != null) && (
                  <Text style={styles.ciText}>
                    {formatValue(f.wqi_ci_low)}–{formatValue(f.wqi_ci_high)}
                  </Text>
                )}
              </View>
            </View>
          ))}
      </GlassCard>

      <GlassCard>
        <SectionHeader
          title="Anomaly alerts"
          sub="Unusual readings detected in the last year (rolling z-score)"
        />
        {anomalies.length === 0
          ? <EmptyState title="No anomalies detected" sub="Readings at this station are within their usual range." />
          : anomalies.slice(0, 8).map((a, i) => (
            <View key={a.id || i} style={styles.anomalyRow}>
              <Text style={styles.anomalyDate}>
                {prettyDate(a.date)}
                {a.parameter ? ` · ${titleCase(a.parameter)}` : ''}
              </Text>
              <Text style={styles.anomalyText}>{anomalyText(a)}</Text>
            </View>
          ))}
      </GlassCard>

      <Text style={styles.footer}>
        Demo dataset is synthetic, modelled on CPCB Ganga monitoring patterns —
        not real CPCB data. Suitability checks are simplified guidance only.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 118 },
  onWaterLabel: { color: colors.onWaterSoft },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroStation: { fontSize: 19, fontWeight: '800', color: colors.ink },
  heroDate: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  heroMain: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 16 },
  wqiRing: {
    width: 96, height: 96, borderRadius: 48, borderWidth: 5,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
  wqiValue: { fontSize: 34, fontWeight: '800' },
  wqiLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  wqiScale: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  followBtn: {
    alignSelf: 'flex-start', marginTop: 10, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.teal, paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  followBtnActive: { backgroundColor: colors.teal },
  followText: { color: colors.tealDark, fontSize: 12.5, fontWeight: '700' },
  followTextActive: { color: '#fff' },
  scaleTrack: {
    flexDirection: 'row', height: 9, marginTop: 18, position: 'relative',
  },
  scaleZone: { height: 9 },
  zoneFirst: { borderTopLeftRadius: 5, borderBottomLeftRadius: 5 },
  zoneLast: { borderTopRightRadius: 5, borderBottomRightRadius: 5 },
  scaleMarker: {
    position: 'absolute', top: -3.5, width: 3.5, height: 16,
    backgroundColor: colors.ink, borderRadius: 2, marginLeft: -1.75,
  },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  scaleLabel: { fontSize: 10.5, color: colors.muted, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
  badgeYes: { backgroundColor: colors.goodBg },
  badgeNo: { backgroundColor: colors.poorBg },
  badgeText: { fontSize: 12.5, fontWeight: '700' },
  alert: { borderLeftWidth: 3.5, borderRadius: 8, padding: 11, marginTop: 8 },
  alertLevel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7, textTransform: 'uppercase' },
  alertText: { color: colors.ink, fontSize: 13.5, marginTop: 2, lineHeight: 19 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: {
    width: '48.4%', borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: 12, backgroundColor: 'rgba(255,255,255,0.62)',
  },
  metricTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  metricValue: { fontSize: 21, fontWeight: '800', color: colors.ink, marginTop: 7 },
  metricUnit: { fontSize: 12, fontWeight: '500', color: colors.muted },
  metricStatusPill: {
    alignSelf: 'flex-start', borderRadius: radius.pill,
    paddingHorizontal: 8, paddingVertical: 3, marginTop: 7,
  },
  metricStatus: { fontSize: 11.5, fontWeight: '700' },
  forecastHead: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12, gap: 10,
  },
  tableRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 9, paddingHorizontal: 9, borderRadius: 9,
  },
  tableRowAlt: { backgroundColor: 'rgba(8,127,140,0.07)' },
  cellDate: { color: colors.ink, fontSize: 13.5, fontWeight: '700' },
  cellSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  wqiCell: { alignItems: 'flex-end' },
  wqiChip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  wqiChipText: { fontSize: 13, fontWeight: '800' },
  ciText: { color: colors.faint, fontSize: 11, marginTop: 3 },
  anomalyRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 10 },
  anomalyDate: { fontSize: 12, fontWeight: '800', color: colors.watch },
  anomalyText: { color: colors.ink, fontSize: 13.5, marginTop: 2, lineHeight: 19 },
  footer: {
    color: colors.onWaterSoft, fontSize: 12, lineHeight: 17,
    marginTop: 4, textAlign: 'center', paddingHorizontal: 10,
  },
});
