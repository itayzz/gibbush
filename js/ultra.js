// The ultramarathon plan. Separate from the selection rules in plan.js, but it returns the same shape,
// so every screen works with both. Pure functions, fixed rules, no AI.
// Where the numbers come from is written in CLAUDE.md, under "אולטרה מרתון".
import { add, diff, iso, parse, sunday } from './dates.js';
import { easyPace, ex, exLine, exMinutes, half, restDaySession, round5 } from './plan.js';
import { unitOf } from './units.js';

export const MAX_ULTRA_WEEKS = 36;
// One run much longer than anything in the last 30 days is what raises the injury rate.
export const MAX_JUMP = 1.1;
const WINDOW = 30;
// Above this, a full long run comes only every other week.
const BIG = 30;

// top: the longest training run. need: below this the race is not realistic yet. med: the longest second run.
export const RACES = {
  50: { name: '50 ק"מ', focus: 'האולטרה הראשון. מתאים אחרי מרתון או חצי מרתון', top: 35, need: 28, med: 13 },
  80: { name: '80 ק"מ', focus: '50 מייל. מתאים אחרי מרוץ של 50 ק"מ', top: 45, need: 35, med: 18 },
  100: { name: '100 ק"מ', focus: 'חלק מהמרוץ בחושך. מתאים אחרי 80 ק"מ', top: 50, need: 42, med: 22 },
  160: { name: '160 ק"מ', focus: '100 מייל, יום שלם על הרגליים. רק אחרי 100 ק"מ', top: 50, need: 45, med: 25 },
};
// What to do when there is not enough time. There is nothing shorter than 50 to offer.
export const laterAdvice = race => (race === RACES[50] ? 'עדיף לבחור תאריך מאוחר יותר.' : 'עדיף תאריך מאוחר יותר או מרחק קצר יותר.');
export const raceOf = inp => RACES[inp?.dist] || RACES[50];

export const ULTRA_PHASES = {
  pre: 'מתחילים ברוגע, מהמרחק שכבר רצת החודש.',
  base: 'בונים נפח בריצות קלות. הריצה הארוכה גדלה בעד 10% בכל פעם.',
  build: 'נכנסות עליות, ושתי ריצות בימים צמודים שמרגילות לרוץ על רגליים עייפות.',
  peak: 'הריצות הכי ארוכות. מתרגלים בהן בדיוק את האוכל, השתייה והנעליים של המרוץ.',
  taper: 'מורידים נפח בהדרגה כדי להגיע למרוץ רעננים. לא משלימים עכשיו מה שפספסת.',
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const floorHalf = x => Math.floor(x * 2 + 1e-6) / 2;

const startOf = (longest, race) => floorHalf(clamp(+longest || 0, 5, race.top * 0.8));

// The long run, week by week. `limit` is the longest run of the last 30 days, `hold` means no growth this week.
function ladder(start, top) {
  let level = start;
  let first = true;
  let big = false;
  return (w, last, limit = Infinity, hold = false) => {
    if (w % 4 === 3 && !last) {
      big = false;
      return { km: Math.min(level * 0.7, limit * MAX_JUMP), level, deload: true };
    }
    if (big) {
      big = false;
      return { km: Math.min(level * 0.65, limit * MAX_JUMP), level };
    }
    const lost = limit < level * 0.9;
    const from = Math.min(level, limit);
    level = Math.min(top, first || hold ? floorHalf(Math.min(level, limit * MAX_JUMP)) : floorHalf(from * MAX_JUMP));
    first = false;
    big = level > BIG;
    return { km: level, level, lost };
  };
}

const taperWeeks = N => (N >= 12 ? 3 : N >= 6 ? 2 : 1);

// How many weeks it takes to get from the longest run so far to `goal`, at the safe pace. Includes three weeks of
// taper, and one more because the plan starts on a Sunday and the race can fall early in its week.
export function weeksTo(longest, race, goal = race.need) {
  const next = ladder(startOf(longest, race), race.top);
  for (let w = 0; w < 80; w++) if (next(w, false).km >= goal) return Math.max(12, w + 1 + 4);
  return 80;
}

/* ---------- strength: legs, calves and core, without equipment ---------- */

const strengthA = sets => [
  ex('עליות על ספסל', sets, 12, 'rep', 60, 'כף רגל מלאה על הספסל, דוחפים מהעקב ויורדים לאט. 12 לכל רגל.'),
  ex('עליות על קצות האצבעות', sets, 15, 'rep', 45, 'על מדרגה, רגל אחת אם קל. עולים מהר, יורדים 3 שניות.'),
  ex('פלאנק', sets, 45, 'sec', 45, 'אגן לא נופל ולא עולה. לנשום כרגיל.'),
];
const strengthB = sets => [
  ex('סקוואט', sets, 15, 'rep', 60, 'עקבים על הרצפה, ברכיים בכיוון האצבעות.'),
  ex('גשר על רגל אחת', sets, 10, 'rep', 45, 'בשכיבה על הגב, אגן עולה ונשאר ישר. 10 לכל רגל.'),
  ex('פלאנק צד', sets, 30, 'sec', 30, '30 שניות לכל צד. קו ישר מהראש עד הרגליים.'),
];

/* ---------- the week ---------- */

// Weekday of each run, by the fixed rest day: long, second, hills, easy, easy.
// The second run touches the long one: the day before it, or the day after when the long run is on Saturday.
const RUN_DAYS = { 6: [5, 4, 2, 0, 1], 5: [6, 0, 2, 4, 3] };
const STR_DAYS = [1, 3];

// done: what was really run, today: ISO date. Weeks that are over count by what was marked, not by what was planned.
export function buildUltra(inp, { created, fb = {}, tests = [], done = {}, today = '' } = {}) {
  const made = parse(created);
  const gib = parse(inp.date);
  if (!made || !gib) return { err: 'date' };
  // The plan counts from the day the running details were entered, which can be later than the first plan.
  const from = parse(inp.asof) && inp.asof > created ? parse(inp.asof) : made;
  if (diff(from, gib) < 1) return { err: 'past' };

  const race = raceOf(inp);
  const restDay = +inp.rest === 5 ? 5 : 6;
  const runDays = RUN_DAYS[restDay].slice(0, clamp(+inp.rdays || 4, 3, 5));

  let start = add(from, (7 - from.getDay()) % 7);
  let N = Math.max(0, Math.ceil((diff(start, gib) + 1) / 7));
  if (N > MAX_ULTRA_WEEKS) {
    N = MAX_ULTRA_WEEKS;
    start = add(sunday(gib), -(N - 1) * 7);
  }
  const preWeeks = Math.round(diff(sunday(made), start) / 7);
  const short = diff(start, gib) < 10;
  // A race on Sunday to Tuesday leaves no training days in its own week.
  const emptyLastWeek = gib.getDay() <= 2 ? 1 : 0;
  const tw = short ? N : Math.min(N, taperWeeks(N) + emptyLastWeek);
  const rest = N - tw;
  const nb = rest ? Math.max(1, Math.round(rest * 0.4)) : 0;
  const nbu = Math.round(rest * 0.35);
  const phaseAt = w => (w < 0 ? 'pre' : w < nb ? 'base' : w < nb + nbu ? 'build' : w < rest ? 'peak' : 'taper');
  const lastActive = N - 1 - emptyLastWeek;

  const L0 = startOf(inp.longest, race);
  const next = ladder(L0, race.top);
  const ran = [{ date: iso(from), km: +inp.longest || 0 }];
  for (const w of Object.values(done)) for (const r of Object.values(w)) if (r.k === 'run' && r.km) ran.push({ date: r.date, km: r.km });

  let run = inp.run || null;
  let seen = 0;
  let adj = 1;
  let volume = Math.max(+inp.wkm || 0, L0 * 1.6);
  let level = L0;
  let reach = 0;
  let here = +inp.longest || 0; // the longest recent run as of today
  const weeks = [];
  const tot = { km: 0, swims: 0, sessions: 0 };

  for (let w = -preWeeks; w < N; w++) {
    const sun = add(start, w * 7);
    const wk = iso(sun);
    const ph = phaseAt(w);
    const pre = ph === 'pre';
    const loading = !pre && ph !== 'taper';
    const toLast = lastActive - w; // 0 is the race week
    while (seen < tests.length && tests[seen].date < wk) run = tests[seen++].run || run;

    const prev = fb[iso(add(sun, -7))];
    const pain = prev === 'pain';
    if (prev === 'easy') adj *= 1.08;
    if (prev === 'hard') adj *= 0.9;
    adj = clamp(adj, 0.75, 1.2);

    const longDate = add(sun, runDays[0]);
    const since = iso(add(longDate, -WINDOW));
    // Nothing at all for a month: start again from half of what was run before, not from zero.
    const recent = Math.max(5, L0 * 0.5, ...ran.filter(r => r.date >= since && r.date < wk).map(r => r.km));

    if (w >= 0 && wk <= today) here = recent;

    let L;
    let deload = false;
    let lost = false;
    let scale;
    if (loading) {
      const x = next(w, w === rest - 1, recent, pain || prev === 'hard');
      ({ level } = x);
      L = x.km * (prev === 'hard' ? 0.9 : 1);
      deload = !!x.deload;
      lost = !!x.lost;
      scale = deload ? 0.7 : 1;
      if (!deload && w > 0) volume *= 1.1;
    } else if (pre) {
      L = L0 * 0.7;
      scale = 0.7;
    } else {
      scale = toLast >= 2 ? 0.6 : 0.4;
      L = Math.min(level * (toLast >= 2 ? 0.6 : 0.35), recent * MAX_JUMP);
    }
    if (pain) { L *= 0.6; scale *= 0.6; }
    L = Math.max(3, floorHalf(L));
    if (loading) reach = Math.max(reach, L);

    // The other runs follow the long one, and stay inside a weekly volume that also grows gradually.
    const hills = (ph === 'build' || ph === 'peak') && !deload && !pain;
    const wish = [Math.min(race.med, level * 0.5), clamp(level * 0.35, 4, 12), clamp(level * 0.3, 4, 10), clamp(level * 0.25, 4, 8)].slice(0, runDays.length - 1);
    const sum = wish.reduce((a, b) => a + b, 0);
    const fit = Math.min(1, Math.max(3 * wish.length, volume - level) / sum);
    const size = i => Math.max(3, half(wish[i] * fit * scale * adj));
    // Before the very long runs the second one is shorter, so the legs do not start them empty.
    const secondKm = restDay === 6 && L > BIG ? Math.max(3, half(size(0) * 0.6)) : size(0);

    // The long runs are slower than an easy run, with walking breaks, like the race itself.
    const normal = easyPace(run);
    const slow = normal && [normal[0] + 30, normal[1] + 60];
    const make = (id, km, title, d, l) => {
      const pace = id === 'long' || id === 'b2b' ? slow : normal;
      const perKm = pace ? (pace[0] + pace[1]) / 2 : 435;
      return { k: 'run', id, km, t: `${title} ${km} ק"מ`, d, l, min: round5((km * perKm) / 60), pace, ultra: true };
    };
    const long = km => make('long', km, 'ריצה ארוכה', km < 15
      ? 'בקצב שיחה. מותר לשלב דקות של הליכה, זה חלק מהאימון.'
      : `בקצב שיחה, ובעליות הולכים. לאכול ולשתות כמו במרוץ: 30 עד 50 גרם פחמימות בשעה, מהשעה הראשונה.`, 3);
    const second = km => make('b2b', km, 'ריצה שנייה', `${restDay === 5 ? 'יום אחרי הארוכה' : 'יום לפני הארוכה'}, לאט. ככה מתרגלים לרוץ על רגליים עייפות בלי ריצה אחת ארוכה מדי.${
      ph === 'peak' && race.top >= 50 ? ' פעם אחת בשלב הזה לרוץ בחושך: פנס ראש, בגד מחזיר אור, ועם חבר.' : ''}`, 2);
    const easy = (id, km) => make(id, km, 'ריצה קלה', 'קל ורציף. אם זה מרגיש קל מדי, זה הקצב הנכון.', 1.5);
    const reps = clamp(4 + Math.floor(Math.max(0, w - nb) / 2), 4, 8);
    const hill = km => make('hill', km, 'ריצת עליות', `אחרי 2 ק"מ קלים: ${reps} עליות של 2 דק', בריצה או בהליכה מהירה. יורדים לאט ובשליטה.`, 2);

    let list;
    if (!pre && toLast <= 0) list = [null, null, easy('r2', 5), easy('r3', 4)];
    else list = [long(L), second(secondKm), hills ? hill(size(1)) : easy('r2', size(1)), ...wish.slice(2).map((_, i) => easy(`r${i + 3}`, size(i + 2)))];
    list = list.map((s, i) => s && { s, day: runDays[i] }).filter(x => x && x.day != null);
    if (pre || toLast >= 1) {
      const a = strengthA(loading && !deload ? 3 : 2);
      const b = strengthB(loading && !deload ? 3 : 2);
      list.push({ day: STR_DAYS[0], s: { k: 'str', id: 'A', t: 'חיזוקים: רגליים וליבה', d: exLine(a), ex: a, l: 1, min: exMinutes(a) } });
      if (loading) list.push({ day: STR_DAYS[1], s: { k: 'str', id: 'B', t: 'חיזוקים: ירך ויציבות', d: exLine(b), ex: b, l: 1, min: exMinutes(b) } });
    }

    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = add(sun, d);
      const left = diff(date, gib);
      days.push({ iso: iso(date), dow: d, left, out: left < 0 || date < made, g: false, asked: false, s: [] });
    }
    let load = 0;
    for (const { s, day } of list) {
      const x = days[day];
      if (x.out || x.left < 3 || parse(x.iso) < from) continue;
      x.s.push({ ...s, key: `${s.k}-${s.id}` });
      load += s.km || s.l * 1.5;
      tot.sessions++;
      tot.km += s.km || 0;
    }
    // From this week on nothing has happened yet, so the next weeks lean on the plan.
    if (iso(add(sun, 6)) >= today) for (const x of days) for (const s of x.s) if (s.id === 'long') ran.push({ date: x.iso, km: s.km });

    for (const x of days) {
      if (x.out) continue;
      if (x.left === 0) x.s = [{ k: 'gib', key: 'gib', fixed: true, t: 'יום המרוץ', d: 'להתחיל לאט, יותר לאט ממה שמתחשק. לאכול מוקדם, לשתות לפי הצמא, וללכת בעליות. מותר לפרוש: כאב חד, בלבול או הקאות הם סימן לעצור.' }];
      else if (x.left === 1) x.s = [{ k: 'rest', key: 'rest', fixed: true, t: 'מנוחה מלאה', d: 'לארוז ציוד, לאכול פחמימות שאתה מכיר ולישון מוקדם. שום אוכל חדש ושום נעליים חדשות.' }];
      else if (x.left === 2) x.s = [{ k: 'rest', key: 'rest', fixed: true, t: 'הליכה קלה ומתיחות', d: "20 עד 30 דק', בלי שום מאמץ." }];
      else if (!x.s.length) x.s = [restDaySession()];
    }

    weeks.push({
      w, iso: wk, ph, deload, days, L, pain, load,
      warn: pain ? 'דיווחת על כאב בשבוע שעבר, אז הריצות הופחתו ב-40%. אם הכאב חוזר, עוצרים ונבדקים אצל רופא.'
        : lost ? 'לפי מה שסימנת, הריצה הארוכה האחרונה הייתה קצרה מהתוכנית. לכן חזרנו קצת אחורה, כדי לא לקפוץ מהר מדי.' : '',
    });
  }

  // Not enough time to build up safely. The plan never speeds up because of it, it only says so.
  const tight = reach < race.need ? { reach, need: race.need, weeks: weeksTo(here, race) } : null;
  return { N, start, gib, made, weeks, tot, nb, nbu, npk: rest - nb - nbu, tw, preWeeks, short, tight, longMax: Math.max(L0, reach), race, unit: unitOf(inp) };
}
