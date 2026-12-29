// Everything the user enters lives here, in this browser only (localStorage). No server.
import { iso, parse, today } from './dates.js';
import { isOffered, unitId } from './units.js';

const KEY = 'gibbush-v2';

export const DEFAULT_INPUT = {
  unit: null, date: '', group: [], gdunes: 'no', rest: 6, ghour: '18:00', hour: '17:00',
  run: 570, runs: 1, pull: 8, push: 30, swim: 'basic', kg: 70,
  // Only for an ultramarathon. asof: the day the running details were entered.
  dist: 50, longest: 8, wkm: 20, rdays: 4, lhour: '06:30', asof: '',
};

export const emptyState = () => ({
  v: 2,
  inp: null, // set when onboarding is finished
  draft: null, // onboarding answers so far
  step: 0,
  created: null, // the day the plan was made; anchors the plan in time
  frozen: {}, // past weeks as they were, kept when details are edited
  fb: {}, // weekly feedback, by the ISO date of the week's Sunday
  done: {}, // done[week][sessionKey] = { date, at, k, t, km, m, sec }
  skipped: {}, // skipped[week][sessionKey] = true
  moved: {}, // moved[week][sessionKey] = weekday
  pain: {}, // pain[week] = ISO date it was reported
  checks: {}, // checks[date][itemId] = true
  hours: {}, // hours[date] = 'HH:MM'
  hot: {}, // hot[date] = true
  water: {}, // water[date] = [{ m, ml }]
  tests: [], // [{ date, run, pull, push }], oldest first
  gear: {}, // packing list for the selection day
  active: null, // the workout in progress
  theme: 'auto',
  seenInstall: false,
});

/* ---------- cleaning, so a broken or hostile backup cannot break the app ---------- */

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x, lo, hi, fallback) => (Number.isFinite(+x) && x !== null && x !== '' ? Math.min(hi, Math.max(lo, +x)) : fallback);
const isDate = s => typeof s === 'string' && !!parse(s);
const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const oneOf = (x, list, fallback) => (list.includes(x) ? x : fallback);
const dict = (x, okKey, clean) => {
  const out = {};
  if (isObj(x)) for (const [k, v] of Object.entries(x)) {
    const c = okKey(k) ? clean(v) : undefined;
    if (c !== undefined) out[k] = c;
  }
  return out;
};
const isKey = k => /^[a-z0-9]+(-[a-z0-9]+)?$/i.test(k);
const yes = v => (v ? true : undefined);

export function cleanInput(raw) {
  if (!isObj(raw)) return null;
  const d = DEFAULT_INPUT;
  return {
    unit: unitId(raw.unit),
    date: isDate(raw.date) ? raw.date : '',
    group: Array.isArray(raw.group) ? [...new Set(raw.group.map(Number).filter(n => n >= 0 && n <= 6 && Number.isInteger(n)))].sort() : [],
    gdunes: oneOf(raw.gdunes, ['yes', 'no'], d.gdunes),
    rest: oneOf(+raw.rest, [5, 6], 6),
    ghour: isTime(raw.ghour) ? raw.ghour : d.ghour,
    hour: isTime(raw.hour) ? raw.hour : d.hour,
    run: raw.run === null ? null : num(raw.run, 330, 960, d.run),
    runs: num(raw.runs, 0, 3, d.runs),
    pull: num(raw.pull, 0, 50, d.pull),
    push: num(raw.push, 0, 150, d.push),
    swim: oneOf(raw.swim, ['none', 'basic', 'strong'], d.swim),
    kg: num(raw.kg, 40, 140, d.kg),
    dist: oneOf(+raw.dist, [50, 80, 100, 160], d.dist),
    longest: num(raw.longest, 0, 60, d.longest),
    wkm: num(raw.wkm, 0, 150, d.wkm),
    rdays: oneOf(+raw.rdays, [3, 4, 5], d.rdays),
    lhour: isTime(raw.lhour) ? raw.lhour : d.lhour,
    asof: isDate(raw.asof) ? raw.asof : '',
  };
}

const cleanDone = v => {
  if (!isObj(v) || !isDate(v.date)) return undefined;
  return { date: v.date, at: num(v.at, 0, 8e15, 0), k: String(v.k || '').slice(0, 10), t: String(v.t || '').slice(0, 80), km: num(v.km, 0, 200, 0), m: num(v.m, 0, 20000, 0), sec: num(v.sec, 0, 86400, 0) };
};

export function clean(raw) {
  const s = emptyState();
  if (!isObj(raw)) return s;
  s.inp = cleanInput(raw.inp);
  s.created = isDate(raw.created) ? raw.created : null;
  if (s.inp && (!s.inp.unit || !s.inp.date || !s.created)) s.inp = null;
  s.draft = cleanInput(raw.draft);
  if (s.draft && !isOffered(s.draft.unit)) s.draft.unit = null; // no plan yet, so choose from today's list
  s.step = num(raw.step, 0, 6, 0);
  s.fb = dict(raw.fb, isDate, v => (['easy', 'ok', 'hard', 'pain'].includes(v) ? v : undefined));
  s.done = dict(raw.done, isDate, v => dict(v, isKey, cleanDone));
  s.skipped = dict(raw.skipped, isDate, v => dict(v, isKey, yes));
  s.moved = dict(raw.moved, isDate, v => dict(v, isKey, x => num(x, 0, 6, undefined)));
  s.pain = dict(raw.pain, isDate, v => (isDate(v) ? v : undefined));
  s.checks = dict(raw.checks, isDate, v => dict(v, isKey, yes));
  s.hours = dict(raw.hours, isDate, v => (isTime(v) ? v : undefined));
  s.hot = dict(raw.hot, isDate, v => (typeof v === 'boolean' ? v : undefined));
  s.water = dict(raw.water, isDate, v => (Array.isArray(v) ? v.slice(0, 80).filter(isObj).map(x => ({ m: num(x.m, 0, 1439, 0), ml: num(x.ml, 0, 2000, 0), ...(isKey(String(x.by || '')) ? { by: String(x.by) } : {}) })) : undefined));
  s.tests = Array.isArray(raw.tests)
    ? raw.tests.filter(t => isObj(t) && isDate(t.date)).map(t => ({ date: t.date, run: num(t.run, 330, 960, null), pull: num(t.pull, 0, 50, null), push: num(t.push, 0, 150, null) })).sort((a, b) => (a.date < b.date ? -1 : 1))
    : [];
  s.gear = dict(raw.gear, isKey, yes);
  s.frozen = dict(raw.frozen, isDate, cleanWeek);
  s.active = cleanActive(raw.active);
  s.theme = oneOf(raw.theme, ['auto', 'light', 'dark'], 'auto');
  s.seenInstall = !!raw.seenInstall;
  return s;
}

function cleanActive(a) {
  if (!isObj(a) || !isDate(a.wk) || !isKey(String(a.key))) return null;
  return { wk: a.wk, key: String(a.key), start: num(a.start, 0, 8e15, 0), step: num(a.step, 0, 500, 0), restUntil: num(a.restUntil, 0, 8e15, 0), holdUntil: num(a.holdUntil, 0, 8e15, 0), pausedAt: num(a.pausedAt, 0, 8e15, 0), pausedMs: num(a.pausedMs, 0, 8e15, 0) };
}

// A frozen week is plain data that the views render as text, so only its shape matters.
function cleanWeek(w) {
  if (!isObj(w) || !Array.isArray(w.days) || w.days.length !== 7) return undefined;
  if (!w.days.every(d => isObj(d) && isDate(d.iso) && Array.isArray(d.s) && d.s.every(x => isObj(x) && typeof x.t === 'string' && typeof x.k === 'string'))) return undefined;
  return w;
}

/* ---------- loading and saving ---------- */

export let state = emptyState();
const listeners = new Set();
export const onChange = fn => listeners.add(fn);

export function load(fallback) {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode or blocked storage */ }
  state = prune(clean(raw || fallback));
  return state;
}

// False when the browser refuses to keep data, for example in some private windows.
export let canSave = true;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { canSave = false; }
}

// Change the state, save it and redraw.
export function update(fn) {
  fn(state);
  save();
  listeners.forEach(f => f(state));
}

export function replaceState(raw) {
  state = clean(raw);
  save();
  listeners.forEach(f => f(state));
}

// Daily logs older than two months are not shown anywhere.
export function prune(s) {
  const limit = today();
  limit.setDate(limit.getDate() - 60);
  const min = iso(limit);
  for (const k of ['checks', 'hours', 'hot', 'water']) for (const d of Object.keys(s[k])) if (d < min) delete s[k][d];
  return s;
}
