import { test, eq, ok } from './harness.js';
import { buildChecklist, waterPlan, waterDone, lastHour, progress, MAX_PER_HOUR } from '../js/checklist.js';
import { toMin, hm } from '../js/dates.js';

const run = { k: 'run', id: 'long', l: 2, min: 40 };
const group = { k: 'group', l: 3, min: 90 };
const sea = { k: 'swim', id: '2', l: 1, min: 25, sea: true };
const at = toMin('18:00');
const list = (o = {}) => buildChecklist({ sessions: [run], at, kg: 70, ...o });
const get = (c, id) => c.items.find(i => i.id === id);

test('מים לפני אימון: בערך חצי ליטר לפי משקל, לא 2.5 ליטר', () => {
  eq(waterPlan(70, 60, false).before, 500);
  eq(waterPlan(55, 60, false).before, 400);
  eq(waterPlan(90, 60, false).before, 650);
  for (let kg = 40; kg <= 140; kg += 5) ok(waterPlan(kg, 90, true).before <= 700);
});

test('מים ביום שלם: סביב 2 ליטר במנוחה, יותר ביום אימון', () => {
  eq(waterPlan(70, 0, false).day, 2000);
  eq(waterPlan(70, 90, false).day, 3000);
  ok(waterPlan(140, 240, true).day <= 4500);
});

test('אף סעיף לא מבקש יותר מליטר בשעה', () => {
  for (const kg of [45, 70, 100, 140]) for (const t of ['06:00', '09:00', '12:00', '18:00', '21:30']) {
    const c = buildChecklist({ sessions: [group, run], at: toMin(t), kg, hot: true });
    ok(c.items.filter(i => i.ml).every(i => i.ml <= MAX_PER_HOUR));
    ok(c.water.perHour <= MAX_PER_HOUR);
  }
});

test('ארוחה מלאה 3 שעות לפני אימון ב-18:00', () => {
  eq(get(list(), 'meal').when, 'עד 15:00');
  eq(get(list(), 'water').when, 'בין 14:00 ל-16:00');
  eq(get(list(), 'last').when, 'ב-17:40');
});

test('אימון בוקר: לא מבקשים לאכול ב-3 בלילה', () => {
  const c = list({ at: toMin('06:00') });
  ok(c.early);
  eq(get(c, 'meal').t, 'אכלת משהו קטן');
  ok(c.items.every(i => i.due >= 0), 'an item is due before midnight');
  ok(!get(c, 'last'));
  ok(get(c, 'water').ml <= 400);
});

test('שחייה בים: מציל וחבר הם תנאי חובה', () => {
  eq(get(list({ sessions: [sea] }), 'sea').level, 'must');
  ok(!get(list(), 'sea'));
});

test('כאב או מחלה תמיד חוסמים התחלה', () => {
  for (const s of [run, group, sea]) eq(get(list({ sessions: [s] }), 'body').level, 'must');
  const c = list();
  const p = progress(c.items, { sleep: true, meal: true });
  eq(p.done, 2);
  eq(p.next.id, 'water');
  eq(p.blocked.map(i => i.id), ['body']);
  ok(!p.ready);
  ok(progress(c.items, Object.fromEntries(c.items.map(i => [i.id, true]))).ready);
});

test('סדר הסעיפים לפי השעה', () => {
  for (const t of ['06:00', '09:00', '13:00', '18:00', '21:00']) for (const s of [run, group, sea]) {
    const due = buildChecklist({ sessions: [s], at: toMin(t), kg: 70, hot: true }).items.filter(i => i.id !== 'sleep').map(i => i.due);
    ok(due.every((x, i) => !i || x >= due[i - 1]) || t < '09:30', `${t} ${due}`);
  }
});

test('מים שנרשמו ביומן מסמנים את הסעיף לבד', () => {
  const w = get(list(), 'water');
  ok(!waterDone([{ m: toMin('14:30'), ml: 200 }], w));
  ok(waterDone([{ m: toMin('14:30'), ml: 200 }, { m: toMin('15:30'), ml: 300 }], w));
  ok(!waterDone([{ m: toMin('09:00'), ml: 1000 }], w), 'water from the morning should not count');
  eq(lastHour([{ m: 600, ml: 500 }, { m: 650, ml: 600 }, { m: 500, ml: 900 }], 655), 1100);
});

test('לכל סעיף יש הסבר ומה עושים אם פספסת', () => {
  for (const o of [{}, { hot: true }, { sessions: [sea] }, { at: 360 }]) for (const i of list(o).items) ok(i.why && i.fix && i.when, i.id);
  eq(hm(-15), '23:45');
});
