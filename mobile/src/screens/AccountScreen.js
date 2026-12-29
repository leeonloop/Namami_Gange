import React, { useState } from 'react';
import {
  ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { api } from '../api';
import {
  ErrorBanner, Field, GhostButton, GlassCard, Pill, PrimaryButton,
  SectionHeader, Segmented,
} from '../components/ui';
import { colors, radius } from '../theme';
import { initials, prettyDate } from '../utils/format';
import AdminPanel from './AdminPanel';

// Demo accounts seeded by the backend, shown so reviewers and judges can
// sign in immediately. Tapping one fills the login form.
const DEMO_ACCOUNTS = [
  { label: 'Admin demo', email: 'admin@namamigange.in', password: 'Admin@123' },
  { label: 'Citizen demo', email: 'citizen@namamigange.in', password: 'Citizen@123' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Account tab: sign in / create account when signed out; profile,
// followed stations and (for admins) the full admin panel when signed in.
export default function AccountScreen({
  user, stations, subscriptions, stationId, onAuth, onLogout,
}) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  function fillDemo(demo) {
    setMode('login');
    setEmail(demo.email);
    setPassword(demo.password);
    setError('');
  }

  async function submit() {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'register' && password !== confirm) {
      setError('Passwords do not match. Please re-enter them.');
      return;
    }
    setBusy(true);
    try {
      const data = mode === 'register'
        ? await api.register(name.trim(), cleanEmail, password)
        : await api.login(cleanEmail, password);
      await onAuth(data);
      setPassword('');
      setConfirm('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <GlassCard dark>
          <Text style={styles.welcomeTitle}>Welcome to Namami Gange</Text>
          <Text style={styles.welcomeText}>
            Follow stations, receive water-quality alerts and keep your
            assistant history — with a free citizen account.
          </Text>
        </GlassCard>

        <GlassCard>
          <Segmented
            options={[
              { label: 'Sign in', value: 'login' },
              { label: 'Create account', value: 'register' },
            ]}
            value={mode}
            onChange={(v) => { setMode(v); setError(''); }}
          />
          <View style={{ height: 16 }} />
          <ErrorBanner message={error} />
          {mode === 'register' && (
            <Field
              label="Full name"
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              autoCapitalize="words"
              autoComplete="name"
            />
          )}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.in"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
            secure
            autoCapitalize="none"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
          {mode === 'register' && (
            <Field
              label="Confirm password"
              value={confirm}
              onChangeText={setConfirm}
              placeholder="Re-enter your password"
              secure
              autoCapitalize="none"
              autoComplete="new-password"
            />
          )}
          <PrimaryButton
            title={mode === 'register' ? 'Create my account' : 'Sign in'}
            onPress={submit}
            busy={busy}
          />
          <Text style={styles.formNote}>
            {mode === 'register'
              ? 'Your account is created immediately — no verification step.'
              : 'New here? Switch to Create account above; it takes a few seconds.'}
          </Text>
        </GlassCard>

        <GlassCard>
          <SectionHeader
            title="Demo accounts"
            sub="For reviewers and judges. Tap one to fill the sign-in form, then press Sign in."
          />
          {DEMO_ACCOUNTS.map((demo) => (
            <TouchableOpacity
              key={demo.email}
              style={styles.demoRow}
              onPress={() => fillDemo(demo)}
              accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.demoLabel}>{demo.label}</Text>
                <Text style={styles.demoCreds}>{demo.email} · {demo.password}</Text>
              </View>
              <Text style={styles.demoUse}>Use</Text>
            </TouchableOpacity>
          ))}
        </GlassCard>
      </ScrollView>
    );
  }

  const followedNames = subscriptions
    .map((id) => {
      const st = stations.find((s) => s.station_id === id);
      return st ? st.station_name : id;
    });

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <GlassCard>
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user.name, user.email)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>{user.name || 'Namami Gange user'}</Text>
            <Text style={styles.profileEmail}>{user.email}</Text>
            <View style={styles.profilePills}>
              <Pill
                text={user.role === 'admin' ? 'Administrator' : 'Citizen'}
                color={user.role === 'admin' ? '#ffffff' : colors.tealDark}
                bg={user.role === 'admin' ? colors.blueDeep : colors.tealSoft}
              />
              <Pill
                text={user.is_active === false ? 'Deactivated' : 'Active account'}
                color={user.is_active === false ? colors.poor : colors.good}
                bg={user.is_active === false ? colors.poorBg : colors.goodBg}
              />
            </View>
          </View>
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoCell}>
            <Text style={styles.infoValue}>{subscriptions.length}</Text>
            <Text style={styles.infoLabel}>Stations followed</Text>
          </View>
          <View style={styles.infoCell}>
            <Text style={styles.infoValue}>{user.created_at ? prettyDate(user.created_at) : '—'}</Text>
            <Text style={styles.infoLabel}>Member since</Text>
          </View>
        </View>

        <Text style={styles.followedLabel}>Following</Text>
        <Text style={styles.followedText}>
          {followedNames.length
            ? followedNames.join(' · ')
            : 'No stations yet — follow one from the Dashboard or Alerts tab.'}
        </Text>

        <GhostButton
          title={loggingOut ? 'Signing out…' : 'Sign out'}
          danger
          disabled={loggingOut}
          style={{ marginTop: 18 }}
          onPress={async () => {
            setLoggingOut(true);
            try { await onLogout(); } finally { setLoggingOut(false); }
          }}
        />
      </GlassCard>

      {user.role === 'admin' && (
        <AdminPanel
          stations={stations}
          currentUserId={user.id}
          defaultStationId={stationId}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 118 },
  welcomeTitle: { color: colors.onWater, fontSize: 20, fontWeight: '800' },
  welcomeText: { color: colors.onWaterSoft, fontSize: 14, lineHeight: 20, marginTop: 7 },
  formNote: { color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 12, textAlign: 'center' },
  demoRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.62)', padding: 13, marginBottom: 10,
  },
  demoLabel: { color: colors.ink, fontWeight: '700', fontSize: 14 },
  demoCreds: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  demoUse: { color: colors.teal, fontWeight: '800', fontSize: 13 },
  profileTop: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  avatar: {
    width: 62, height: 62, borderRadius: 31, backgroundColor: colors.teal,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.7)',
  },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  profileName: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  profileEmail: { color: colors.muted, fontSize: 13.5, marginTop: 2 },
  profilePills: { flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  infoGrid: { flexDirection: 'row', gap: 10, marginTop: 18 },
  infoCell: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.62)', padding: 13,
  },
  infoValue: { color: colors.tealDark, fontSize: 16, fontWeight: '800' },
  infoLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 3 },
  followedLabel: {
    color: colors.muted, fontSize: 11.5, fontWeight: '700',
    textTransform: 'uppercase', letterSpacing: 0.9, marginTop: 18, marginBottom: 5,
  },
  followedText: { color: colors.ink, fontSize: 13.5, lineHeight: 19 },
});
