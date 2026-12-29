import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { api } from '../api';
import StationChips from '../components/StationChips';
import {
  EmptyState, ErrorBanner, Field, GlassCard, LevelPill, LoadingState,
  Pill, PrimaryButton, SectionHeader, Segmented, SuccessBanner,
} from '../components/ui';
import { colors, label as labelStyle, radius } from '../theme';
import {
  formatCount, formatDateRange, formatValue, prettyDate, titleCase,
} from '../utils/format';

// Admin panel (role = admin only; the API enforces this with 403):
// platform stats, model metrics, user management, alert broadcasts to a
// station's followers, and recent anomalies across all stations.
export default function AdminPanel({ stations, currentUserId, defaultStationId }) {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingId, setTogglingId] = useState(null);

  const [broadcastStation, setBroadcastStation] = useState(defaultStationId);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [level, setLevel] = useState('info');
  const [sending, setSending] = useState(false);
  const [broadcastError, setBroadcastError] = useState('');
  const [broadcastOk, setBroadcastOk] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [statsRes, usersRes, anomaliesRes] = await Promise.allSettled([
      api.adminStats(), api.adminUsers(), api.adminAnomalies(),
    ]);
    const failures = [];
    if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    else failures.push(statsRes.reason.message);
    if (usersRes.status === 'fulfilled') {
      setUsers(Array.isArray(usersRes.value.users) ? usersRes.value.users : []);
    } else failures.push(usersRes.reason.message);
    if (anomaliesRes.status === 'fulfilled') {
      setAnomalies(Array.isArray(anomaliesRes.value.anomalies) ? anomaliesRes.value.anomalies : []);
    } else failures.push(anomaliesRes.reason.message);
    setError(failures.length ? failures[0] : '');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!broadcastStation && stations.length) setBroadcastStation(stations[0].station_id);
  }, [stations, broadcastStation]);

  async function toggleActive(u) {
    setTogglingId(u.id);
    try {
      const d = await api.adminToggleActive(u.id);
      const updated = d.user || { ...u, is_active: !u.is_active };
      setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, ...updated } : x)));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setTogglingId(null);
    }
  }

  async function sendBroadcast() {
    setBroadcastError('');
    setBroadcastOk('');
    if (!broadcastStation) { setBroadcastError('Choose a station for this broadcast.'); return; }
    if (!title.trim()) { setBroadcastError('Give the broadcast a title.'); return; }
    if (!message.trim()) { setBroadcastError('Write the broadcast message.'); return; }
    setSending(true);
    try {
      const d = await api.adminBroadcast(broadcastStation, title.trim(), message.trim(), level);
      const st = stations.find((s) => s.station_id === broadcastStation);
      setBroadcastOk(
        `Broadcast sent to ${formatCount(d.recipients)} follower${d.recipients === 1 ? '' : 's'}` +
        `${st ? ` of ${st.station_name}` : ''}.`,
      );
      setTitle('');
      setMessage('');
      load();
    } catch (e) {
      setBroadcastError(e.message);
    } finally {
      setSending(false);
    }
  }

  const statCards = stats ? [
    { label: 'Total users', value: formatCount(stats.total_users) },
    { label: 'Active users', value: formatCount(stats.active_users) },
    { label: 'Stations', value: formatCount(stats.total_stations) },
    { label: 'Dataset rows', value: formatCount(stats.dataset_rows) },
    { label: 'Subscriptions', value: formatCount(stats.total_subscriptions) },
    { label: 'Broadcasts sent', value: formatCount(stats.total_broadcasts) },
  ] : [];
  const metrics = (stats && Array.isArray(stats.metrics_summary)) ? stats.metrics_summary : [];

  return (
    <View>
      <View style={styles.panelHead}>
        <Text style={styles.panelTitle}>Admin panel</Text>
        <TouchableOpacity style={styles.refreshBtn} onPress={load} disabled={loading}>
          <Text style={styles.refreshText}>{loading ? 'Refreshing…' : 'Refresh'}</Text>
        </TouchableOpacity>
      </View>

      <ErrorBanner message={error} onRetry={load} />
      {loading && !stats && <LoadingState text="Loading admin data…" />}

      {stats && (
        <GlassCard>
          <SectionHeader
            title="Platform overview"
            sub={`Dataset coverage: ${formatDateRange(stats.date_range)}`}
          />
          <View style={styles.statGrid}>
            {statCards.map((c) => (
              <View key={c.label} style={styles.statCard}>
                <Text style={styles.statValue}>{c.value}</Text>
                <Text style={styles.statLabel}>{c.label}</Text>
              </View>
            ))}
          </View>
        </GlassCard>
      )}

      {metrics.length > 0 && (
        <GlassCard>
          <SectionHeader title="Model performance" sub="Best model per forecast target" />
          {metrics.map((m, i) => (
            <View key={m.target || i} style={styles.metricRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.metricTarget}>{titleCase(m.target || 'Target')}</Text>
                <Text style={styles.metricModel}>{m.best_model || '—'}</Text>
              </View>
              <View style={styles.metricNums}>
                <Text style={styles.metricNum}>RMSE {formatValue(m.rmse)}</Text>
                <Text style={styles.metricNum}>R² {formatValue(m.r2)}</Text>
              </View>
            </View>
          ))}
        </GlassCard>
      )}

      <GlassCard>
        <SectionHeader
          title="Broadcast an alert"
          sub="Sent to every user following the chosen station. It appears in their Alerts tab."
        />
        <Text style={labelStyle}>Station</Text>
        <StationChips
          stations={stations}
          stationId={broadcastStation}
          onSelect={setBroadcastStation}
          showWqi={false}
        />
        <Field
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Bathing advisory at Varanasi"
        />
        <Field
          label="Message"
          value={message}
          onChangeText={setMessage}
          placeholder="What should followers know, and what should they do?"
          multiline
        />
        <Text style={labelStyle}>Level</Text>
        <Segmented
          options={[
            { label: 'Info', value: 'info' },
            { label: 'Warning', value: 'warning' },
            { label: 'Critical', value: 'critical' },
          ]}
          value={level}
          onChange={setLevel}
        />
        <View style={{ height: 14 }} />
        <ErrorBanner message={broadcastError} />
        <SuccessBanner message={broadcastOk} />
        <PrimaryButton title="Send broadcast" onPress={sendBroadcast} busy={sending} />
      </GlassCard>

      <GlassCard>
        <SectionHeader
          title="Users"
          sub={`${users.length} registered account${users.length === 1 ? '' : 's'}. Deactivated users cannot sign in.`}
        />
        {users.length === 0 && !loading && (
          <EmptyState title="No users returned" sub="Registered accounts will appear here." />
        )}
        {users.map((u) => {
          const isSelf = currentUserId != null && u.id === currentUserId;
          return (
            <View key={u.id} style={styles.userRow}>
              <View style={{ flex: 1 }}>
                <View style={styles.userNameRow}>
                  <Text style={styles.userName}>{u.name || 'Unnamed user'}</Text>
                  <Pill
                    text={u.role === 'admin' ? 'Admin' : 'Citizen'}
                    color={u.role === 'admin' ? '#ffffff' : colors.tealDark}
                    bg={u.role === 'admin' ? colors.blueDeep : colors.tealSoft}
                  />
                  <Pill
                    text={u.is_active ? 'Active' : 'Deactivated'}
                    color={u.is_active ? colors.good : colors.poor}
                    bg={u.is_active ? colors.goodBg : colors.poorBg}
                  />
                </View>
                <Text style={styles.userMeta}>
                  {u.email}
                  {u.created_at ? ` · Joined ${prettyDate(u.created_at)}` : ''}
                  {u.subscriptions_count != null
                    ? ` · Follows ${u.subscriptions_count} station${u.subscriptions_count === 1 ? '' : 's'}`
                    : ''}
                  {isSelf ? ' · You' : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.toggleBtn,
                  u.is_active ? styles.deactivateBtn : styles.activateBtn,
                  (isSelf || togglingId === u.id) && styles.toggleBtnOff,
                ]}
                onPress={() => toggleActive(u)}
                disabled={isSelf || togglingId === u.id}>
                <Text style={[
                  styles.toggleBtnText,
                  { color: u.is_active ? colors.poor : colors.good },
                ]}>
                  {togglingId === u.id ? '…' : u.is_active ? 'Deactivate' : 'Activate'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </GlassCard>

      <GlassCard>
        <SectionHeader
          title="Recent anomalies"
          sub="Unusual readings across all monitoring stations"
        />
        {anomalies.length === 0 && !loading && (
          <EmptyState title="No recent anomalies" sub="All stations are reading within their usual ranges." />
        )}
        {anomalies.slice(0, 12).map((a, i) => (
          <View key={a.id != null ? a.id : i} style={styles.anomalyRow}>
            <View style={styles.anomalyTop}>
              <LevelPill level={a.severity || a.level} />
              <Text style={styles.anomalyMeta} numberOfLines={1}>
                {a.station_name || a.station_id || 'Station'}
                {a.date ? ` · ${prettyDate(a.date)}` : ''}
              </Text>
            </View>
            <Text style={styles.anomalyText}>
              {a.message
                || [
                  a.parameter ? titleCase(a.parameter) : null,
                  a.value != null ? `recorded ${formatValue(a.value)}` : null,
                ].filter(Boolean).join(' ') || 'Unusual reading detected.'}
            </Text>
          </View>
        ))}
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  panelHead: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 8, marginBottom: 12,
  },
  panelTitle: { color: colors.onWater, fontSize: 19, fontWeight: '800' },
  refreshBtn: {
    backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: radius.pill,
    paddingHorizontal: 13, paddingVertical: 7,
  },
  refreshText: { color: colors.tealDark, fontWeight: '700', fontSize: 12.5 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48.4%', borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.md, padding: 13, backgroundColor: 'rgba(255,255,255,0.62)',
  },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.tealDark },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, marginTop: 3 },
  metricRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border,
  },
  metricTarget: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  metricModel: { color: colors.muted, fontSize: 12.5, marginTop: 1 },
  metricNums: { alignItems: 'flex-end' },
  metricNum: { color: colors.tealDark, fontSize: 12.5, fontWeight: '700' },
  userRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border,
  },
  userNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  userName: { color: colors.ink, fontWeight: '700', fontSize: 14.5 },
  userMeta: { color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 3 },
  toggleBtn: {
    borderWidth: 1, borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.6)',
  },
  deactivateBtn: { borderColor: 'rgba(176,58,46,0.45)' },
  activateBtn: { borderColor: 'rgba(23,122,76,0.45)' },
  toggleBtnOff: { opacity: 0.4 },
  toggleBtnText: { fontWeight: '700', fontSize: 12.5 },
  anomalyRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 11 },
  anomalyTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  anomalyMeta: { color: colors.muted, fontSize: 12.5, flex: 1 },
  anomalyText: { color: colors.ink, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
});
