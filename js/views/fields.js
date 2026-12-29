// Form fields, shared by the first setup and by editing. Each one shows a value of `d` (the answers so far).
import { esc, map, tx, when } from '../html.js';
import { icon } from '../icons.js';
import { DAY_NAMES, DAY_SHORT, add, diff, fmtLong, iso, mmss, parse, today } from '../dates.js';
import { UNITS, unitOf } from '../units.js';
import { easyPace } from '../plan.js';
import { ml, waterPlan } from '../checklist.js';
import { thumb } from '../scene.js';

const seg = (name, options, value, label) => `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${map(options, ([v, t]) =>
  `<button type="button" role="radio" aria-checked="${String(v) === String(value)}" data-act="set" data-f="${name}" data-v="${v}">${esc(t)}</button>`)}</div>`;

const slider = (name, d, { label, min, max, step, show, hint = '', by = step }) => `<div class="fld" data-key="f-${name}">
  <div class="fld-h"><label for="f-${name}">${esc(label)}</label><output for="f-${name}">${show(d[name])}</output></div>
  <div class="rng"><button type="button" class="nudge" data-act="nudge" data-f="${name}" data-by="${-by}" data-min="${min}" data-max="${max}" aria-label="פחות">${icon('minus')}</button>
  <input type="range" id="f-${name}" data-set="${name}" min="${min}" max="${max}" step="${step}" value="${d[name]}" style="--v:${(((d[name] - min) / (max - min)) * 100).toFixed(1)}%">
  <button type="button" class="nudge" data-act="nudge" data-f="${name}" data-by="${by}" data-min="${min}" data-max="${max}" aria-label="יותר">${icon('plus')}</button></div>
  ${when(hint, () => `<p class="hint">${tx(hint)}</p>`)}</div>`;

const row = (label, control, hint = '') => `<div class="fld"><div class="fld-h"><span>${esc(label)}</span></div>${control}${when(hint, () => `<p class="hint">${tx(hint)}</p>`)}</div>`;

export function unitField(d) {
  return `<div class="units" role="radiogroup" aria-label="סוג גיבוש">${map(Object.entries(UNITS), ([id, u]) =>
    `<button type="button" class="unit" role="radio" aria-checked="${d.unit === id}" data-act="set" data-f="unit" data-v="${id}" style="--u:${u.main}">
      <span class="unit-pic" data-keep>${thumb(u, id)}</span><span class="unit-t"><b>${esc(u.name)}</b><small>${esc(u.focus)}</small></span><span class="unit-ok">${icon('check')}</span></button>`)}</div>`;
}

export const dateOk = s => {
  const d = parse(s);
  const n = d ? diff(today(), d) : 0;
  return n >= 1 && n <= 730;
};

export function dateField(d) {
  const t = today();
  const picked = parse(d.date);
  const n = picked ? diff(t, picked) : null;
  const weeks = n && Math.round(n / 7);
  const text = n == null ? 'אין עדיין זימון? אפשר לבחור תאריך משוער ולעדכן אחר כך.'
    : n < 1 ? 'התאריך כבר עבר. צריך תאריך עתידי.'
      : n > 730 ? 'זה עוד יותר משנתיים. כדאי לבדוק את התאריך.'
        : `${fmtLong(picked)}. ${n === 1 ? 'זה מחר' : `עוד ${n} ימים`}${weeks > 1 ? `, בערך ${weeks} שבועות` : ''}.`;
  return `<div class="fld"><div class="fld-h"><label for="f-date">תאריך הגיבוש</label></div>
    <input type="date" class="inp big" id="f-date" data-set="date" value="${esc(d.date)}" min="${iso(add(t, 1))}" max="${iso(add(t, 730))}">
    <p class="hint ${n != null && !dateOk(d.date) ? 'bad' : ''}" role="status">${tx(text)}</p>
    <div class="quick">${map([8, 12, 16, 24], w => { const v = iso(add(t, w * 7)); return `<button type="button" class="chip-btn" aria-pressed="${d.date === v}" data-act="set" data-f="date" data-v="${v}">בעוד ${w} שבועות</button>`; })}</div></div>`;
}

export function groupField(d) {
  const has = d.group.length > 0;
  return `<div class="fld"><div class="fld-h"><span>באילו ימים יש כושר קרבי בקבוצה?</span></div>
    <div class="days">${map(DAY_SHORT, (t, i) => `<button type="button" role="checkbox" aria-checked="${d.group.includes(i)}" aria-label="יום ${DAY_NAMES[i]}" data-act="day" data-v="${i}">${t}</button>`)}</div>
    <p class="hint">${has ? 'לא נשים ריצות ביום של כושר קרבי, אם יש יום פנוי אחר.' : 'אין קבוצה? אפשר להשאיר ריק.'}</p></div>
    ${when(has, () => time('ghour', d, 'באיזו שעה הקבוצה מתאמנת?') + row('יש דיונות באימוני הקבוצה?', seg('gdunes', [['yes', 'כן'], ['no', 'לא']], d.gdunes, 'דיונות בקבוצה'), d.gdunes === 'yes' ? 'אז לא נוסיף דיונות אישיות.' : 'אז נוסיף דיונות אישיות בשלבי הבנייה והשיא.'))}`;
}

const time = (name, d, label, hint = '') => `<div class="fld" data-key="f-${name}"><div class="fld-h"><label for="f-${name}">${esc(label)}</label></div>
  <input type="time" class="inp" id="f-${name}" data-set="${name}" value="${esc(d[name])}">${when(hint, () => `<p class="hint">${tx(hint)}</p>`)}</div>`;

export const restField = d => row('יום מנוחה קבוע', seg('rest', [[6, 'שבת'], [5, 'שישי']], d.rest, 'יום מנוחה'));

export const runField = d => (d.run == null
  ? `<div class="fld" data-key="f-run"><div class="fld-h"><span>זמן 2 ק"מ</span><output>לא נמדד</output></div><p class="hint">נתחיל מרמה בינונית. אפשר להוסיף מבדק בכל שלב.</p><button type="button" class="link" data-act="set" data-f="run" data-v="570">יש לי זמן</button></div>`
  : slider('run', d, { label: 'זמן 2 ק"מ', min: 360, max: 840, step: 5, show: mmss, hint: paceHint(d.run) }) + when(!d.noSkip, `<button type="button" class="link" data-key="run-skip" data-act="set" data-f="run" data-v="">לא מדדתי</button>`));
const paceHint = run => { const p = easyPace(run); return `קצב ריצה קלה משוער: ${mmss(p[0])} עד ${mmss(p[1])} לק"מ.`; };

export const levelFields = d => runField(d)
  + row('כמה ריצות בשבוע יש היום, בלי הקבוצה?', seg('runs', [[0, '0'], [1, '1'], [2, '2'], [3, '3 ומעלה']], d.runs, 'ריצות בשבוע'))
  + slider('pull', d, { label: 'מקסימום מתח', min: 0, max: 30, step: 1, show: x => x, hint: d.pull < 3 ? 'נתחיל מירידות איטיות, ככה מגיעים למתח הראשון.' : '' })
  + slider('push', d, { label: 'מקסימום שכיבות סמיכה', min: 0, max: 100, step: 1, show: x => x })
  + when(usesSwim(d), () => swimField(d));
export const usesSwim = d => { const u = unitOf(d); return !!d.unit && (u.every === 'swim' || u.extra === 'swim'); };
export const swimField = d => row('שחייה', seg('swim', [['none', 'כמעט לא'], ['basic', 'בסיסי'], ['strong', '1 ק"מ ברצף']], d.swim, 'רמת שחייה'));

export const testFields = d => slider('run', d, { label: 'זמן 2 ק"מ', min: 360, max: 840, step: 5, show: mmss })
  + slider('pull', d, { label: 'מתח', min: 0, max: 40, step: 1, show: x => x })
  + slider('push', d, { label: 'שכיבות סמיכה', min: 0, max: 120, step: 1, show: x => x });

export const bodyFields = d => slider('kg', d, { label: 'משקל', min: 45, max: 120, step: 1, show: x => `${x} ק"ג`, hint: `לפי זה מחושבים המים: ${ml(waterPlan(d.kg, 60, false).before)} לפני אימון.` })
  + time('hour', d, 'באיזו שעה מתאמנים בדרך כלל לבד?', 'לפי זה נדע מתי לאכול ומתי לשתות. אפשר לשנות כל יום.');
