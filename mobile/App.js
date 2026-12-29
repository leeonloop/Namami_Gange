import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView, Platform, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Path } from 'react-native-svg';
import { api } from './src/api';
import WaterBackground from './src/components/WaterBackground';
import AccountScreen from './src/screens/AccountScreen';
import AlertsScreen from './src/screens/AlertsScreen';
import AssistantScreen from './src/screens/AssistantScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import { colors, radius, shadow } from './src/theme';

// Namami Gange — React Native (Expo) app, Python FastAPI backend.
// Ganga water-quality monitoring for citizens and administrators:
// live WQI dashboard, station alerts, a source-cited assistant and
// account/admin tools, in a blue-green glass-over-water theme.
//
// Navigation is state-based (no navigation library installed): four
// tabs, one screen component each under src/screens/.

const TABS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'assistant', label: 'Assistant' },
  { key: 'account', label: 'Account' },
];

// Minimal line icons drawn with react-native-svg — no icon font needed.
function TabIcon({ name, active }) {
  const stroke = active ? '#ffffff' : colors.onWaterMuted;
  const common = {
    fill: 'none', stroke, strokeWidth: 1.9,
    strokeLinecap: 'round', strokeLinejoin: 'round',
  };
  return (
    <Svg width={23} height={23} viewBox="0 0 24 24">
      {name === 'dashboard' && (
        <>
          <Path d="M4 20V10" {...common} />
          <Path d="M10 20V4" {...common} />
          <Path d="M16 20v-7" {...common} />
          <Path d="M21 20H3" {...common} />
        </>
      )}
      {name === 'alerts' && (
        <>
          <Path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15L6 16z" {...common} />
          <Path d="M10 21a2.2 2.2 0 0 0 4 0" {...common} />
        </>
      )}
      {name === 'assistant' && (
        <>
          <Path
            d="M20 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h3v4l5-4h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1z"
            {...common}
          />
          <Path d="M7.5 9h9M7.5 12.5h6" {...common} />
        </>
      )}
      {name === 'account' && (
        <>
          <Circle cx="12" cy="8" r="3.6" {...common} />
          <Path d="M5 20c1.4-3.2 4-4.6 7-4.6s5.6 1.4 7 4.6" {...common} />
        </>
      )}
    </Svg>
  );
}

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [stations, setStations] = useState([]);
  const [stationsError, setStationsError] = useState('');
  const [stationId, setStationId] = useState('varanasi');
  const [user, setUser] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [subscriptionBusy, setSubscriptionBusy] = useState(null);
  const [subscriptionError, setSubscriptionError] = useState('');

  const loadStations = useCallback(async () => {
    try {
      const d = await api.stations();
      const list = Array.isArray(d.stations) ? d.stations : [];
      setStations(list);
      setStationsError('');
      // Keep the selection valid if the default station is absent.
      setStationId((current) => (
        list.some((st) => st.station_id === current)
          ? current
          : (list[0] ? list[0].station_id : current)
      ));
    } catch (e) {
      setStationsError(e.message);
    }
  }, []);

  useEffect(() => { loadStations(); }, [loadStations]);

  // Called after login/register succeeds: store the token first (so the
  // follow-up calls are authenticated), then load profile + follows.
  const handleAuth = useCallback(async (data) => {
    api.setToken(data.token);
    setUser(data.user || null);
    setSubscriptionError('');
    try {
      const me = await api.me();
      if (me.user) setUser(me.user);
      if (Array.isArray(me.subscriptions)) {
        setSubscriptions(me.subscriptions);
      } else {
        const subs = await api.subscriptions();
        setSubscriptions(Array.isArray(subs.subscriptions) ? subs.subscriptions : []);
      }
    } catch (e) {
      // The login itself succeeded; follows can still load via Alerts.
      try {
        const subs = await api.subscriptions();
        setSubscriptions(Array.isArray(subs.subscriptions) ? subs.subscriptions : []);
      } catch (ignored) {
        setSubscriptions([]);
      }
    }
    setTab(data.user && data.user.role === 'admin' ? 'account' : 'dashboard');
  }, []);

  const handleLogout = useCallback(async () => {
    try { await api.logout(); } catch (e) { /* local sign-out still proceeds */ }
    api.setToken(null);
    setUser(null);
    setSubscriptions([]);
    setSubscriptionError('');
    setTab('dashboard');
  }, []);

  const toggleSubscription = useCallback(async (id) => {
    if (!user || subscriptionBusy) return;
    setSubscriptionBusy(id);
    setSubscriptionError('');
    try {
      const d = subscriptions.includes(id)
        ? await api.unsubscribe(id)
        : await api.subscribe(id);
      setSubscriptions(Array.isArray(d.subscriptions) ? d.subscriptions : []);
    } catch (e) {
      setSubscriptionError(e.message);
    } finally {
      setSubscriptionBusy(null);
    }
  }, [user, subscriptions, subscriptionBusy]);

  const selected = stations.find((st) => st.station_id === stationId);

  return (
    <View style={styles.root}>
      <WaterBackground />
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.h1}>Namami Gange</Text>
          <Text style={styles.sub}>Ganga Water Quality Forecasting System</Text>
          <Text style={styles.headerMeta}>
            SIH-1694{selected ? ` · ${selected.station_name}${selected.state ? `, ${selected.state}` : ''}` : ' · Monitoring dashboard'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.accountChip}
          onPress={() => setTab('account')}
          accessibilityRole="button">
          <Text style={styles.accountChipText} numberOfLines={1}>
            {user
              ? `${(user.name || user.email || 'Account').split(' ')[0]}${user.role === 'admin' ? ' · Admin' : ''}`
              : 'Sign in'}
          </Text>
        </TouchableOpacity>
      </View>

      {!!subscriptionError && (
        <TouchableOpacity
          style={styles.toast}
          onPress={() => setSubscriptionError('')}>
          <Text style={styles.toastText}>{subscriptionError} (tap to dismiss)</Text>
        </TouchableOpacity>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {tab === 'dashboard' && (
          <DashboardScreen
            stations={stations}
            stationId={stationId}
            onSelectStation={setStationId}
            stationsError={stationsError}
            onRetryStations={loadStations}
            user={user}
            subscriptions={subscriptions}
            onToggleSubscription={toggleSubscription}
            subscriptionBusy={subscriptionBusy}
            onGoAccount={() => setTab('account')}
          />
        )}
        {tab === 'alerts' && (
          <AlertsScreen
            user={user}
            stations={stations}
            subscriptions={subscriptions}
            onToggleSubscription={toggleSubscription}
            subscriptionBusy={subscriptionBusy}
            onGoAccount={() => setTab('account')}
          />
        )}
        {tab === 'assistant' && (
          <AssistantScreen
            stations={stations}
            stationId={stationId}
            onSelectStation={setStationId}
            user={user}
            onGoAccount={() => setTab('account')}
          />
        )}
        {tab === 'account' && (
          <AccountScreen
            user={user}
            stations={stations}
            subscriptions={subscriptions}
            stationId={stationId}
            onAuth={handleAuth}
            onLogout={handleLogout}
          />
        )}
      </KeyboardAvoidingView>

      {/* Bottom tab bar: dark frosted glass over the water */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setTab(t.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}>
              <TabIcon name={t.key} active={active} />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {t.key === 'account' && user && user.role === 'admin' ? 'Admin' : t.label}
              </Text>
              {t.key === 'alerts' && user && subscriptions.length > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{subscriptions.length}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.deep },
  header: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    marginHorizontal: 16, marginTop: 52, marginBottom: 4,
    backgroundColor: colors.glassDark,
    borderWidth: 1, borderColor: colors.glassDarkBorder,
    borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 16,
    ...shadow,
  },
  h1: { color: colors.onWater, fontSize: 25, fontWeight: '800', letterSpacing: 0.2 },
  sub: { color: colors.onWaterSoft, fontSize: 13.5, marginTop: 3 },
  headerMeta: { color: colors.onWaterMuted, fontSize: 12, marginTop: 7, fontWeight: '600' },
  accountChip: {
    backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: radius.pill,
    paddingHorizontal: 13, paddingVertical: 8, maxWidth: 150,
  },
  accountChipText: { color: colors.tealDark, fontWeight: '800', fontSize: 12.5 },
  toast: {
    marginHorizontal: 16, marginTop: 10, borderRadius: radius.md, padding: 12,
    backgroundColor: 'rgba(255,241,240,0.96)', borderWidth: 1,
    borderColor: 'rgba(176,58,46,0.4)',
  },
  toastText: { color: colors.poor, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  tabBar: {
    position: 'absolute', left: 14, right: 14, bottom: 16,
    flexDirection: 'row', gap: 6, padding: 7,
    backgroundColor: 'rgba(3,42,56,0.82)',
    borderWidth: 1, borderColor: colors.glassDarkBorder,
    borderRadius: 24,
    ...shadow,
  },
  tab: {
    flex: 1, alignItems: 'center', paddingVertical: 8,
    borderRadius: 18, position: 'relative',
  },
  tabActive: { backgroundColor: 'rgba(18,165,148,0.85)' },
  tabLabel: { color: colors.onWaterMuted, fontSize: 11.5, fontWeight: '700', marginTop: 3 },
  tabLabelActive: { color: '#ffffff' },
  tabBadge: {
    position: 'absolute', top: 3, right: '22%',
    minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.sky, alignItems: 'center', justifyContent: 'center',
  },
  tabBadgeText: { color: colors.deep, fontSize: 10.5, fontWeight: '800' },
});
