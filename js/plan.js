// The training rules. Pure functions: the same input always gives the same plan.
// No AI, no DOM and no storage in this file. See CLAUDE.md before changing a number.
import { add, diff, iso, parse, sunday } from './dates.js';
import { unitOf } from './units.js';

export const MAX_WEEKS = 30;

export const PHASES = {
  pre: { name: 'פתיחה', color: '#93b9c6', text: 'נכנסים לשגרה בקצב נוח, לפני שהעומס מתחיל לעלות.' },
  base: { name: 'בסיס', color: '#5aa9c9', text: 'בונים נפח בהדרגה: ריצות קלות וחיזוקים. עדיין לא מעמיסים.' },
  build: { name: 'בנייה', color: '#0e6e8c', text: 'הריצה הארוכה מתארכת ונכנסות דיונות. כל שבוע רביעי בערך קל יותר, כדי שהגוף יספיק להתאושש.' },
  peak: { name: 'שיא', color: '#ff5a3c', text: 'השבועות הכי קשים: הנפח הכי גבוה והדיונות עם משקל.' },
  taper: { name: 'הורדת עומסים', color: '#d8c18f', text: 'מורידים נפח כדי להגיע לגיבוש רעננים. ביומיים האחרונים מנוחה בלבד.' },
};

// Kinds that load the legs and shins. They are kept away from group days and from each other.
const LEGS = new Set(['run', 'dune', 'carry']);
export const isLegs = k => LEGS.has(k);

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const half = x => Math.round(x * 2) / 2;
export const round5 = x => Math.round(x / 5) * 5;

// Lifeguards are on duty at most Israeli beaches only in the bathing season
// (25 March to 10 October in 2026). Kept a little narrower on purpose.
export function inBathingSeason(d) {
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  return md >= 401 && md <= 1010;
}

// Easy, conversational pace per km, estimated from the 2K time.
export function easyPace(run) {
  return run ? [round5((run / 2) * 1.27), round5((run / 2) * 1.4)] : null;
}

/* ---------- strength sessions ---------- */

export const ex = (n, sets, reps, unit, rest, cue) => ({ n, sets, reps, unit, rest, cue });
const UNIT_TEXT = { rep: '', sec: " שנ'", m: " מ'" };
export const exLine = list => list.map(e => `${e.n} ${e.sets}×${e.reps}${UNIT_TEXT[e.unit]}`).join(' · ');
export const exMinutes = list => round5(list.reduce((t, e) => {
  const work = e.unit === 'sec' ? e.reps : e.unit === 'm' ? e.reps * 1.3 : Math.min(60, e.reps * 2.5);
  return t + e.sets * (work + e.rest);
}, 0) / 60);

function strengthA(sets, pull, push, pullReps, pushReps) {
  const pullEx = pull < 3
    ? ex('ירידות איטיות מהמתח', sets, 4, 'rep', 90, 'קופצים או עולים עם כיסא עד שהסנטר מעל המוט, ויורדים לאט, 4 שניות.')
    : ex('מתח', sets, pullReps, 'rep', 90, 'למטה תלייה מלאה, למעלה סנטר מעל המוט. בלי נדנודים.');
  return [
    pullEx,
    ex('שכיבות סמיכה', sets, pushReps, 'rep', 75, push < 10 ? 'קשה? ידיים על ספסל. הגוף ישר, החזה יורד עד הסוף.' : 'הגוף ישר כמו קרש, החזה יורד כמעט עד הרצפה.'),
    ex('פלאנק', 3, 45, 'sec', 45, 'אגן לא נופל ולא עולה. לנשום כרגיל.'),
    ex('הרמות רגליים', 3, 15, 'rep', 45, 'בשכיבה, גב תחתון צמוד לרצפה. יורדים לאט.'),
  ];
}
const strengthB = () => [
  ex('מכרעים בהליכה', 3, 20, 'rep', 60, 'צעד ארוך, הברך האחורית כמעט נוגעת ברצפה.'),
  ex('סקוואט', 3, 20, 'rep', 60, 'עקבים על הרצפה, ברכיים בכיוון האצבעות.'),
  ex('נשיאת משקל', 4, 40, 'm', 75, 'משקל בשתי הידיים, גב זקוף, צעדים קצרים.'),
  ex('סופרמן', 3, 15, 'rep', 45, 'בשכיבה על הבטן. ידיים ורגליים עולות יחד, שנייה למעלה.'),
  ex('עליות על ספסל', 3, 15, 'rep', 60, 'כף רגל מלאה על הספסל, דוחפים מהעקב. 15 לכל רגל.'),
];
const crawlWork = () => [
  ex('זחילת דוב', 5, 20, 'm', 60, 'ברכיים קרובות לרצפה ולא נוגעות, גב שטוח.'),
  ex('זחילה נמוכה', 4, 15, 'm', 60, 'על דשא או חול, עם שרוול ארוך. אגן נמוך.'),
  ex('פלאנק צד', 3, 30, 'sec', 30, '30 שניות לכל צד. קו ישר מהראש עד הרגליים.'),
  ex('חיפושית', 3, 12, 'rep', 45, 'בשכיבה על הגב: יד ורגל נגדיות יורדות לאט, הגב נשאר צמוד.'),
];

/* ---------- placement ---------- */

const loadOf = day => (day.g ? 3 : 0) + day.s.reduce((t, s) => t + (s.k === 'group' ? 0 : s.l || 0), 0);
const hasLegs = day => !!day && day.s.some(s => LEGS.has(s.k));

// How bad it is to put session `it` on day `d`. Lower is better, Infinity is not allowed.
export function placementCost(days, d, it, restDay) {
  const x = days[d];
  if (x.out || x.left < 3 || d === restDay) return Infinity;
  let c = loadOf(x) * 2;
  if (x.s.some(s => s.k === it.k)) c += 6;
  const afterGroup = d > 0 && days[d - 1].g;
  const beforeGroup = d < 6 && days[d + 1].g;
  if (LEGS.has(it.k)) {
    if (x.g) c += 6;
    if (beforeGroup) c += it.id === 'long' ? 2 : 1;
    if (afterGroup) c += 1;
    if (it.k !== 'run' && (afterGroup || beforeGroup)) c += 2;
    if (hasLegs(days[d - 1]) || hasLegs(days[d + 1])) c += 2;
  } else if (x.g) c += 2;
  return c;
}

/* ---------- the plan ---------- */

// inp: what the user entered. created: ISO date the plan was made, which anchors it in time.
// fb: weekly feedback by the ISO date of the week's Sunday. tests: later fitness tests, oldest first.
export function buildPlan(inp, { created, fb = {}, tests = [] } = {}) {
  const made = parse(created);
  const gib = parse(inp.date);
  if (!made || !gib) return { err: 'date' };
  if (diff(made, gib) < 1) return { err: 'past' };

  const unit = unitOf(inp);
  const G = new Set((inp.group || []).map(Number));
  const restDay = +inp.rest;

  // Calendar. The plan starts on the first Sunday on or after the day it was made.
  let start = add(made, (7 - made.getDay()) % 7);
  let N = Math.max(0, Math.ceil((diff(start, gib) + 1) / 7));
  if (N > MAX_WEEKS) {
    N = MAX_WEEKS;
    start = add(sunday(gib), -(MAX_WEEKS - 1) * 7);
  }
  const preWeeks = Math.round(diff(sunday(made), start) / 7);

  // Phases. Under ten days there is no time to build fitness, only to arrive fresh.
  const short = diff(start, gib) < 10;
  // A selection on Sunday to Tuesday leaves no training days in its own week, so the taper gets one more.
  const emptyLastWeek = gib.getDay() <= 2 ? 1 : 0;
  const tw = short ? N : Math.min(N, (N >= 6 ? 2 : 1) + emptyLastWeek);
  const rest = N - tw;
  const nb = rest ? Math.max(1, Math.round(rest * 0.4)) : 0;
  const nbu = Math.round(rest * 0.35);
  const phaseAt = w => (w < 0 ? 'pre' : w < nb ? 'base' : w < nb + nbu ? 'build' : w < rest ? 'peak' : 'taper');
  const phaseStart = { base: 0, build: nb, peak: nb + nbu, taper: rest };
  const lastActive = N - 1 - emptyLastWeek;

  // Starting level.
  const run = inp.run || null;
  const lvl = run == null ? 1 : run <= 480 ? 3 : run <= 540 ? 2 : run <= 600 ? 1 : 0;
  const longStart = Math.max(3, [4, 5, 6, 7][lvl] - (+inp.runs === 0 ? 1 : 0));
  const cap = [9, 10, 12, 13][lvl];
  const swim0 = { none: 0, basic: 600, strong: 1000 }[inp.swim] || 0;
  const swimCap = inp.swim === 'strong' ? 2000 : 1500;
  const per100 = inp.swim === 'strong' ? 135 : 165;
  const kg = inp.kg || 70;

  // Latest known maximums. A later test replaces them from the following week.
  const ref = {
    run,
    pull: { max: Math.max(0, +inp.pull || 0), at: 0 },
    push: { max: Math.max(5, +inp.push || 5), at: 0 },
  };
  let seen = 0;

  let prog = 0;
  let hardWeeks = 0;
  let adj = 1;
  let peakLong = longStart;
  const weeks = [];
  const tot = { km: 0, swims: 0, sessions: 0 };

  for (let w = -preWeeks; w < N; w++) {
    const sun = add(start, w * 7);
    const wk = iso(sun);
    const ph = phaseAt(w);
    const pre = ph === 'pre';
    const pIn = pre ? 0 : w - phaseStart[ph];

    while (seen < tests.length && tests[seen].date < wk) {
      const t = tests[seen++];
      if (t.run) ref.run = t.run;
      if (t.pull != null) ref.pull = { max: t.pull, at: prog };
      if (t.push != null) ref.push = { max: Math.max(5, t.push), at: prog };
    }

    // An easier week about every fourth, never the first week of a phase.
    const newNext = w + 1 < rest && phaseAt(w + 1) !== ph;
    const deload = !pre && ph !== 'taper' && w < rest - 1 && ((w % 4 === 3 && pIn > 0) || (w % 4 === 2 && newNext));

    // Last week's feedback.
    const prev = fb[iso(add(sun, -7))];
    const pain = prev === 'pain';
    if (prev === 'easy') adj *= 1.08;
    if (prev === 'hard') adj *= 0.9;
    adj = clamp(adj, 0.75, 1.2);

    // Runs.
    let L;
    if (ph === 'taper') L = peakLong * (w >= lastActive ? 0.45 : 0.65);
    else if (pre) L = longStart * 0.7;
    else {
      const full = Math.min(cap, longStart + 0.75 * prog);
      L = full * (deload ? 0.7 : 1);
      if (!deload) peakLong = full;
    }
    L = Math.max(3, half(L * adj * (pain ? 0.6 : 1)));
    const R2 = Math.max(3, half(L * 0.65));
    const pace = easyPace(ref.run);
    const runMin = km => round5((km * (pace ? (pace[0] + pace[1]) / 2 : 390)) / 60);
    const runSession = (id, km, title, d, l) => ({ k: 'run', id, km, t: `${title} ${km} ק"מ`, d, l, min: runMin(km), pace });
    const long = runSession('long', L, 'ריצה ארוכה', 'בקצב שיחה: אתה אמור להצליח לדבר תוך כדי. זה בונה סיבולת, לא מהירות.', 2);
    const easy = runSession('r2', R2, 'ריצת נפח', 'ריצה קלה ורציפה. אם השוקיים רגישות, עדיף משטח רך.', 1.5);

    // Strength.
    const sets = pre || ph === 'taper' ? 3 : ph === 'peak' ? 6 : 5;
    const reps = m => Math.max(1, Math.round(m.max * 0.6) + Math.floor((prog - m.at) / 2));
    const listA = strengthA(sets, ref.pull.max, ref.push.max, reps(ref.pull), reps(ref.push));
    const listB = strengthB();
    const strA = { k: 'str', id: 'A', t: 'חיזוקים A: פלג גוף עליון', d: exLine(listA), ex: listA, l: 1, min: exMinutes(listA) };
    const strB = { k: 'str', id: 'B', t: 'חיזוקים B: רגליים וגב', d: exLine(listB), ex: listB, l: 1, min: exMinutes(listB) };

    // Swimming, carrying and crawling depend on the selection type.
    const swim = (id, second) => {
      const scale = (deload || pre ? 0.7 : 1) * (ph === 'taper' ? 0.6 : 1) * adj;
      const m = Math.round((Math.min(swimCap, swim0 + 100 * prog) * scale) / 50) * 50;
      const s = { k: 'swim', id, l: 1 };
      if (!swim0) {
        const min = Math.min(45, 30 + 5 * prog);
        return { ...s, t: second ? 'שחייה' : 'שחייה טכנית', d: `${min} דק' של טכניקה, רצוי עם מדריך שחייה`, min };
      }
      const wantsSea = second && ph === 'peak';
      const sea = wantsSea && inBathingSeason(sun) && inBathingSeason(add(sun, 6));
      const base = { ...s, m, sea, min: round5((m / 100) * per100 / 60) };
      if (sea) return { ...base, t: 'שחייה בים', d: `${m} מ' ברצף, בקצב נוח. רק בחוף מוכרז ועם מציל או חבר, אף פעם לבד.` };
      if (wantsSea) return { ...base, t: 'שחייה ארוכה בבריכה', d: `${m} מ' ברצף, בקצב נוח. מחוץ לעונת הרחצה אין מציל ברוב החופים, אז נשארים בבריכה.` };
      return { ...base, t: 'שחייה בבריכה', d: `${m} מ' ברצף, בקצב נוח` };
    };
    const carry = id => {
      if (deload || pain || duneWeek || w === lastActive) return null;
      const share = ph === 'build' ? 0.15 : ph === 'peak' ? 0.2 : 0.1;
      const load = clamp(Math.round(kg * share), 4, 16);
      const min = ph === 'taper' ? 30 : Math.min(60, 30 + 5 * prog);
      return { k: 'carry', id, kg: load, min, l: 2, t: `הליכה עם ${load} ק"ג`, d: `${min} דק' הליכה מהירה עם תיק מהודק. הולכים, לא רצים עם משקל.` };
    };
    const crawl = id => {
      const list = crawlWork();
      return { k: 'crawl', id, ex: list, l: 1, min: exMinutes(list), t: 'זחילות וליבה', d: exLine(list) };
    };
    const make = (kind, id, second) => (kind === 'swim' ? swim(id, second) : kind === 'carry' ? carry(id) : crawl(id));

    const hard = (ph === 'build' || ph === 'peak') && !deload;
    // Dunes and carrying are both heavy on the legs, so types that do both alternate them week by week.
    const carries = unit.every === 'carry' || unit.extra === 'carry';
    const ownDunes = inp.gdunes !== 'yes';
    const duneWeek = hard && ownDunes && (!carries || hardWeeks % 2 === 0);
    if (hard) hardWeeks++;
    let list;
    if (pre) list = [easy, strA, make(unit.every, '1', false), strB, long];
    else {
      list = [long, make(unit.every, '1', false)];
      if (w < N - 1) list.push(strA, easy);
      if (duneWeek && !pain) {
        const climbs = ph === 'peak' ? Math.min(10, 5 + pIn) : Math.min(12, 6 + pIn);
        list.push(ph === 'peak'
          ? { k: 'dune', id: '1', climbs, weighted: true, l: 2.5, min: round5(10 + climbs * 4), t: 'דיונות עם משקל', d: `${climbs} עליות עם שק חול קל, 10 עד 15 ק"ג. יורדים בהליכה.` }
          : { k: 'dune', id: '1', climbs, l: 2.5, min: round5(10 + climbs * 3), t: 'עליות דיונה', d: `${climbs} עליות בריצה, יורדים בהליכה.` });
      }
      if (ph !== 'taper') list.push(strB);
      if (hard) list.push(make(unit.extra, '2', true));
    }
    list = list.filter(Boolean);

    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = add(sun, d);
      const left = diff(date, gib);
      const out = left < 0 || date < made;
      const planned = G.has(d) && !out;
      days.push({ iso: iso(date), dow: d, left, out, g: planned && left > 2, asked: planned, s: [] });
    }
    // The opening week is partial: one easy session per free day that is left in it.
    if (pre) list = list.slice(0, days.filter(x => !x.out && !x.g && x.left > 2 && x.dow !== restDay).length);

    for (const it of list) {
      let best = -1;
      let low = Infinity;
      days.forEach((x, d) => {
        const c = placementCost(days, d, it, restDay);
        if (c < low) { low = c; best = d; }
      });
      if (best < 0) continue;
      days[best].s.push({ ...it, key: `${it.k}-${it.id}` });
      tot.sessions++;
      if (it.km) tot.km += it.km;
      if (it.k === 'swim') tot.swims++;
    }

    for (const x of days) {
      if (x.out) continue;
      const skip = x.asked ? ' יש אימון בקבוצה? הפעם מוותרים.' : '';
      if (x.left === 0) x.s = [{ k: 'gib', key: 'gib', fixed: true, t: 'יום הגיבוש', d: 'ישנת, אכלת ושתית טוב ביומיים האחרונים. עכשיו רק לא לוותר.' }];
      else if (x.left === 1) x.s = [{ k: 'rest', key: 'rest', fixed: true, t: 'מנוחה מלאה', d: 'לארוז ציוד, לשתות לאורך היום, לאכול פחמימות ולישון מוקדם.' + skip }];
      else if (x.left === 2) x.s = [{ k: 'rest', key: 'rest', fixed: true, t: 'הליכה קלה ומתיחות', d: "20 עד 30 דק', בלי שום מאמץ." + skip }];
      else if (x.g) {
        x.s.unshift({
          k: 'group', id: String(x.dow), key: `group-${x.dow}`, l: 3, min: 90, t: 'כושר קרבי בקבוצה',
          d: ph === 'taper' ? 'שבועות הורדת עומסים: לבקש מהמאמן לעבוד בעצימות מופחתת.'
            : inp.gdunes === 'yes' ? 'כולל דיונות. לא מוסיפים דיונות אישיות.' : 'האימון העצים של היום.',
        });
      } else if (!x.s.length) x.s = [restDaySession()];
    }

    weeks.push({
      w, iso: wk, ph, deload, days, L, pain,
      load: list.reduce((t, s) => t + (s.km || (s.l || 0) * 1.5), 0),
      warn: pain ? 'דיווחת על כאב בשבוע שעבר, אז הריצות הופחתו ב-40% והדיונות בוטלו. אם הכאב חוזר, עוצרים ונבדקים אצל רופא.' : '',
    });
    if (!pre && ph !== 'taper' && !deload) prog++;
  }

  return { N, start, gib, made, weeks, tot, nb, nbu, npk: rest - nb - nbu, tw, preWeeks, short, unit };
}

export const restDaySession = () => ({ k: 'rest', key: 'rest', t: 'מנוחה', d: 'הגוף מתחזק במנוחה, לא באימון.' });
