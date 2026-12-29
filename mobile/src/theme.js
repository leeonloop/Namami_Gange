// Shared design tokens for the Namami Gange app.
// Deep teal + white, saffron used only as a thin accent (header rule,
// forecast line). Status colours are muted so the dashboard reads like a
// monitoring tool, not a marketing page.
export const colors = {
  teal: '#0e5a52',
  tealDark: '#0b3d3a',
  tealSoft: '#e7f0ed',
  saffron: '#c96a1b',
  bg: '#f4f6f5',
  card: '#ffffff',
  ink: '#17211f',
  muted: '#64716c',
  border: '#dce3e0',
  good: '#2e7d4f',
  goodBg: '#e6f2ea',
  watch: '#a86a12',
  watchBg: '#faf0dd',
  poor: '#b03a2e',
  poorBg: '#f9e8e6',
};

// WQI categories come from the backend (app/wqi.py): >=80 Good,
// >=60 Moderate, >=40 Poor, below that Very Poor.
export function categoryColor(category) {
  switch (category) {
    case 'Good': return colors.good;
    case 'Moderate': return colors.watch;
    case 'Poor': return '#c65a1e';
    default: return colors.poor;
  }
}

// Parameter status is driven by the API sub-scores (0-100 per parameter),
// so the UI never invents its own thresholds.
export function scoreStatus(score) {
  if (score == null) return { label: 'No data', color: colors.muted, bg: colors.bg };
  if (score >= 70) return { label: 'Within range', color: colors.good, bg: colors.goodBg };
  if (score >= 45) return { label: 'Watch', color: colors.watch, bg: colors.watchBg };
  return { label: 'Poor', color: colors.poor, bg: colors.poorBg };
}

export const card = {
  backgroundColor: colors.card,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 12,
  padding: 16,
  marginBottom: 12,
};

export const sectionTitle = {
  fontSize: 15,
  fontWeight: '700',
  color: colors.ink,
  marginBottom: 4,
};

export const sectionSub = {
  fontSize: 12,
  color: colors.muted,
  marginBottom: 12,
};
