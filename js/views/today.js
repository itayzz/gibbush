// The home screen: how long is left, what is on today, and what to do right now to be ready for it.
import { esc, map, tx, when, count } from '../html.js';
import { icon } from '../icons.js';
import { DAY_NAMES, DAY_SHORT, fmtLong, hm, parse } from '../dates.js';
import { PHASES } from '../plan.js';
import { BOTTLE, CUP, mainSession, ml } from '../checklist.js';
import { isTraining, training } from '../schedule.js';
import { gearFor } from '../gear.js';
import { btn, factList, facts, sessionState, stateTag, tank, tightText, tile } from './parts.js';

export function hero(ctx) {
  const { plan, week, unit, now } = ctx;
  const n = plan.toGib;
  const to = unit.race ? 'למרוץ' : 'לגיבוש';
  const the = unit.race ? 'המרוץ' : 'הגיבוש';
  const big = n > 1 ? `<b>${n}</b><span>ימים ${to}<br>${esc(unit.name)}</span>`
    : n === 1 ? `<b class="word">מחר</b><span>${the}<br>${esc(unit.name)}</span>`
      : n === 0 ? `<b class="word">היום</b><span>${the}<br>${esc(unit.name)}</span>`
        : `<b class="word">סיימת</b><span>את הדרך<br>${unit.race ? 'ל' : 'לגיבוש '}${esc(unit.name)}</span>`;
  const sub = n < 0 ? '' : week && week.ph !== 'pre' ? `שבוע ${week.w + 1} מתוך ${plan.N}, ${phaseText(week)}` : 'ימי פתיחה, לפני שבוע 1';
  return `<header class="hero"><div class="scene" id="scene" data-keep></div><div class="hero-in wrap">
    <p class="hero-date">${esc(fmtLong(now))}</p><h1 class="big">${big}</h1>${when(sub, () => `<p class="hero-sub">${esc(sub)}</p>`)}</div></header>`;
}
const phaseText = w => (w.deload ? 'שבוע קל' : w.ph === 'taper' ? 'הורדת עומסים' : `שלב ה${PHASES[w.ph].name}`);

export function todayView(ctx) {
  const { plan, state } = ctx;
  if (plan.toGib < 0) return `<div class="view" data-key="v-today">${hero(ctx)}<main class="wrap stack">${afterCard(ctx)}</main></div>`;
  return `<div class="view" data-key="v-today">${hero(ctx)}<main class="wrap stack home">
    <div class="col">${notSaved(ctx)}${painBanner(ctx)}${tightCard(ctx)}${dayCards(ctx)}${missedCard(ctx)}${feedbackCard(ctx)}${testCard(ctx)}${plan.toGib <= 10 ? gearCard(state, ctx.unit) : ''}</div>
    <div class="col">${weekStrip(ctx)}${waterCard(ctx)}${tomorrowCard(ctx)}${installCard(ctx)}</div></main></div>`;
}

/* ---------- today's training ---------- */

function dayCards(ctx) {
  const { day } = ctx;
  if (!day) return '';
  const list = training(day);
  if (!list.length) {
    const s = day.s[0];
    if (s.k === 'gib') return `<section class="card day-card gib" data-key="gib">${tile('gib', 'lg')}<h2>${esc(s.t)}</h2><p>${tx(s.d)}</p></section>`;
    return `<section class="card day-card calm" data-key="rest"><div class="dc-h">${tile('rest', 'lg')}<div><h2>${s.fixed ? tx(s.t) : 'היום נחים'}</h2><p>${tx(s.d)}</p></div></div></section>`;
  }
  const open = list.filter(s => !sessionState(s));
  if (!open.length) return doneCard(ctx, list);
  const main = mainSession(open);
  const others = list.filter(s => s !== main);
  // The group trains without the app: get ready here before it, and mark it done after it.
  const group = main.k === 'group';
  const over = group && ctx.nowMin >= ctx.list.at + main.min;
  // Distance and pace are worth big numbers. For the rest, the length next to the hour is enough.
  const big = main.km || main.m || main.climbs || main.kg;
  const data = { wk: main.wk, sk: main.key };
  const next = over ? btn('סיימתי את האימון', 'done', { cls: 'cta', ic: 'check', data: { ...data, fin: 1 } })
    : !ctx.prep.ready ? btn('לצ\'קליסט לפני אימון', 'go', { cls: 'cta', data: { to: 'prep' } })
      : group ? btn('לסמן שבוצע', 'done', { cls: 'cta calm', data: { ...data, fin: 1 } })
        : btn('יוצאים לאימון', 'start', { cls: 'cta', data });
  return `<section class="card day-card" data-key="day">
    <div class="dc-h">${tile(main.k, 'lg')}<div><h2>${tx(main.t)}</h2>
      <button type="button" class="time-btn" data-act="sheet" data-name="hour">${icon('clock')}<span>היום ב-${esc(ctx.hour)}${big ? '' : `, ${main.min} דק'`}</span>${icon('pencil', 'sm')}</button></div></div>
    ${when(big, () => factList(facts(main)))}
    <p class="desc">${tx(main.d)}</p>
    ${over ? '' : prepStrip(ctx)}
    <div class="btns">${next}${btn('פרטים', 'sheet', { cls: 'quiet', data: { name: 'session', ...data } })}</div>
    ${when(others.length, () => `<div class="also"><h3>ועוד היום</h3>${map(others, sessionRow)}</div>`)}
  </section>`;
}

function doneCard(ctx, list) {
  const did = list.filter(s => s.done);
  return `<section class="card day-card finished" data-key="day-done"><div class="dc-h"><span class="tile lg ok">${icon(did.length ? 'check' : 'rest')}</span><div><h2>${did.length ? 'סיימת להיום' : 'היום נחים'}</h2>
    <p>${did.length ? 'לשתות, לאכול ולישון טוב. שם הגוף מתחזק.' : 'גם לדלג כשצריך זה חלק מהתוכנית.'}</p></div></div><div class="also">${map(list, sessionRow)}</div></section>`;
}

export const sessionRow = s => `<button type="button" class="srow ${sessionState(s)}" data-key="s-${esc(s.key)}" data-act="sheet" data-name="session" data-wk="${esc(s.wk)}" data-sk="${esc(s.key)}">${tile(s.k)}<span class="srow-t"><b>${tx(s.t)}</b><small>${tx(s.d)}</small></span>${stateTag(s) || icon('next', 'chev')}</button>`;

// Where the checklist stands, and the next thing to do, which can be ticked right here.
function prepStrip({ list, prep, checks }) {
  if (!list) return '';
  const next = prep.next;
  return `<div class="strip" data-key="strip"><button type="button" class="strip-h" data-act="go" data-to="prep"><b>לפני האימון</b><span>${prep.done} מתוך ${prep.total}</span></button>
    <div class="pips" aria-hidden="true">${map(list.items, i => `<i class="${checks[i.id] ? 'on' : ''}"></i>`)}</div>
    ${next ? `<button type="button" class="strip-n" data-act="check" data-id="${next.id}"><span class="box">${icon('check')}</span><span><b>${tx(next.t)}</b><small>${tx(next.when)}</small></span></button>`
      : `<p class="strip-ok">${icon('check')}הכול מוכן. אפשר לצאת.</p>`}</div>`;
}

/* ---------- things that need attention ---------- */

const notSaved = ({ canSave }) => when(!canSave, () => `<section class="card note bad" data-key="not-saved">${icon('alert')}<div><b>הנתונים לא נשמרים</b><p>הדפדפן חוסם שמירה, אז הכול יימחק כשהדף ייסגר. לפתוח בחלון רגיל ולא פרטי, או להעתיק גיבוי.</p>${btn('להעתיק גיבוי', 'backup-copy', { cls: 'small' })}</div></section>`);

// Only until the plan is well under way: after that it is too late to be useful every day.
const tightCard = ({ plan, week }) => when(plan.tight && plan.toGib > 0 && (!week || week.w < 2), () => `<section class="card note bad" data-key="tight">${icon('alert')}<div><b>התאריך קרוב מדי</b><p>${tx(tightText(plan))}</p>${btn('לשנות תאריך או מרחק', 'edit', { cls: 'small' })}</div></section>`);

const painBanner = ({ week, state }) => when(week && state.pain[week.iso], () => `<section class="card note bad" data-key="pain">${icon('alert')}<div><b>דיווחת על כאב</b><p>ריצות, דיונות וסחיבות מושהות עד סוף השבוע. אם הכאב חוזר או לא עובר, צריך להיבדק אצל רופא.</p>${btn('הכאב עבר', 'pain-over', { cls: 'small' })}</div></section>`);

function missedCard({ plan, week, moveFor }) {
  if (plan.toGib <= 2) return '';
  const s = week?.days.flatMap(d => d.s).find(x => x.missed && x.k !== 'group');
  if (!s) return '';
  const best = moveFor(s).find(o => o.best);
  return `<section class="card note" data-key="missed-${esc(s.key)}">${tile(s.k)}<div><b>${tx(s.t)} מיום ${DAY_NAMES[parse(s.date).getDay()]} לא סומן</b>
    <div class="btns wrap-b">${best ? btn(best.iso === plan.today ? 'להעביר להיום' : `להעביר ליום ${DAY_NAMES[best.dow]}`, 'move', { cls: 'small solid', data: { wk: s.wk, sk: s.key, day: best.i } }) : ''}${btn('עשיתי', 'done', { cls: 'small', data: { wk: s.wk, sk: s.key } })}${btn('לדלג', 'skip', { cls: 'small', data: { wk: s.wk, sk: s.key } })}</div></div></section>`;
}

const FEEDBACK = [['easy', 'קל מדי'], ['ok', 'בדיוק'], ['hard', 'קשה מדי'], ['pain', 'היה כאב']];
export const feedbackButtons = (wk, value) => `<div class="fb" role="group" aria-label="איך היה השבוע">${map(FEEDBACK, ([v, t]) => `<button type="button" class="${v}" aria-pressed="${value === v}" data-act="fb" data-wk="${wk}" data-v="${v}">${t}</button>`)}</div>`;

// Shown on the last day of the week and on the first two days of the next one, until answered.
function feedbackCard({ plan, week, day, state }) {
  if (!week || !day || plan.toGib <= 2) return '';
  const w = day.dow === 6 ? week : day.dow <= 1 ? plan.weeks[plan.weeks.indexOf(week) - 1] : null;
  if (!w || w.w >= plan.N - 1 || !w.days.some(d => training(d).length) || (state.fb[w.iso] && !(day.dow === 6 && w === week))) return '';
  return `<section class="card" data-key="fb"><h2 class="h">${w === week ? 'איך היה השבוע?' : 'איך היה השבוע שעבר?'}</h2><p class="desc">לפי התשובה משתנה העומס בהמשך.</p>${feedbackButtons(w.iso, state.fb[w.iso])}</section>`;
}

const testCard = ({ week, day, state, unit }) => when(!unit.race && week?.deload && day.dow >= 4 && !state.tests.some(t => t.date >= week.iso), () =>
  `<section class="card note" data-key="test"><span class="tile k-run">${icon('timer')}</span><div><b>השבוע קל, זמן טוב למבדק</b><p>2 ק"מ, מתח ושכיבות סמיכה. התוכנית תתעדכן לפי התוצאות.</p>${btn('לרשום מבדק', 'sheet', { cls: 'small solid', data: { name: 'test' } })}</div></section>`);

export const gearCard = (state, unit) => {
  const items = gearFor(state.inp);
  const n = items.filter(i => state.gear[i.id]).length;
  return `<button type="button" class="card note as-btn" data-key="gear" data-act="sheet" data-name="gear">${tile('carry')}<span><b>לארוז ${unit.race ? 'למרוץ' : 'לגיבוש'}</b><small>${n} מתוך ${items.length} ארוזים</small></span>${icon('next', 'chev')}</button>`;
};

const installCard = ({ canInstall, state }) => when(canInstall && !state.seenInstall && Object.keys(state.done).length, () =>
  `<section class="card note" data-key="install"><span class="tile k-run">${icon('phone')}</span><div><b>להוסיף למסך הבית</b><p>נפתח כמו אפליקציה, עובד גם בלי אינטרנט, והנתונים נשמרים טוב יותר.</p><div class="btns wrap-b">${btn('איך מוסיפים', 'install', { cls: 'small solid' })}${btn('לא עכשיו', 'install-later', { cls: 'small' })}</div></div></section>`);

/* ---------- week, water, tomorrow ---------- */

function weekStrip({ week, plan }) {
  if (!week) return '';
  return `<section class="card" data-key="week"><div class="card-h"><h2 class="h">השבוע</h2><button type="button" class="link" data-act="go" data-to="plan">לתוכנית המלאה</button></div>
    <div class="ws">${map(week.days, d => {
      const t = training(d);
      const all = t.length && t.every(s => s.done);
      return `<button type="button" class="wd ${d.iso === plan.today ? 'now' : ''} ${d.out ? 'out' : ''}" data-act="open-day" data-iso="${d.iso}"${d.out ? ' disabled' : ''} aria-label="יום ${DAY_NAMES[d.dow]}, ${esc(t.map(s => s.t).join(', ') || d.s[0]?.t || '')}">
        <small>${DAY_SHORT[d.dow]}</small><b>${parse(d.iso).getDate()}</b><span class="dots">${all ? icon('check') : map(t.slice(0, 4), s => `<i class="k-${s.k} ${sessionState(s)}"></i>`)}</span></button>`;
    })}</div></section>`;
}

function waterCard({ water, waterGoal, canUndoWater }) {
  const p = water / waterGoal;
  return `<section class="card water" data-key="water" style="--p:${Math.min(1, p).toFixed(3)}">${tank(p)}<div class="water-in"><div class="card-h"><h2 class="h">מים היום</h2><button type="button" class="icon-btn" data-act="sheet" data-name="water" aria-label="כמה לשתות ולמה">${icon('info')}</button></div>
    <p class="water-n"><b>${+(water / 1000).toFixed(2)}</b><span>מתוך ${ml(waterGoal)}</span></p>
    <div class="water-b"><button type="button" data-act="drink" data-ml="${CUP}">${icon('glass')}<span>${tx(`+${CUP}`)}</span><small>כוס</small></button><button type="button" data-act="drink" data-ml="${BOTTLE}">${icon('drop')}<span>${tx(`+${BOTTLE}`)}</span><small>בקבוק</small></button>
    <button type="button" class="undo" data-act="undrink" aria-label="ביטול הרישום האחרון"${canUndoWater ? '' : ' disabled'}>${icon('undo')}</button></div></div></section>`;
}

function tomorrowCard({ tomorrow, tomorrowHour }) {
  if (!tomorrow || tomorrow.out) return '';
  const t = training(tomorrow);
  const s = t.length ? mainSession(t) : tomorrow.s[0];
  if (!s) return '';
  const more = t.length > 1 ? `, ועוד ${count(t.length - 1, 'אימון אחד', 'אימונים')}` : '';
  return `<button type="button" class="card note as-btn" data-key="tomorrow" data-act="open-day" data-iso="${tomorrow.iso}">${tile(s.k)}<span><b>מחר: ${tx(s.t)}</b><small>${tx(isTraining(s) ? `ב-${tomorrowHour}${more}. ${tomorrowTip(tomorrowHour)}` : s.d)}</small></span>${icon('next', 'chev')}</button>`;
}
const tomorrowTip = hour => (hour < '09:30' ? 'ארוחת ערב טובה הערב ולישון מוקדם.' : `ארוחה מלאה עד ${hm(+hour.slice(0, 2) * 60 + +hour.slice(3) - 180)}.`);

const afterCard = ({ unit }) => `<section class="card day-card finished"><div class="dc-h"><span class="tile lg ok">${icon('check')}</span><div><h2>${unit.race ? 'המרוץ מאחוריך' : 'הגיבוש מאחוריך'}</h2><p>${unit.race ? 'עכשיו לנוח. שבוע בלי ריצה, ואז לחזור לאט, כי הגוף עוד מתאושש גם כשהרגליים כבר לא כואבות.' : 'עכשיו לנוח, לפחות שבוע, לפני שחוזרים לעומס.'}</p></div></div>
  <div class="btns">${btn('לבנות תוכנית חדשה', 'new-plan', { cls: 'cta' })}</div></section>
  ${unit.race ? '' : `<section class="card note" data-key="ultra">${tile('run')}<div><b>כבר קיבלת שיבוץ ומשעמם לך?</b><p>יש תוכנית נפרדת לאולטרה מרתון, מ-50 עד 160 ק"מ. מה שכבר עשית נשאר שמור.</p>${btn('להתאמן לאולטרה', 'to-ultra', { cls: 'small solid' })}</div></section>`}`;
