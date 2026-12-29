import { test, eq, ok, random } from './harness.js';
import { MAX_JUMP, MAX_ULTRA_WEEKS, RACES, ULTRA_PHASES, buildUltra, weeksTo } from '../js/ultra.js';
import { PHASES } from '../js/plan.js';
import { DEFAULT_INPUT, clean, emptyState } from '../js/store.js';
import { findSession, freezePast, hourOf, schedule, training } from '../js/schedule.js';
import { MAX_PER_HOUR, buildChecklist } from '../js/checklist.js';
import { planToIcs } from '../js/calendar.js';
import { gearFor } from '../js/gear.js';
import { add, diff, iso, parse } from '../js/dates.js';

const CREATED = '2026-12-29';
const inWeeks = (n, from = CREATED) => iso(add(parse(from), n * 7 + (5 - parse(from).getDay()))); // a Friday
const BASE = { ...DEFAULT_INPUT, unit: 'ultra', dist: 50, longest: 10, wkm: 20, rdays: 4, rest: 6, date: inWeeks(24) };
const make = (inp = {}, opt = {}) => buildUltra({ ...BASE, ...inp }, { created: CREATED, ...opt });
const all = p => p.weeks.flatMap(w => w.days.flatMap(d => d.s.map(s => ({ ...s, date: d.iso, dow: d.dow, left: d.left, ph: w.ph }))));
const runs = p => all(p).filter(s => s.k === 'run');
const pick = (r, list) => list[Math.floor(r() * list.length)];
const randomInput = r => ({
  dist: pick(r, [50, 80, 100, 160]), longest: Math.floor(r() * 45), wkm: Math.floor(r() * 16) * 5, rdays: pick(r, [3, 4, 5]), rest: pick(r, [5, 6]),
  run: pick(r, [null, 450, 570, 700]), date: iso(add(parse(CREATED), 1 + Math.floor(r() * 380))),
});
const KINDS = ['easy', 'ok', 'hard', 'pain'];

test('אולטרה: שום ריצה לא ארוכה ביותר מ-10% מהארוכה של 30 הימים שלפניה (400 תוכניות)', () => {
  const r = random(21);
  for (let i = 0; i < 400; i++) {
    const inp = randomInput(r);
    const fb = {};
    for (let w = 0; w < 40; w++) if (r() < 0.3) fb[iso(add(parse('2027-01-03'), w * 7))] = pick(r, KINDS);
    const list = [{ date: CREATED, km: Math.max(5, inp.longest) }, ...runs(make(inp, { fb }))];
    list.forEach((s, n) => {
      if (!n) return;
      const before = list.slice(0, n).filter(x => diff(parse(x.date), parse(s.date)) <= 36).map(x => x.km);
      ok(s.km <= Math.max(5, ...before) * MAX_JUMP + 1e-6, `${s.km} after ${Math.max(...before)} on ${s.date} ${JSON.stringify(inp)}`);
    });
  }
});

test('אולטרה: אימונים רק בימים מותרים, וימים אחרונים בלי מאמץ', () => {
  const r = random(8);
  for (let i = 0; i < 300; i++) {
    const inp = randomInput(r);
    const p = make(inp);
    ok(!p.err, p.err);
    ok(p.N <= MAX_ULTRA_WEEKS);
    for (const s of all(p)) {
      if (s.k === 'rest' || s.k === 'gib') continue;
      ok(s.dow !== inp.rest && s.left >= 3 && s.date >= CREATED, `${s.key} on ${s.date}`);
    }
    for (const w of p.weeks) {
      const keys = w.days.flatMap(d => d.s).filter(s => s.k !== 'rest').map(s => s.key);
      eq(new Set(keys).size, keys.length);
      ok(w.days.flatMap(d => d.s).filter(s => s.k === 'run').length <= inp.rdays);
      ok(w.days.every(d => d.out || d.s.length), 'an empty day');
      ok(Number.isFinite(w.load) && Number.isFinite(w.L));
    }
    eq(all(p).pop().k, 'gib');
  }
});

test('אולטרה: כל מרחק מגיע לריצה הארוכה שלו, ואז יורדים בעומס', () => {
  for (const [dist, race] of Object.entries(RACES)) {
    const p = make({ dist: +dist, longest: 21, wkm: 45, date: inWeeks(34) });
    const long = p.weeks.filter(w => w.w >= 0).map(w => w.L);
    eq(Math.max(...long), race.top, dist);
    eq(p.tight, null);
    const taper = p.weeks.filter(w => w.ph === 'taper');
    eq(taper.length, 3);
    const km = taper.map(w => w.days.flatMap(d => d.s).reduce((t, s) => t + (s.km || 0), 0));
    ok(km[0] > km[1] && km[1] > km[2], String(km));
    ok(long.every((x, i) => !i || !(x > 30 && long[i - 1] > 30) || p.weeks.filter(w => w.w >= 0)[i].deload || long[i - 1] * 0.75 > x || x * 0.75 > long[i - 1]), 'two very long runs in a row');
  }
});

test('אולטרה: תאריך קרוב מדי מקבל אזהרה, והתוכנית לא מאיצה בגללו', () => {
  const p = make({ dist: 100, longest: 8, date: inWeeks(10) });
  ok(p.tight && p.tight.reach < 20 && p.tight.weeks > 20);
  const r = random(4);
  for (let i = 0; i < 200; i++) {
    const inp = randomInput(r);
    const need = weeksTo(inp.longest, RACES[inp.dist]);
    if (need > MAX_ULTRA_WEEKS) continue;
    // What the date screen calls enough time must never come back as a warning.
    for (const extra of [0, 3, 6]) eq(make({ ...inp, date: iso(add(parse(CREATED), need * 7 + extra)) }).tight, null, `${need} weeks, ${JSON.stringify(inp)}`);
  }
});

test('אולטרה: פספסת ריצות ארוכות? חוזרים אחורה לפי מה שבאמת רצת', () => {
  const st = { ...emptyState(), inp: { ...BASE, asof: CREATED }, created: CREATED };
  const day = '2027-03-10';
  const mark = s => { (st.done[s.wk] ||= {})[s.key] = { date: s.date, at: 1, k: s.k, t: s.t, km: s.km || 0, m: 0, sec: 60 }; };
  const at = d => schedule(st, parse(d));
  const longOf = p => p.week.days.flatMap(training).find(s => s.id === 'long').km;
  for (let d = parse(CREATED); iso(d) < day; d = add(d, 1)) training(at(iso(d)).day).forEach(mark);
  const kept = longOf(at(day));
  const lastMonth = iso(add(parse(day), -35));
  for (const w of Object.values(st.done)) for (const [k, x] of Object.entries(w)) if (x.date > lastMonth && x.km > 6) delete w[k];
  const p = at(day);
  ok(longOf(p) < kept * 0.7, `${longOf(p)} of ${kept}`);
  ok(p.weeks.filter(w => w.iso > lastMonth && w.iso <= p.week.iso).some(w => w.warn.includes('אחורה')), 'nothing explains the step back');
});

test('אולטרה: כאב בשבוע שעבר מוריד 40% ומבטל עליות', () => {
  const p = make({}, { fb: { '2027-03-07': 'pain' } });
  const a = p.weeks.find(w => w.iso === '2027-03-14');
  const b = make().weeks.find(w => w.iso === '2027-03-14');
  ok(a.L <= b.L * 0.65 && a.warn);
  ok(a.days.flatMap(d => d.s).every(s => s.id !== 'hill'));
});

test('אולטרה אחרי גיבוש: מה שבוצע נשאר, והתוכנית מתחילה מהיום', () => {
  const st = { ...emptyState(), inp: { ...DEFAULT_INPUT, unit: 'shayetet', date: '2027-01-25', group: [1, 3] }, created: '2026-12-21' };
  const now = '2027-02-10';
  for (const w of schedule(st, parse('2027-01-25')).weeks) for (const s of w.days.flatMap(training)) (st.done[w.iso] ||= {})[s.key] = { date: s.date, at: 1, k: s.k, t: s.t, km: s.km || 0, m: 0, sec: 60 };
  const count = Object.values(st.done).flatMap(Object.values).length;
  freezePast(st, parse(now));
  st.inp = { ...st.inp, unit: 'ultra', dist: 50, longest: 9, wkm: 15, asof: now, date: inWeeks(26, now) };
  const p = schedule(clean(JSON.parse(JSON.stringify(st))), parse(now));
  eq(p.weeks.flatMap(w => w.days).flatMap(training).filter(s => s.done).length, count);
  ok(p.weeks.flatMap(w => w.days).flatMap(training).every(s => !s.missed), 'the weeks of rest are not missed training');
  eq(p.tight, null);
  eq(iso(p.start), '2027-02-14');
});

test('אולטרה: צ\'קליסט לריצה ארוכה כולל אוכל, ולא מבקש יותר מליטר בשעה', () => {
  const st = { ...emptyState(), inp: { ...BASE, asof: CREATED }, created: CREATED };
  const p = schedule(st, parse(CREATED));
  const long = runs(p).filter(s => s.id === 'long').sort((a, b) => b.km - a.km)[0];
  const day = p.weeks.flatMap(w => w.days).find(d => d.iso === long.date);
  eq(hourOf(st, day), '06:30');
  const c = buildChecklist({ sessions: [long], at: 390, kg: 70, hot: true });
  const fuel = c.items.find(i => i.id === 'fuel');
  ok(fuel && /גרם/.test(fuel.d));
  ok(c.items.every(i => i.why && i.fix && i.when && i.due >= 0));
  ok(c.water.perHour <= MAX_PER_HOUR && c.water.day <= 4500);
  ok(!buildChecklist({ sessions: [{ k: 'run', id: 'long', l: 2, min: 95 }], at: 1080 }).items.some(i => i.id === 'fuel'), 'selection plans keep their checklist');
  const { ics } = planToIcs(p, st, new Date(0));
  ok(ics.includes('יום המרוץ') && !ics.includes('גיבוש\r'));
  ok(gearFor(st.inp).every(i => i.id.startsWith('u-')));
});

test('אולטרה: גיבוי ושחזור, ונתונים פגומים', () => {
  const st = { ...emptyState(), inp: { ...BASE, asof: CREATED }, created: CREATED };
  st.done['2027-01-03'] = { 'run-long': { date: '2027-01-08', at: 1, k: 'run', t: 'x', km: 160, m: 0, sec: 80000 } };
  eq(clean(JSON.parse(JSON.stringify(st))), JSON.parse(JSON.stringify(st)));
  const s = clean({ ...st, inp: { ...st.inp, dist: 7, longest: 'x', wkm: -4, rdays: 9, lhour: '99', asof: 'z' } });
  eq([s.inp.dist, s.inp.longest, s.inp.wkm, s.inp.rdays, s.inp.lhour, s.inp.asof], [50, 8, 0, 4, '06:30', '']);
  ok(!schedule(s, parse('2027-01-05')).err);
  eq(clean({ draft: { unit: 'ultra' } }).draft.unit, 'ultra');
  eq(Object.keys(ULTRA_PHASES), Object.keys(PHASES));
  ok(findSession(schedule(st, parse('2027-01-09')), '2027-01-03', 'run-long').done);
});
