// Personal details and settings.
import { esc, map, tx, when } from '../html.js';
import { icon } from '../icons.js';
import { DAY_SHORT, fmtShort, mmss, parse } from '../dates.js';
import { usesSwim } from './fields.js';
import { btn } from './parts.js';

const SWIM = { none: 'כמעט לא שוחה', basic: 'בסיסי', strong: '1 ק"מ ברצף' };

const line = (label, value) => `<div><dt>${esc(label)}</dt><dd>${tx(value)}</dd></div>`;
const action = (ic, title, sub, act, data = {}) => `<button type="button" class="act" data-act="${act}"${map(Object.entries(data), ([k, v]) => ` data-${k}="${esc(v)}"`)}><span class="act-i">${icon(ic)}</span><span><b>${esc(title)}</b><small>${tx(sub)}</small></span>${icon('next', 'chev')}</button>`;

export function meView(ctx) {
  const { state, unit, embedded, canInstall } = ctx;
  const i = state.inp;
  return `<div class="view" data-key="v-me"><main class="wrap stack pg">
    <header class="pl-h"><h1>הפרטים שלי</h1></header>
    <section class="card"><dl class="me-l">
      ${line(unit.race ? 'מרוץ' : 'גיבוש', unit.name)}${line('תאריך', fmtShort(parse(i.date)) + '/' + i.date.slice(0, 4))}
      ${unit.race ? `${line('הריצה הכי ארוכה בהתחלה', `${i.longest} ק"מ`)}${line('ימי ריצה בשבוע', i.rdays)}${line('יציאה לריצה הארוכה', i.lhour)}${line('מנוחה', i.rest === 5 ? 'שישי' : 'שבת')}${line('2 ק"מ', i.run ? mmss(i.run) : 'לא נמדד')}` : `${line('כושר קרבי', i.group.length ? `${i.group.map(d => DAY_SHORT[d]).join(' ')} ב-${i.ghour}` : 'אין קבוצה')}
      ${line('דיונות בקבוצה', i.gdunes === 'yes' ? 'כן' : 'לא')}${line('מנוחה', i.rest === 5 ? 'שישי' : 'שבת')}
      ${line('2 ק"מ', i.run ? mmss(i.run) : 'לא נמדד')}${line('מתח', i.pull)}${line('שכיבות סמיכה', i.push)}${when(usesSwim(i), () => line('שחייה', SWIM[i.swim]))}`}
      ${line('משקל', `${i.kg} ק"ג`)}${line('שעת אימון רגילה', i.hour)}</dl>
      ${btn('עריכה', 'edit', { cls: 'solid', ic: 'pencil' })}<p class="fine">שינוי מעדכן את התוכנית מהשבוע הזה והלאה. מה שכבר עשית נשמר.</p></section>
    <section class="card acts">
      ${embedded ? '' : action('bell', 'תזכורות ביומן הטלפון', 'כל האימונים נכנסים ליומן, עם תזכורת לאכול ולשתות לפני', 'calendar')}
      ${action('carry', unit.race ? 'רשימת ציוד למרוץ' : 'רשימת ציוד לגיבוש', 'מה לארוז, עם סימון', 'sheet', { name: 'gear' })}
      ${action('drop', 'כמה מים לשתות', 'לפני, בזמן ואחרי, לפי המשקל שלך', 'sheet', { name: 'water' })}
      ${canInstall ? action('phone', 'להוסיף למסך הבית', 'נפתח כמו אפליקציה, גם בלי אינטרנט', 'install') : ''}
      ${action('download', 'גיבוי ושחזור', 'הנתונים נשמרים רק במכשיר הזה', 'sheet', { name: 'backup' })}</section>
    <section class="card"><h2 class="h">מראה</h2><div class="seg" role="radiogroup" aria-label="מראה">${map([['auto', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']], ([v, t]) => `<button type="button" role="radio" aria-checked="${state.theme === v}" data-act="theme" data-v="${v}">${t}</button>`)}</div></section>
    <p class="fine">האפליקציה עצמאית ואינה קשורה לצה"ל. התוכנית נבנית לפי כללי אימון קבועים ואינה תחליף לרופא או למאמן.</p>
    <button type="button" class="link bad" data-act="sheet" data-name="reset">למחוק הכול ולהתחיל מחדש</button></main></div>`;
}
