import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { api } from '../api';
import {
  EmptyState, ErrorBanner, GlassCard, LevelPill, LoadingState,
  PrimaryButton, SectionHeader,
} from '../components/ui';
import { categoryColor, colors, radius } from '../theme';
import { prettyDateTime } from '../utils/format';

// Alerts tab: personal alert feed + station subscriptions. Both need an
// account, so signed-out users get a clear prompt instead of empty data.
export default function AlertsScreen({
  user, stations, subscriptions, onToggleSubscription, subscriptionBusy, onGoAccount,
}) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setError('');
      const d = await api.myAlerts();
      setAlerts(Array.isArray(d.alerts) ? d.alerts : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  if (!user) {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <GlassCard dark>
          <Text style={styles.promptTitle}>Alerts for the stations you care about</Text>
          <Text style={styles.promptText}>
            Create a free account to follow monitoring stations and receive
            water-quality alerts — bathing safety changes, pollution spikes
            and official broadcasts — in one feed.
          </Text>
          <PrimaryButton title="Sign in or create account" onPress={onGoAccount} style={{ marginTop: 16 }} />
        </GlassCard>
        <GlassCard>
          <SectionHeader
            title="How it works"
            sub="Follow a station, and alerts raised for it appear here. You can unfollow at any time."
          />
          {stations.slice(0, 4).map((st) => (
            <View key={st.station_id} style={styles.previewRow}>
              <View style={[styles.dot, { backgroundColor: categoryColor(st.latest_category) }]} />
              <Text style={styles.previewName}>{st.station_name}</Text>
              <Text style={styles.previewMeta}>
                {st.state || ''}{st.latest_wqi != null ? ` · WQI ${st.latest_wqi}` : ''}
              </Text>
            </View>
          ))}
          {stations.length === 0 && (
            <EmptyState title="Stations unavailable" sub="Check that the backend is running, then reopen this tab." />
          )}
        </GlassCard>
      </ScrollView>
    );
  }

  const unread = alerts.filter((a) => !a.is_read).length;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          tintColor="#ffffff"
          onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
        />
      )}>
      <ErrorBanner message={error} onRetry={load} />

      <GlassCard>
        <SectionHeader
          title="Stations you follow"
          sub={subscriptions.length
            ? `Following ${subscriptions.length} station${subscriptions.length === 1 ? '' : 's'}. Alerts for these stations appear below.`
            : 'You are not following any station yet. Turn one on to start receiving its alerts.'}
        />
        {stations.map((st) => {
          const on = subscriptions.includes(st.station_id);
          const busy = subscriptionBusy === st.station_id;
          return (
            <View key={st.station_id} style={styles.stationRow}>
              <View style={[styles.dot, { backgroundColor: categoryColor(st.latest_category) }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stationName}>{st.station_name}</Text>
                <Text style={styles.stationMeta}>
                  {st.state || ''}
                  {st.latest_wqi != null ? ` · WQI ${st.latest_wqi}` : ''}
                  {st.latest_category ? ` · ${st.latest_category}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.toggle, on && styles.toggleOn, busy && styles.toggleBusy]}
                onPress={() => onToggleSubscription(st.station_id)}
                disabled={busy}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}>
                <View style={[styles.toggleKnob, on && styles.toggleKnobOn]} />
              </TouchableOpacity>
              <Text style={[styles.toggleLabel, on && styles.toggleLabelOn]}>
                {busy ? '…' : on ? 'On' : 'Off'}
              </Text>
            </View>
          );
        })}
        {stations.length === 0 && (
          <EmptyState title="No stations loaded" sub="Pull to refresh once the backend is reachable." />
        )}
      </GlassCard>

      <GlassCard>
        <SectionHeader
          title="Your alerts"
          sub={alerts.length
            ? `${alerts.length} alert${alerts.length === 1 ? '' : 's'}${unread ? ` · ${unread} unread` : ''}`
            : 'Alerts for your followed stations will appear here.'}
        />
        {loading && alerts.length === 0 && <LoadingState text="Loading your alerts…" />}
        {!loading && alerts.length === 0 && (
          <EmptyState
            title="No alerts yet"
            sub={subscriptions.length
              ? 'Nothing needs your attention at your followed stations right now.'
              : 'Follow a station above to start receiving its alerts.'}
          />
        )}
        {alerts.map((a, i) => (
          <View key={a.id != null ? a.id : i} style={styles.alertRow}>
            <View style={styles.alertTop}>
              <LevelPill level={a.level} />
              {!a.is_read && <View style={styles.unreadDot} />}
              <Text style={styles.alertMeta} numberOfLines={1}>
                {a.station_name || a.station_id || ''}
                {a.created_at ? ` · ${prettyDateTime(a.created_at)}` : ''}
              </Text>
            </View>
            {!!a.title && <Text style={styles.alertTitle}>{a.title}</Text>}
            {!!a.message && <Text style={styles.alertText}>{a.message}</Text>}
            {!!a.source && <Text style={styles.alertSource}>Source: {a.source}</Text>}
          </View>
        ))}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 118 },
  promptTitle: { color: colors.onWater, fontSize: 19, fontWeight: '800', lineHeight: 25 },
  promptText: { color: colors.onWaterSoft, fontSize: 14, lineHeight: 20, marginTop: 8 },
  previewRow: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  previewName: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  previewMeta: { color: colors.muted, fontSize: 12.5 },
  stationRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 11, borderTopWidth: 1, borderTopColor: colors.border,
  },
  stationName: { color: colors.ink, fontWeight: '700', fontSize: 14.5 },
  stationMeta: { color: colors.muted, fontSize: 12.5, marginTop: 1 },
  toggle: {
    width: 48, height: 28, borderRadius: radius.pill, padding: 3,
    backgroundColor: 'rgba(70,98,107,0.35)', justifyContent: 'center',
  },
  toggleOn: { backgroundColor: colors.teal },
  toggleBusy: { opacity: 0.55 },
  toggleKnob: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff',
    alignSelf: 'flex-start',
  },
  toggleKnobOn: { alignSelf: 'flex-end' },
  toggleLabel: { width: 26, color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  toggleLabelOn: { color: colors.tealDark },
  alertRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 12 },
  alertTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue },
  alertMeta: { color: colors.muted, fontSize: 12, flex: 1 },
  alertTitle: { color: colors.ink, fontWeight: '700', fontSize: 14.5, marginTop: 7 },
  alertText: { color: colors.ink, fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  alertSource: { color: colors.faint, fontSize: 11.5, marginTop: 5 },
});
