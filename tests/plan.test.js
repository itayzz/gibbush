import { test, eq, ok, random } from './harness.js';
import { prototypePlan } from './prototype.js';
import { buildPlan, easyPace, inBathingSeason, isLegs } from '../js/plan.js';
import { add, diff, iso, parse } from '../js/dates.js';
import { UNITS } from '../js/units.js';

const BASE = { unit: 'shayetet', date: '2027-02-25', group: [0, 2, 4], gdunes: 'no', rest: 6, run: 570, runs: 1, pull: 8, push: 35, swim: 'basic', kg: 70 };
const CREATED = '2026-12-21';
const make = (inp = {}, opt = {}) => buildPlan({ ...BASE, ...inp }, { created: CREATED, ...opt });
const planned = p => p.weeks.filter(w => w.w >= 0);
const personal = w => w.days.flatMap(d => d.s.filter(s => !['group', 'rest', 'gib'].includes(s.k)).map(s => ({ ...s, day: d.dow })));

const pick = (r, list) => list[Math.floor(r() * list.length)];
function randomInput(r) {
  const run = 420 + Math.floor(r() * 300);
  return {
    unit: 'shayetet',
    date: iso(add(parse(CREATED), 17 + Math.floor(r() * 220))),
    group: [0, 1, 2, 3, 4, 5].filter(() => r() < 0.4),
    gdunes: pick(r, ['yes', 'no']), rest: pick(r, [5, 6]), run, runs: pick(r, [0, 1, 2, 3]),
    pull: 3 + Math.floor(r() * 20), push: 5 + Math.floor(r() * 60), swim: pick(r, ['none', 'basic', 'strong']), kg: 70,
  };
}

test('שייטת: אותם אימונים, באותם ימים, כמו באב-טיפוס (500 קלטים אקראיים)', () => {
  const r = random(7);
  let compared = 0;
  for (let i = 0; i < 500; i++) {
    const inp = randomInput(r);
    const day = parse(inp.date).getDay();
    if (day <= 2) continue; // the taper was fixed for these on purpose, see the next tests
    const old = prototypePlan({ ...inp, run: `${Math.floor(inp.run / 60)}:${String(inp.run % 60).padStart(2, '0')}`, runs: String(inp.runs) }, {}, parse(CREATED));
    if (old.err || old.rest < 2) continue;
    const neu = buildPlan(inp, { created: CREATED });
    eq(neu.N, old.N, 'weeks');
    planned(neu).forEach((w, n) => {
      const o = old.weeks[n];
      eq([w.ph, w.deload, w.L], [o.ph, o.deload, o.L], `week ${n} of ${JSON.stringify(inp)}`);
      const oldList = o.days.flatMap((d, i2) => d.s.map(s => [i2, s.k, s.km || s.climbs || (s.k === 'swim' && inp.swim !== 'none' ? s.m : 0)])).sort();
      const newList = personal(w).map(s => [s.day, s.k, s.km || s.climbs || s.m || 0]).sort();
      eq(newList, oldList, `week ${n} of ${JSON.stringify(inp)}`);
    });
    compared++;
  }
  ok(compared > 250, `only ${compared} plans compared`);
});

test('שייטת: אותה תגובה לדיווח השבועי כמו באב-טיפוס', () => {
  const inp = { ...BASE, runs: 1 };
  const kinds = ['easy', 'hard', 'pain', 'ok'];
  const r = random(11);
  for (let i = 0; i < 60; i++) {
    const oldFb = {};
    const fb = {};
    const sun = parse('2026-12-27');
    for (let w = 0; w < 9; w++) if (r() < 0.5) { const v = pick(r, kinds); oldFb[w] = v; fb[iso(add(sun, w * 7))] = v; }
    const old = prototypePlan({ ...inp, run: '9:30', runs: '1' }, oldFb, parse(CREATED));
    eq(planned(buildPlan(inp, { created: CREATED, fb })).map(w => w.L), old.weeks.map(w => w.L));
  }
});

test('התוכנית מעוגנת: פתיחה ביום אחר לא מזיזה אותה', () => {
  const p = make();
  eq(iso(p.start), '2026-12-27');
  eq(p.weeks[0].iso, '2026-12-20');
  eq(p.weeks[0].ph, 'pre');
  eq(p.N, 9);
});

test('ימי הפתיחה: אין אימונים לפני יום היצירה', () => {
  const pre = make().weeks[0];
  eq(pre.days.map(d => d.out), [true, false, false, false, false, false, false]);
  ok(personal(pre).length >= 1, 'no opening sessions');
  ok(personal(pre).length <= 5);
});

test('שלושת הימים האחרונים: בלי אימונים, ויום לפני מנוחה מלאה', () => {
  const r = random(3);
  for (let i = 0; i < 300; i++) {
    const inp = { ...randomInput(r), unit: pick(r, Object.keys(UNITS)), date: iso(add(parse(CREATED), 1 + Math.floor(r() * 260))) };
    const p = buildPlan(inp, { created: CREATED });
    const days = p.weeks.flatMap(w => w.days).filter(d => !d.out);
    const last = days.filter(d => d.left < 3);
    ok(last.every(d => d.s.every(s => s.k === 'rest' || s.k === 'gib')), `training in the last days for ${inp.date}`);
    eq(days[days.length - 1].s[0].k, 'gib');
    const before = days.find(d => d.left === 1);
    if (before) eq(before.s[0].t, 'מנוחה מלאה');
  }
});

test('יום המנוחה נשאר נקי מאימונים אישיים, בכל סוגי הגיבוש', () => {
  const r = random(5);
  for (let i = 0; i < 300; i++) {
    const inp = { ...randomInput(r), unit: pick(r, Object.keys(UNITS)) };
    for (const w of buildPlan(inp, { created: CREATED }).weeks) ok(personal(w).every(s => s.day !== inp.rest), 'session on the rest day');
  }
});

test('גיבוש בראשון עד שלישי: עדיין שבועיים מלאים של הורדת עומסים', () => {
  const p = make({ date: '2027-02-21' });
  const taper = p.weeks.filter(w => w.ph === 'taper');
  eq(taper.length, 3);
  const active = taper.filter(w => personal(w).length);
  eq(active.length, 2);
  ok(active[1].L < active[0].L, 'the last training week is not lighter');
});

test('גיבוש קרוב מאוד: שומרים על רעננות ולא מעמיסים', () => {
  for (const date of ['2026-12-22', '2026-12-24', '2026-12-27', '2026-12-31', '2027-01-05']) {
    const p = make({ date });
    ok(!p.err, `error for ${date}`);
    ok(p.weeks.every(w => w.ph === 'taper' || w.ph === 'pre'), `loading phase for ${date}`);
  }
  eq(make({ date: '2026-12-21' }).err, 'past');
  eq(make({ date: '2026-11-01' }).err, 'past');
  eq(make({ date: '' }).err, 'date');
});

test('גיבוש רחוק: התוכנית מוגבלת ל-30 שבועות ולפניה שבועות פתיחה', () => {
  const p = make({ date: '2027-11-18' });
  eq(p.N, 30);
  ok(p.preWeeks > 10);
  ok(p.weeks.slice(0, p.preWeeks).every(w => w.ph === 'pre'));
});

test('שחייה בים רק בעונת הרחצה', () => {
  ok(!inBathingSeason(parse('2027-01-20')));
  ok(!inBathingSeason(parse('2027-03-31')));
  ok(inBathingSeason(parse('2027-07-01')));
  ok(!inBathingSeason(parse('2027-10-11')));
  ok(make().weeks.every(w => personal(w).every(s => !s.sea)), 'a sea swim in winter');
  const summer = buildPlan({ ...BASE, date: '2027-08-26' }, { created: '2027-05-10' });
  ok(summer.weeks.some(w => personal(w).some(s => s.sea)), 'no sea swim in summer');
});

test('סחיבות: לכל היותר פעם בשבוע, לא בשבוע קל ולא אחרי כאב', () => {
  for (const unit of ['matkal', 'shaldag', 'tzanhanim', 'yahatiot', 'golani', 'sayarot', 'u669']) {
    const p = make({ unit });
    for (const w of p.weeks) {
      const carry = personal(w).filter(s => s.k === 'carry');
      ok(carry.length <= 1, 'more than one carry');
      if (w.deload) eq(carry.length, 0, 'carry in an easy week');
      ok(carry.every(s => s.kg <= 0.2 * 70 + 1), 'too heavy');
    }
    ok(p.weeks.some(w => personal(w).some(s => s.k === 'carry')), `no carry for ${unit}`);
  }
  const p = make({ unit: 'matkal' }, { fb: { '2027-01-10': 'pain' } });
  const after = p.weeks.find(w => w.iso === '2027-01-17');
  ok(personal(after).every(s => s.k !== 'carry' && s.k !== 'dune'), 'leg loading after pain');
  ok(after.warn);
});

test('מבדק חדש מעדכן את החזרות מהשבוע הבא', () => {
  const before = make();
  const after = make({}, { tests: [{ date: '2027-01-13', pull: 14, push: 50, run: 540 }] });
  const pulls = p => planned(p).map(w => personal(w).find(s => s.key === 'str-A')?.ex[0].reps);
  const a = pulls(before);
  const b = pulls(after);
  eq(b.slice(0, 3), a.slice(0, 3));
  eq(b[3], Math.round(14 * 0.6));
  eq(planned(after).map(w => w.L), planned(before).map(w => w.L), 'a test must not change the running volume');
});

test('מעט מתח: מתחילים מירידות איטיות', () => {
  const a = personal(planned(make({ pull: 1 }))[0]).find(s => s.key === 'str-A');
  eq(a.ex[0].n, 'ירידות איטיות מהמתח');
});

test('קצב ריצה קלה מחושב מזמן 2 ק"מ', () => {
  eq(easyPace(570), [360, 400]);
  eq(easyPace(null), null);
});

test('כל אימון מקבל מזהה ייחודי בשבוע וזמן משוער', () => {
  for (const unit of Object.keys(UNITS)) {
    for (const w of make({ unit }).weeks) {
      const keys = w.days.flatMap(d => d.s.filter(s => s.k !== 'rest').map(s => s.key));
      eq(new Set(keys).size, keys.length, `duplicate key in ${w.iso}`);
      ok(personal(w).every(s => s.min >= 10 && s.min <= 120), JSON.stringify(personal(w).map(s => [s.key, s.min])));
    }
  }
});

test('דיונות וסחיבות לא נופלות ביום כושר קרבי כשיש יום פנוי', () => {
  const p = make({ unit: 'matkal' });
  for (const w of planned(p).slice(0, -2)) {
    for (const s of personal(w)) if (s.k === 'run' || s.k === 'dune') ok(!w.days[s.day].g || personal(w).filter(x => isLegs(x.k)).length > 3, `${s.key} on a group day in ${w.iso}`);
  }
});

test('מעבר שעון קיץ לא מזיז ימים', () => {
  const p = buildPlan({ ...BASE, date: '2027-04-29' }, { created: '2027-02-10' });
  const isos = p.weeks.flatMap(w => w.days.map(d => d.iso));
  for (let i = 1; i < isos.length; i++) eq(diff(parse(isos[i - 1]), parse(isos[i])), 1);
});

test('סחיבה ודיונה לא באותו שבוע, ושתיהן מופיעות לאורך התוכנית', () => {
  for (const unit of ['matkal', 'shaldag', 'tzanhanim', 'yahatiot', 'golani', 'sayarot', 'u669']) {
    const p = make({ unit, date: '2027-04-15' });
    let dunes = 0;
    let carries = 0;
    for (const w of p.weeks) {
      const legs = personal(w).filter(s => isLegs(s.k));
      ok(legs.length <= 3, `${legs.length} leg sessions in ${w.iso}`);
      dunes += legs.filter(s => s.k === 'dune').length;
      carries += legs.filter(s => s.k === 'carry' && w.ph !== 'base' && w.ph !== 'pre').length;
    }
    ok(dunes >= 2 && carries >= 2, `${unit}: ${dunes} dunes, ${carries} carries`);
  }
});
