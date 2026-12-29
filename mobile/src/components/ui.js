import React, { useState } from 'react';
import {
  ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import {
  card, cardDark, colors, label as labelStyle, levelStyle, radius,
  sectionSub, sectionTitle,
} from '../theme';

// Shared building blocks so every screen speaks the same glass language.

export function GlassCard({ children, style, dark = false }) {
  return <View style={[dark ? cardDark : card, style]}>{children}</View>;
}

export function SectionHeader({ title, sub, dark = false }) {
  return (
    <View>
      <Text style={[sectionTitle, dark && { color: colors.onWater }]}>{title}</Text>
      {!!sub && (
        <Text style={[sectionSub, dark && { color: colors.onWaterSoft }]}>{sub}</Text>
      )}
    </View>
  );
}

export function Pill({ text, color, bg }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg || colors.track }]}>
      <Text style={[styles.pillText, { color: color || colors.tealDark }]}>{text}</Text>
    </View>
  );
}

export function LevelPill({ level }) {
  const s = levelStyle(level);
  return <Pill text={s.label} color={s.color} bg={s.bg} />;
}

export function PrimaryButton({ title, onPress, busy = false, disabled = false, style }) {
  const off = busy || disabled;
  return (
    <TouchableOpacity
      style={[styles.primary, off && styles.disabled, style]}
      onPress={onPress}
      disabled={off}
      accessibilityRole="button">
      {busy
        ? <ActivityIndicator size="small" color="#fff" />
        : <Text style={styles.primaryText}>{title}</Text>}
    </TouchableOpacity>
  );
}

export function GhostButton({ title, onPress, disabled = false, danger = false, style }) {
  return (
    <TouchableOpacity
      style={[styles.ghost, danger && styles.ghostDanger, disabled && styles.disabled, style]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button">
      <Text style={[styles.ghostText, danger && { color: colors.poor }]}>{title}</Text>
    </TouchableOpacity>
  );
}

// Labelled text field with an optional show/hide toggle for passwords.
export function Field({
  label, value, onChangeText, placeholder, secure = false, multiline = false,
  keyboardType, autoCapitalize = 'sentences', autoComplete, editable = true,
}) {
  const [show, setShow] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      {!!label && <Text style={[labelStyle, styles.fieldLabel]}>{label}</Text>}
      <View style={[styles.inputRow, multiline && styles.inputRowMulti]}>
        <TextInput
          style={[styles.input, multiline && styles.inputMulti]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          secureTextEntry={secure && !show}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          autoCorrect={false}
          editable={editable}
        />
        {secure && (
          <TouchableOpacity onPress={() => setShow((v) => !v)} style={styles.showBtn}>
            <Text style={styles.showText}>{show ? 'Hide' : 'Show'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <View style={styles.error}>
      <Text style={styles.errorTitle}>Something needs attention</Text>
      <Text style={styles.errorText}>{message}</Text>
      {!!onRetry && (
        <TouchableOpacity style={styles.retry} onPress={onRetry}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <View style={styles.success}>
      <Text style={styles.successText}>{message}</Text>
    </View>
  );
}

export function EmptyState({ title, sub }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!sub && <Text style={styles.emptySub}>{sub}</Text>}
    </View>
  );
}

export function LoadingState({ text = 'Loading…' }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.aquaBright} />
      <Text style={styles.loadingText}>{text}</Text>
    </View>
  );
}

// Segmented control used for forecast period, auth mode, alert level.
export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <TouchableOpacity
            key={String(opt.value)}
            style={[styles.segment, active && styles.segmentActive]}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button">
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  pillText: { fontSize: 11.5, fontWeight: '700' },
  primary: {
    backgroundColor: colors.teal, borderRadius: radius.md,
    paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)',
  },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  ghost: {
    borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 16,
    alignItems: 'center', borderWidth: 1, borderColor: colors.inputBorder,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  ghostDanger: { borderColor: 'rgba(176,58,46,0.45)' },
  ghostText: { color: colors.tealDark, fontWeight: '700', fontSize: 14 },
  disabled: { opacity: 0.45 },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { marginBottom: 6 },
  inputRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.inputBorder,
    borderRadius: radius.md, paddingHorizontal: 12,
  },
  inputRowMulti: { alignItems: 'flex-start' },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: colors.ink },
  inputMulti: { minHeight: 84, textAlignVertical: 'top' },
  showBtn: { paddingHorizontal: 6, paddingVertical: 8 },
  showText: { color: colors.teal, fontWeight: '700', fontSize: 13 },
  error: {
    backgroundColor: 'rgba(255,241,240,0.94)', borderWidth: 1,
    borderColor: 'rgba(176,58,46,0.35)', borderRadius: radius.md,
    padding: 14, marginBottom: 14,
  },
  errorTitle: { fontWeight: '700', color: colors.poor, marginBottom: 3, fontSize: 14 },
  errorText: { color: colors.ink, fontSize: 13.5, lineHeight: 19 },
  retry: {
    alignSelf: 'flex-start', marginTop: 10, backgroundColor: colors.teal,
    borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7,
  },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  success: {
    backgroundColor: 'rgba(230,247,238,0.94)', borderWidth: 1,
    borderColor: 'rgba(23,122,76,0.35)', borderRadius: radius.md,
    padding: 12, marginBottom: 14,
  },
  successText: { color: colors.good, fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  empty: { paddingVertical: 18, alignItems: 'center', paddingHorizontal: 12 },
  emptyTitle: { color: colors.ink, fontWeight: '700', fontSize: 14.5, textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 4 },
  loading: { alignItems: 'center', paddingVertical: 34, gap: 10 },
  loadingText: { color: colors.onWaterSoft, fontSize: 13.5 },
  segmented: {
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1, borderColor: colors.glassBorder,
    borderRadius: radius.md, padding: 3,
  },
  segment: { flex: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.teal },
  segmentText: { color: colors.tealDark, fontSize: 13.5, fontWeight: '600' },
  segmentTextActive: { color: '#fff' },
});
