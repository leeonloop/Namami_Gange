// Shared design tokens for the Namami Gange app.
//
// Visual identity: the river itself. A deep blue-green water gradient
// (rendered by components/WaterBackground with react-native-svg) sits
// behind frosted-glass cards — translucent white, a bright hairline
// border and a soft shadow — so data stays crisp and readable while the
// surface still feels like water. Status colours are muted and semantic;
// colour is never the only signal (every status also carries a label).
export const colors = {
  // Water palette
  deep: '#04384a',
  tealDark: '#075e6b',
  teal: '#087f8c',
  aqua: '#12a594',
  aquaBright: '#2dd4bf',
  blue: '#0b6fa4',
  blueDeep: '#0369a1',
  sky: '#7dd3e8',
  foam: '#e6f7f5',

  // Text on glass cards
  ink: '#06303d',
  muted: '#46626b',
  faint: '#6b858d',

  // Text on the gradient / dark glass
  onWater: '#ffffff',
  onWaterSoft: '#c9ecec',
  onWaterMuted: '#93c4c9',

  // Glass surfaces
  glass: 'rgba(255,255,255,0.88)',
  glassSoft: 'rgba(255,255,255,0.72)',
  glassBorder: 'rgba(255,255,255,0.65)',
  glassDark: 'rgba(4,47,61,0.55)',
  glassDarkBorder: 'rgba(255,255,255,0.28)',
  inputBg: 'rgba(255,255,255,0.94)',
  inputBorder: '#a9ccd1',
  border: '#cfe4e6',
  track: 'rgba(8,127,140,0.16)',

  // Semantic status
  good: '#177a4c',
  goodBg: 'rgba(23,122,76,0.12)',
  watch: '#9a6206',
  watchBg: 'rgba(214,144,20,0.16)',
  poor: '#b03a2e',
  poorBg: 'rgba(176,58,46,0.12)',
  info: '#0b6fa4',
  infoBg: 'rgba(11,111,164,0.12)',

  // Legacy aliases (kept so older imports keep working)
  tealSoft: 'rgba(8,127,140,0.12)',
  saffron: '#0369a1',
  bg: '#04384a',
  card: 'rgba(255,255,255,0.88)',
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };

export const shadow = {
  shadowColor: '#02222e',
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.22,
  shadowRadius: 16,
  elevation: 6,
};

// Frosted-glass card: translucent white over the water gradient.
export const card = {
  backgroundColor: colors.glass,
  borderWidth: 1,
  borderColor: colors.glassBorder,
  borderRadius: radius.lg,
  padding: 18,
  marginBottom: 14,
  ...shadow,
};

// Darker glass, for panels that sit directly on the gradient
// (header, tab bar, signed-out prompts).
export const cardDark = {
  backgroundColor: colors.glassDark,
  borderWidth: 1,
  borderColor: colors.glassDarkBorder,
  borderRadius: radius.lg,
  padding: 18,
  marginBottom: 14,
  ...shadow,
};

export const sectionTitle = {
  fontSize: 16,
  fontWeight: '700',
  color: colors.ink,
  letterSpacing: 0.1,
};

export const sectionSub = {
  fontSize: 12.5,
  lineHeight: 17,
  color: colors.muted,
  marginTop: 3,
  marginBottom: 12,
};

export const label = {
  fontSize: 11.5,
  fontWeight: '700',
  color: colors.muted,
  textTransform: 'uppercase',
  letterSpacing: 0.9,
  marginBottom: 8,
};

// WQI categories come from the backend: >=80 Good, >=60 Moderate,
// >=40 Poor, below that Very Poor.
export function categoryColor(category) {
  switch (category) {
    case 'Good': return colors.good;
    case 'Moderate': return '#b7791f';
    case 'Poor': return '#c65a1e';
    case 'Very Poor': return colors.poor;
    default: return colors.muted;
  }
}

export function categoryBg(category) {
  switch (category) {
    case 'Good': return colors.goodBg;
    case 'Moderate': return colors.watchBg;
    case 'Poor': return 'rgba(198,90,30,0.13)';
    case 'Very Poor': return colors.poorBg;
    default: return colors.track;
  }
}

// Parameter status is driven by the API sub-scores (0-100 per parameter),
// so the UI never invents its own thresholds.
export function scoreStatus(score) {
  if (score == null) return { label: 'No data', color: colors.muted, bg: colors.track };
  if (score >= 70) return { label: 'Within range', color: colors.good, bg: colors.goodBg };
  if (score >= 45) return { label: 'Watch', color: colors.watch, bg: colors.watchBg };
  return { label: 'Poor', color: colors.poor, bg: colors.poorBg };
}

// Alert / broadcast levels used across the API: info | warning | critical.
export function levelStyle(level) {
  switch (String(level || '').toLowerCase()) {
    case 'critical':
    case 'high':
    case 'severe':
      return { label: 'Critical', color: colors.poor, bg: colors.poorBg };
    case 'warning':
    case 'medium':
    case 'moderate':
      return { label: 'Warning', color: colors.watch, bg: colors.watchBg };
    default:
      return { label: 'Info', color: colors.info, bg: colors.infoBg };
  }
}
