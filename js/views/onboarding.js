// First setup: one question at a time, then the plan appears.
import { esc, map, tx } from '../html.js';
import { icon } from '../icons.js';
import { fmtShort } from '../dates.js';
import { unitOf } from '../units.js';
import { bodyFields, dateField, dateOk, groupField, levelFields, restField, unitField } from './fields.js';

export const STEPS = [
  null,
  { t: 'לאיזה גיבוש?', d: 'הדגשים בתוכנית משתנים לפי הסוג. אפשר לשנות אחר כך.', body: unitField, ok: d => !!d.unit },
  { t: 'מתי הגיבוש?', d: 'התוכנית נבנית אחורה מהיום הזה, כדי להגיע אליו חזקים ורעננים.', body: dateField, ok: d => dateOk(d.date) },
  { t: 'איך נראה השבוע שלך?', d: 'התוכנית ממלאת את מה שמסביב לכושר הקרבי, לא מחליפה אותו.', body: d => groupField(d) + restField(d), ok: () => true },
  { t: 'איפה מתחילים?', d: 'תשובה כנה עדיפה על תשובה מרשימה. ככה לא נפצעים בשבוע הראשון.', body: levelFields, ok: () => true },
  { t: 'לפני כל אימון', d: 'כמה לשתות ומתי לאכול תלוי במשקל ובשעה. נחשב את זה בשבילך.', body: bodyFields, ok: () => true },
];
const LAST = STEPS.length - 1;

export function onboardingView({ draft, step, homeFirst }) {
  if (!step) {
    return `<div class="view ob ob0" data-key="ob0"><div class="scene" id="scene" data-keep data-demo="1" data-foot="148"></div>
      <div class="ob0-in"><h1>מתכוננים לגיבוש</h1>
      <p>תוכנית אישית מסביב לכושר הקרבי שלך: ריצות, חיזוקים, דיונות ושחייה. עם צ'קליסט לפני כל אימון, עד יום הגיבוש.</p></div>
      <div class="ob0-go"><button type="button" class="btn cta" data-act="ob-next"><span>לבנות תוכנית</span></button><button type="button" class="link on-sand" data-act="sheet" data-name="${homeFirst ? 'install' : 'restore'}">${homeFirst ? 'באייפון: קודם להוסיף למסך הבית' : 'יש לי גיבוי'}</button>${homeFirst ? '<button type="button" class="link on-sand" data-act="sheet" data-name="restore">יש לי גיבוי</button>' : ''}</div></div>`;
  }
  const s = STEPS[step];
  const ok = s.ok(draft);
  return `<div class="view ob" data-key="ob${step}">
    <header class="ob-h"><button type="button" class="icon-btn" data-act="ob-back" aria-label="חזרה">${icon('back')}</button>
      <div class="ob-dots" role="img" aria-label="שלב ${step} מתוך ${LAST}">${map(STEPS.slice(1), (_, i) => `<i class="${i + 1 < step ? 'was' : i + 1 === step ? 'is' : ''}"></i>`)}</div></header>
    <div class="ob-b"><h1>${esc(s.t)}</h1><p class="lead">${esc(s.d)}</p>${s.body(draft)}</div>
    <footer class="ob-f"><button type="button" class="btn cta" data-act="ob-next"${ok ? '' : ' disabled'}><span>${step === LAST ? 'לבנות את התוכנית' : 'המשך'}</span></button></footer></div>`;
}

export function revealView({ plan, state }) {
  const u = unitOf(state.inp);
  const n = plan.toGib;
  const nums = [[plan.N > 1 ? plan.N : n, plan.N > 1 ? 'שבועות' : 'ימים'], [Math.round(plan.tot.km), 'ק"מ ריצה'], [plan.tot.sessions, 'אימונים אישיים']];
  return `<div class="view ob0 reveal" data-key="reveal"><div class="scene" id="scene" data-keep data-draw="1" data-foot="122"></div>
    <div class="ob0-in"><h1>זו הדיונה שלך</h1><p>${tx(plan.short
      ? 'הגיבוש קרוב, אז לא בונים כושר חדש. שומרים על מה שיש ומגיעים רעננים.'
      : `כל שיא בה הוא שבוע קשה, כל עמק הוא שבוע קל. בסוף יורדים בעומס ומגיעים רעננים לגיבוש ${u.name} ב-${fmtShort(plan.gib)}.`)}</p>
      <dl class="rv">${map(nums, ([v, t]) => `<div><dd data-count="${v}">${v}</dd><dt>${esc(t)}</dt></div>`)}</dl></div>
    <div class="ob0-go"><button type="button" class="btn cta" data-act="ob-done"><span>ליום הראשון</span></button></div></div>`;
}
