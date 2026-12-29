import { test, eq, ok, random } from './harness.js';
import { emptyState, clean, prune, DEFAULT_INPUT } from '../js/store.js';
import { findSession, freezePast, hourOf, moveOptions, schedule, totals, training, weekTotals } from '../js/schedule.js';
import { isLegs } from '../js/plan.js';
import { UNITS } from '../js/units.js';
import { planToIcs } from '../js/calendar.js';
import { add, iso, parse } from '../js/dates.js';
import { tx } from '../js/html.js';

const INP = { ...DEFAULT_INPUT, unit: 'shayetet', date: '2027-03-15', group: [1, 3] };
const fresh = (inp = {}) => ({ ...emptyState(), inp: { ...INP, ...inp }, created: '2026-12-21' });
const at = (st, day) => schedule(st, parse(day));
const all = p => p.weeks.flatMap(w => w.days).flatMap(training);
const mark = (st, s, date = s.date) => { (st.done[s.wk] ||= {})[s.key] = { date, at: 1, k: s.k, t: s.t, km: s.km || 0, m: s.m || 0, sec: 60 }; };

test('סימון "בוצע" נספר, ומה שעבר בלי סימון מופיע כ"לא סומן"', () => {
  const st = fresh();
  const p = at(st, '2026-12-30');
  const past = all(p).filter(s => s.date < '2026-12-30');
  ok(past.length > 5 && past.every(s => s.missed));
  ok(all(p).filter(s => s.date >= '2026-12-30').every(s => !s.missed), 'today and later are never missed');
  past.slice(0, 4).forEach(s => mark(st, s));
  const q = at(st, '2026-12-30');
  eq(all(q).filter(s => s.done).length, 4);
  eq([totals(q).done, totals(q).due], [4, past.length]);
  eq(all(q).length, all(p).length, 'marking never adds or removes sessions');
});

test('אימון שהוקדם או נדחה מופיע ביום שבו עשו אותו', () => {
  const st = fresh();
  const s = all(at(st, '2026-12-30')).find(x => x.k === 'run' && x.date > '2026-12-30');
  mark(st, s, '2026-12-30');
  const f = findSession(at(st, '2026-12-30'), s.wk, s.key);
  eq(f.date, '2026-12-30');
  eq(weekTotals(at(st, '2026-12-30').weeks[1]).kmDone, s.km);
});

test('העברה: רק לימים שנשארו השבוע, לא לשלושת הימים האחרונים, ויש המלצה כשנשאר יום שאינו יום המנוחה', () => {
  const r = random(5);
  let checked = 0;
  const failed = [];
  for (let i = 0; i < 60; i++) {
    const st = fresh({ group: [0, 1, 2, 3, 4].filter(() => r() < 0.4), unit: ['shayetet', 'golani', 'u669'][i % 3] });
    const day = iso(add(parse('2026-12-22'), Math.floor(r() * 82)));
    const p = at(st, day);
    for (const s of all(p).filter(x => x.k !== 'group' && x.wk === p.week.iso)) {
      const o = moveOptions(p, st, s);
      ok(o.every(x => x.iso >= day && x.iso !== s.date && x.left >= 3), 'only days that are left');
      const best = o.find(x => x.best);
      if (!best) { failed.push([day, s.k, o.map(x => [x.dow, x.rest, x.g])]); continue; }
      ok(!best.rest, 'the rest day is never recommended');
      (st.moved[s.wk] ||= {})[s.key] = best.i;
      const q = at(st, day);
      eq(findSession(q, s.wk, s.key).date, best.iso);
      eq(all(q).length, all(p).length);
      delete st.moved[s.wk][s.key];
      checked++;
    }
  }
  ok(checked > 100, `only ${checked} moves checked`);
  ok(failed.every(f => f[2].every(d => d[1])), JSON.stringify(failed.filter(f => !f[2].every(d => d[1])).slice(0, 3)));
});

test('דיווח על כאב משהה רק ריצות, דיונות וסחיבות, ורק מאותו יום ועד סוף השבוע', () => {
  const st = fresh({ unit: 'golani' });
  const wk = '2027-01-24';
  st.pain[wk] = '2027-01-27';
  const p = at(st, '2027-01-27');
  const week = p.weeks.find(w => w.iso === wk);
  for (const s of week.days.flatMap(training)) eq(!!s.held, isLegs(s.k) && s.date >= '2027-01-27', `${s.k} ${s.date}`);
  ok(week.days.flatMap(training).some(s => s.held));
  ok(p.weeks.filter(w => w.iso !== wk).every(w => w.days.flatMap(training).every(s => !s.held)));
});

test('עריכת פרטים לא משנה את העבר: מה שבוצע נשאר, רק ההמשך מתעדכן', () => {
  const st = fresh();
  const now = '2027-01-20';
  all(at(st, now)).filter(s => s.date < now).forEach(s => mark(st, s));
  const before = at(st, now);
  freezePast(st, parse(now));
  st.inp = { ...st.inp, group: [0, 4], runs: 3, unit: 'golani' };
  const after = at(st, now);
  const past = p => p.weeks.filter(w => w.days[6].iso < now).map(w => w.days.map(d => training(d).map(s => [s.key, s.t, !!s.done])));
  eq(past(after), past(before));
  eq(totals(after).done, totals(before).done, 'nothing that was done is lost');
  ok(all(after).some(s => s.k === 'carry'), 'the future follows the new details');
});

test('שעת האימון: שינוי ליום אחד גובר, אחריו שעת הקבוצה, ואחריה השעה הרגילה', () => {
  const st = fresh({ hour: '16:30', ghour: '19:00' });
  const w = at(st, '2026-12-29').weeks[1];
  eq([hourOf(st, w.days[1]), hourOf(st, w.days[2])], ['19:00', '16:30']);
  st.hours[w.days[1].iso] = '20:15';
  eq(hourOf(st, w.days[1]), '20:15');
});

test('גיבוי ושחזור מחזירים בדיוק אותם נתונים', () => {
  const st = fresh();
  all(at(st, '2027-01-20')).filter(s => s.date < '2027-01-20').forEach((s, i) => (i % 5 ? mark(st, s) : ((st.skipped[s.wk] ||= {})[s.key] = true)));
  st.fb['2026-12-27'] = 'easy';
  st.tests = [{ date: '2027-01-19', run: 540, pull: 11, push: 40 }];
  st.water['2027-01-19'] = [{ m: 600, ml: 500, by: 'water' }, { m: 700, ml: 200 }];
  st.checks['2027-01-19'] = { sleep: true };
  st.hours['2027-01-19'] = '18:30';
  freezePast(st, parse('2027-01-20'));
  eq(clean(JSON.parse(JSON.stringify(st))), JSON.parse(JSON.stringify(st)));
});

test('עדכון האפליקציה לא מאפס תוכנית שנבנתה לסוג גיבוש שהוסר', () => {
  eq(Object.keys(UNITS), ['shayetet', 'matkal', 'tzanhanim', 'yahatiot', 'sayarot']);
  const now = '2027-01-20';
  // What each old type trained: the kinds in its plan must stay as they were.
  const old = { shayetet: ['swim', 'swim'], matkal: ['carry', 'crawl'], sayarot: ['carry', 'crawl'], yahatiot: ['carry', 'crawl'], shaldag: ['carry', 'crawl'], tzanhanim: ['carry', 'crawl'], golani: ['carry', 'crawl'], u669: ['swim', 'carry'] };
  for (const [unit, kinds] of Object.entries(old)) {
    const st = fresh({ unit });
    all(at(st, now)).filter(s => s.date < now).forEach(s => mark(st, s));
    const s = clean(JSON.parse(JSON.stringify(st)));
    ok(s.inp, `${unit} was reset`);
    eq([at(s, now).unit.every, at(s, now).unit.extra], kinds, unit);
    eq([s.done, s.created, { ...s.inp, unit }], [st.done, st.created, st.inp], unit);
    eq(all(at(s, now)).map(x => [x.date, x.key, x.t, !!x.done]), all(at(st, now)).map(x => [x.date, x.key, x.t, !!x.done]), unit);
  }
  eq(clean({ inp: { ...INP, unit: 'toString' }, created: '2026-12-21' }).inp, null);
});

test('גיבוי שבור או זדוני לא מפיל את האפליקציה', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const list = [null, 5, 'x', [], {}, { inp: 7 }, { inp: { unit: 'nope' } }, { inp: { ...INP }, created: 'x' },
    { ...fresh(), done: { '2026-12-27': { 'run-long': { date: '2026-12-28', t: evil, k: evil, km: 'NaN' } }, [evil]: {} }, water: { '2026-12-27': [null, 3, { m: 1e9, ml: -5 }] }, tests: [{}, { date: '2027-01-01', run: 'x' }], frozen: { '2026-12-27': { days: [1] } }, active: { wk: evil } }];
  for (const x of list) {
    const s = clean(x);
    if (s.inp) at(s, '2027-01-05');
  }
  ok(!tx(evil).includes('<img'), 'text from a backup is escaped');
  const s = clean(list[list.length - 1]);
  eq([Object.keys(s.done), Object.keys(s.frozen), s.active], [['2026-12-27'], [], null]);
});

test('יומני מים וצ\'קליסט ישנים מחודשיים נמחקים, אימונים לא', () => {
  const st = fresh();
  const old = iso(add(new Date(), -90));
  const recent = iso(add(new Date(), -3));
  st.water = { [old]: [{ m: 1, ml: 1 }], [recent]: [{ m: 1, ml: 1 }] };
  st.done['2020-01-05'] = { 'run-long': { date: '2020-01-06', at: 0, k: 'run', t: 'x', km: 4, m: 0, sec: 0 } };
  const s = prune(clean(st)); // not load(), which would read what this browser has saved
  eq(Object.keys(s.water), [recent]);
  eq(Object.keys(s.done), ['2020-01-05']);
});

test('קובץ היומן תקין: אירוע לכל יום אימון, תזכורות, ושורות עד 75 בתים', () => {
  const st = fresh();
  const p = at(st, '2027-01-20');
  const { ics, events } = planToIcs(p, st, new Date(0));
  const days = p.weeks.flatMap(w => w.days).filter(d => d.iso >= '2027-01-20' && !d.out && training(d).length);
  eq(events, days.length + 1, 'training days and the selection day');
  eq([ics.split('BEGIN:VEVENT').length, ics.split('END:VEVENT').length], [events + 1, events + 1]);
  eq(ics.split('BEGIN:VALARM').length - 1, days.length * 2);
  ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  ok(ics.includes('DTSTART:20270120T180000'), 'group hour, local time');
  ok(ics.includes('DTSTART;VALUE=DATE:20270315'), 'the selection day');
  const enc = new TextEncoder();
  ok(ics.split('\r\n').every(l => enc.encode(l).length <= 75), 'a line is too long');
});

test('סימנים כמו 5×3 ו-40%− נשארים בסדר הנכון בתוך עברית', () => {
  eq(tx('מתח 3×5'), 'מתח <bdi dir="ltr">3×5</bdi>');
  eq(tx('ירידה של −40%'), 'ירידה של <bdi dir="ltr">−40%</bdi>');
  eq(tx('5:50 עד 6:25'), '5:50 עד 6:25');
});
