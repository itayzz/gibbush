// Local-time date helpers. Weeks start on Sunday, like the Israeli calendar.

export const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const DAY_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

const pad = n => String(n).padStart(2, '0');

export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parse(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
}

export function add(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// Whole days between two local midnights. Rounding absorbs the DST hour.
export const diff = (a, b) => Math.round((b - a) / 864e5);

export const sunday = d => add(d, -d.getDay());

export const fmtShort = d => `${d.getDate()}/${d.getMonth() + 1}`;
export const fmtLong = d => `יום ${DAY_NAMES[d.getDay()]}, ${d.getDate()} ב${MONTHS[d.getMonth()]}`;

// Clock helpers work in minutes since midnight.
export function toMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? +m[1] * 60 + +m[2] : null;
}
export function hm(min) {
  const x = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
}

// m:ss, used for paces, 2K times and timers.
export function mmss(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

// The app clock. On localhost only, ?now=2027-02-01T17:30 lets you see any day of the plan.
let offset = 0;
if (typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  const t = new Date(new URLSearchParams(location.search).get('now') || NaN).getTime();
  if (t) offset = t - Date.now();
}
export const now = () => new Date(Date.now() + offset);
export function today() {
  const d = now();
  d.setHours(0, 0, 0, 0);
  return d;
}
