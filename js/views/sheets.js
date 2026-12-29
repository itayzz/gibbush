// Bottom sheets: details, quick edits and questions. One <dialog> shows them all.
import { esc, map, tx, when } from '../html.js';
import { icon } from '../icons.js';
import { DAY_NAMES, fmtLong, fmtShort, parse } from '../dates.js';
import { AFTER, MAX_PER_HOUR, ml, waterPlan } from '../checklist.js';
import { findSession, moveOptions } from '../schedule.js';
import { gearFor } from '../gear.js';
import { isUltra } from '../units.js';
import { btn, exercises, factList, facts, sheetHead, stateTag, tile } from './parts.js';
import { bodyFields, dateField, dateOk, distField, groupField, levelFields, restField, testFields, ultraLevel, ultraWeek, unitField } from './fields.js';

const PLAYABLE = new Set(['run', 'swim', 'str', 'crawl', 'dune', 'carry']);
const ref = s => ({ wk: s.wk, sk: s.key });

export const sheets = {
  session({ plan, day, prep }, { wk, sk }) {
    const s = findSession(plan, wk, sk);
    if (!s) return '';
    const date = parse(s.date);
    const isToday = s.date === plan.today;
    const thisWeek = plan.week?.iso === wk;
    const open = !s.done && !s.skipped;
    const canMove = open && !s.held && s.k !== 'group' && plan.weeks.find(w => w.iso === wk).days[6].iso >= plan.today;
    const play = open && !s.held && isToday && PLAYABLE.has(s.k);
    return `${sheetHead(s.t, isToday ? 'היום' : fmtLong(date), tile(s.k, 'lg'))}${stateTag(s)}
      ${factList(facts(s))}${when(s.d && !s.ex, () => `<p class="desc">${tx(s.d)}</p>`)}
      ${when(s.held, () => '<p class="warn">האימון מושהה כי דיווחת השבוע על כאב.</p>')}
      ${when(s.ex, () => exercises(s.ex))}
      <div class="btns col-b">
        ${when(play, () => (prep.ready ? btn('להתחיל אימון', 'start', { cls: 'cta', ic: 'play', data: ref(s) }) : btn('לצ\'קליסט לפני אימון', 'prep', { cls: 'cta', data: ref(s) })))}
        ${when(open && !s.held && (thisWeek || s.date < plan.today) && !(s.k === 'group' && s.date > plan.today), () => btn('לסמן שבוצע', 'done', { cls: play ? '' : 'solid', ic: 'check', data: ref(s) }))}
        ${when(canMove, () => btn('להעביר ליום אחר', 'sheet', { ic: 'calendar', data: { name: 'move', ...ref(s) } }))}
        ${when(open && !s.held && s.date <= plan.today, () => btn(s.k === 'group' ? 'לא היה אימון' : 'לדלג הפעם', 'skip', { ic: 'skip', data: ref(s) }))}
        ${when(!open, () => btn(s.done ? 'ביטול הסימון' : 'ביטול הדילוג', 'reopen', { ic: 'undo', data: ref(s) }))}
      </div>${when(s.date === day?.iso && s.k === 'group' && open, () => '<p class="fine">את האימון עצמו מעביר המאמן. כאן מתכוננים אליו ומסמנים שבוצע.</p>')}`;
  },

  move({ plan, state }, { wk, sk }) {
    const s = findSession(plan, wk, sk);
    if (!s) return '';
    const list = moveOptions(plan, state, s);
    return `${sheetHead('להעביר ליום אחר', s.t)}${list.length ? `<div class="mv">${map(list, o => {
      const has = o.s.map(x => x.t).join(', ');
      return `<button type="button" class="srow" data-act="move" data-wk="${esc(wk)}" data-sk="${esc(sk)}" data-day="${o.i}"><span class="mv-d"><b>${DAY_NAMES[o.dow]}</b><small>${fmtShort(parse(o.iso))}</small></span><span class="srow-t"><small>${o.rest ? 'יום המנוחה שלך' : has ? tx(has) : 'פנוי'}</small></span>${o.best ? '<span class="tag done">מומלץ</span>' : icon('next', 'chev')}</button>`;
    })}</div>` : '<p class="desc">לא נשארו השבוע ימים מתאימים. אפשר לדלג, אימון אחד לא משנה את התמונה.</p>'}`;
  },

  hour({ hour, day }) {
    return `${sheetHead('מתי האימון היום?', day?.g ? 'שעת האימון של הקבוצה' : 'השעות של האוכל והמים יתעדכנו')}
      <form data-form="hour"><input type="time" class="inp big" id="sh-hour" name="hour" value="${esc(hour)}" required aria-label="שעת האימון">
      <div class="btns col-b">${btn('שמירה', 'none', { cls: 'cta', type: 'submit' })}</div></form>`;
  },

  // Shown when starting with open items: what is missing and what can still be done about it.
  missing({ prep, list }) {
    const s = list.main;
    const blocked = prep.blocked.length > 0;
    return `${sheetHead('מה עוד חסר', blocked ? 'בלי סעיפי החובה לא מתחילים' : 'אפשר עוד לתקן')}
      <ul class="miss">${map(prep.open, i => `<li class="${i.level}"><button type="button" class="miss-b" data-act="check" data-id="${i.id}" aria-label="לסמן: ${esc(i.t)}"><span class="box">${icon('check')}</span></button><div><b>${tx(i.t)}${i.level === 'must' ? ' <em>חובה</em>' : ''}</b><p>${tx(i.fix)}</p></div></li>`)}</ul>
      <div class="btns col-b">${blocked ? '' : btn(s.k === 'group' ? 'לצאת בכל זאת' : 'להתחיל בכל זאת', s.k === 'group' ? 'off' : 'start', { cls: 'solid', data: ref(s) })}${btn('חזרה לצ\'קליסט', 'close', {})}</div>`;
  },

  pain() {
    return `${sheetHead('מה לא בסדר?')}
      <div class="mv"><button type="button" class="srow" data-act="pain"><span class="tile k-gib">${icon('alert')}</span><span class="srow-t"><b>כואב לי</b><small>ריצות, דיונות וסחיבות ייעצרו עד סוף השבוע, והשבוע הבא יהיה קל יותר</small></span></button>
      <button type="button" class="srow" data-act="sick"><span class="tile k-rest">${icon('bed')}</span><span class="srow-t"><b>חום, מחלה או הקאות</b><small>מדלגים על היום. חוזרים אחרי 24 שעות בלי חום ובלי תרופות להורדת חום</small></span></button></div>
      <p class="warn">כאב בחזה, קוצר נשימה חריג, עילפון או בלבול: להתקשר עכשיו 101.</p>`;
  },

  finish({ plan }, { wk, sk, km, sec }) {
    const s = findSession(plan, wk, sk);
    if (!s) return '';
    return `${sheetHead('כמה יצא?', s.t)}<form data-form="finish" data-wk="${esc(wk)}" data-sk="${esc(sk)}">
      <label class="big-n"><input type="number" inputmode="decimal" id="sh-km" name="km" min="0" max="200" step="0.1" value="${esc(km)}" required><span>ק"מ</span></label>
      <p class="hint">זמן: ${Math.floor(sec / 60)} דקות</p>
      <div class="btns col-b">${btn('שמירה', 'none', { cls: 'cta', type: 'submit' })}</div></form>`;
  },

  finished({ plan }, { wk, sk }) {
    const s = findSession(plan, wk, sk);
    return `<div class="fin"><span class="tile lg ok">${icon('check')}</span><h2>סיימת</h2><p>${s ? tx(s.t) : ''}</p></div>
      <section class="note-b"><b>עכשיו</b><p>${tx(AFTER)}</p></section>
      <div class="btns col-b">${btn('סגירה', 'close', { cls: 'cta' })}</div>`;
  },

  leave() {
    return `${sheetHead('לצאת מהאימון?')}<div class="btns col-b">${btn('להמשיך באימון', 'close', { cls: 'cta' })}${btn('לסיים ולסמן שבוצע', 'finish', { ic: 'check' })}${btn('לצאת בלי לשמור', 'abandon', { cls: 'bad' })}</div>`;
  },

  test({ ui, state }) {
    const race = isUltra(state.inp);
    return `${sheetHead('מבדק חדש', 'אחרי חימום טוב, כשאין כאב')}${testFields(ui.form, race)}<div class="btns col-b">${btn('שמירה', 'save-test', { cls: 'cta' })}</div>
      <p class="fine">${race ? '' : 'מתח ושכיבות סמיכה: ברצף, עד שהצורה נשברת. '}הריצה במסלול שטוח ומדוד.</p>`;
  },

  gear({ state }) {
    const items = gearFor(state.inp);
    const race = isUltra(state.inp);
    const groups = [...new Set(items.map(i => i.g))];
    return `${sheetHead(race ? 'לארוז למרוץ' : 'לארוז לגיבוש', race ? 'רשימה כללית. ציוד החובה של המרוץ קובע.' : 'רשימה כללית. מה שכתוב בזימון קובע.')}${map(groups, g => `<h3 class="gr">${esc(g)}</h3><div class="gear">${map(items.filter(i => i.g === g), i =>
      `<button type="button" role="checkbox" aria-checked="${!!state.gear[i.id]}" class="${state.gear[i.id] ? 'on' : ''}" data-act="gear" data-id="${i.id}"><span class="box">${icon('check')}</span><span>${tx(i.t)}</span></button>`)}</div>`)}`;
  },

  water({ state, dayMinutes, hot }) {
    const { kg } = state.inp;
    const w = waterPlan(kg, dayMinutes || 60, hot);
    const rows = [
      ['ביום שלם', ml(waterPlan(kg, dayMinutes, hot).day), dayMinutes ? `כולל האימון של היום, לפי ${kg} ק"ג.` : `ביום מנוחה, לפי ${kg} ק"ג. ביום אימון יותר.`],
      ['לפני אימון', ml(w.before), 'שעתיים עד ארבע שעות לפני, בלגימות. ועוד כוס 20 דקות לפני.'],
      ['בזמן אימון', `${w.perHour} מ"ל בשעה`, 'כוס כל 15 עד 20 דקות. מעל שעה או בחום, גם משהו מלוח.'],
      ['אחרי', 'בערך חצי ליטר', 'בשעה הראשונה, ואז להמשיך לשתות עם האוכל.'],
    ];
    return `${sheetHead('כמה לשתות')}<dl class="wt">${map(rows, ([a, b, c]) => `<div><dt>${esc(a)}</dt><dd><b>${tx(b)}</b><span>${tx(c)}</span></dd></div>`)}</dl>
      <p class="warn">${icon('alert')}<span>לא יותר מ${MAX_PER_HOUR === 1000 ? 'ליטר' : ml(MAX_PER_HOUR)} בשעה. הרבה מים מהר מדי מדללים את המלח בדם, וזה מסוכן. כאב ראש, בחילה ובלבול אחרי שתייה מרובה: לעצור ולהתקשר 101.</span></p>
      <p class="fine">הכמויות הן הערכה לפי המלצות של איגודי רפואת ספורט. שתן צהוב בהיר הוא סימן טוב. עם מחלת כליות, לב או תרופה קבועה, לשאול רופא.</p>`;
  },

  edit({ ui }) {
    const f = { ...ui.form, noSkip: false };
    const fields = isUltra(f) ? distField(f) + ultraLevel(f) + dateField(f) + ultraWeek(f) : dateField(f) + groupField(f) + restField(f) + levelFields(f);
    return `${sheetHead(ui.sheet?.data?.fresh ? 'תוכנית לאולטרה מרתון' : 'עריכת הפרטים')}${ui.sheet?.data?.fresh ? '' : unitField(f)}${fields}${bodyFields(f)}
      <div class="btns col-b sticky">${btn(ui.sheet?.data?.fresh ? 'לבנות את התוכנית' : 'לעדכן את התוכנית', 'save-edit', { cls: 'cta', off: !dateOk(f.date) })}</div>`;
  },

  backup({ embedded }) {
    return `${sheetHead('גיבוי ושחזור', 'לפני שמחליפים טלפון או מוחקים את הדפדפן')}
      <div class="btns col-b">${embedded ? '' : btn('לשמור קובץ גיבוי', 'backup-file', { cls: 'solid', ic: 'download' })}${btn('להעתיק גיבוי', 'backup-copy', { cls: embedded ? 'solid' : '', ic: 'upload' })}</div>
      ${restoreForm()}`;
  },
  restore: () => `${sheetHead('שחזור מגיבוי')}${restoreForm()}`,

  // For links opened inside TikTok or Instagram.
  browser({ ios }) {
    const steps = ['ללחוץ על שלוש הנקודות או על כפתור השיתוף, בפינה למעלה', `לבחור ״פתיחה בדפדפן״, ב-${ios ? 'Safari' : 'Chrome'}`, 'להתחיל שם את התוכנית'];
    return `${sheetHead('עדיף לפתוח בדפדפן', 'מה שממלאים כאן נשמר רק בתוך האפליקציה שממנה הגעת, ואפשר לאבד אותו.')}<ol class="steps">${map(steps, s => `<li>${tx(s)}</li>`)}</ol>
      <div class="btns col-b">${btn('להעתיק את הקישור', 'copy-link', { cls: 'cta' })}${btn('להמשיך כאן בכל זאת', 'stay-here', {})}</div>`;
  },

  install({ ios }) {
    const steps = ios
      ? ['לפתוח את האתר בספארי', 'ללחוץ על כפתור השיתוף, הריבוע עם החץ למעלה', 'לבחור ״הוספה למסך הבית״']
      : ['לפתוח את תפריט הדפדפן, שלוש הנקודות', 'לבחור ״הוספה למסך הבית״ או ״התקנת האפליקציה״', 'לאשר'];
    return `${sheetHead('להוסיף למסך הבית', ios ? 'כדאי לפני שממלאים פרטים: מה שנשמר בספארי לא עובר לאייקון.' : '')}<ol class="steps">${map(steps, s => `<li>${esc(s)}</li>`)}</ol>`;
  },

  reset() {
    return `${sheetHead('למחוק הכול?', 'התוכנית, הסימונים והמבדקים יימחקו מהמכשיר, ואי אפשר לשחזר בלי גיבוי.')}<div class="btns col-b">${btn('למחוק ולהתחיל מחדש', 'reset', { cls: 'cta', ic: 'trash' })}${btn('ביטול', 'close', {})}</div>`;
  },
};

const restoreForm = () => `<form data-form="restore" class="fld"><div class="fld-h"><label for="sh-restore">שחזור</label></div><textarea class="inp" id="sh-restore" name="text" rows="3" placeholder="להדביק כאן את הגיבוי" dir="ltr"></textarea>
  <label class="btn file"><input type="file" accept="application/json,.json" data-file="restore">${icon('upload')}<span>לבחור קובץ</span></label><p class="hint bad" id="restore-msg" role="status"></p><div class="btns col-b">${btn('לשחזר', 'none', { type: 'submit' })}</div></form>`;
