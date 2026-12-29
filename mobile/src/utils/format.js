// Small display formatters shared by every screen. All of them tolerate
// missing or oddly-shaped API values instead of crashing a render.

export function formatValue(value) {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return Math.abs(n) >= 10000 ? Math.round(n).toLocaleString('en-IN') : String(n);
}

export function formatCount(value) {
  if (value == null) return '—';
  const n = Number(value);
  return Number.isNaN(n) ? String(value) : n.toLocaleString('en-IN');
}

function parseDate(iso) {
  if (!iso) return null;
  const raw = String(iso);
  // Date-only strings ("2026-12-30") are parsed as local midnight so the
  // day never shifts with timezone; datetimes parse as given.
  const d = new Date(raw.includes('T') || raw.includes(' ') ? raw.replace(' ', 'T') : `${raw}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function prettyDate(iso) {
  const d = parseDate(iso);
  if (!d) return iso ? String(iso) : '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function prettyDateTime(iso) {
  const d = parseDate(iso);
  if (!d) return iso ? String(iso) : '';
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const hasTime = String(iso).includes('T') || String(iso).includes(' ');
  if (!hasTime) return date;
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${date} · ${time}`;
}

export function titleCase(text) {
  return String(text || '')
    .split('_').join(' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function initials(name, email) {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

// date_range in admin stats may arrive as a string, an array, or an
// object with start/end style keys — render whichever shape shows up.
export function formatDateRange(range) {
  if (!range) return '—';
  if (typeof range === 'string') return range;
  if (Array.isArray(range)) return range.map(prettyDate).join(' to ');
  const start = range.start || range.from || range.min || range.start_date;
  const end = range.end || range.to || range.max || range.end_date;
  if (start && end) return `${prettyDate(start)} to ${prettyDate(end)}`;
  return '—';
}
