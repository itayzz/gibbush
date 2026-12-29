// The pre-workout checklist. Fixed rules, no AI and no DOM.
// Where the numbers come from is written in CLAUDE.md, under "מקורות".
import { hm } from './dates.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const to = (x, step) => Math.round(x / step) * step;

export const CUP = 200;
export const BOTTLE = 500;
// More than about a litre an hour is faster than the kidneys can clear, and that is dangerous.
export const MAX_PER_HOUR = 1000;

// All amounts in ml. `minutes` is the training time that day.
export function waterPlan(kg, minutes, hot, early = false) {
  const perHour = hot ? 800 : 600;
  const before = early ? clamp(to(kg * 5, 50), 250, 400) : clamp(to(kg * 7, 50), 300, 700);
  const bottle = minutes >= 45 || (hot && minutes) ? Math.max(500, Math.ceil((perHour * minutes) / 60 / 250) * 250) : 0;
  const day = clamp(to(kg * 30 + (hot ? 500 : 0) + (perHour * minutes) / 60, 250), 1500, 4500);
  return { before, last: 250, perHour, bottle, day };
}

export const ml = x => (x >= 1000 ? `${+(x / 1000).toFixed(2)} ליטר` : `${x} מ"ל`);

const GEAR = {
  run: 'נעלי ריצה, שעון, טלפון טעון',
  swim: 'משקפת שחייה, בגד ים, מגבת',
  str: 'מתקן מתח פנוי, מזרן או דשא',
  dune: 'נעליים וגרביים גבוהים, שעון',
  duneWeighted: 'שק חול של 10 עד 15 ק"ג, סגור היטב, ונעליים',
  carry: 'תיק מהודק שהמשקל בו לא זז, נעליים שכבר הלכת איתן',
  crawl: 'שרוול ארוך, מכנס ארוך, דשא או חול נקי',
  group: 'נעליים, בגד להחלפה, ומה שהמאמן ביקש',
};
const WARMUP = {
  run: '5 דק\' הליכה מהירה וריצה קלה, הנפות רגליים, ומתחילים לאט.',
  swim: 'סיבובי כתפיים ליד המים, ו-100 מ\' קלים לפני שמגבירים.',
  str: '5 דק\' קפיצות קלות וסיבובי מפרקים, ואז סט אחד קל מכל תרגיל.',
  dune: 'הליכה וריצה קלה על מישור, ושתי עליות רגועות בלי משקל.',
  carry: '5 דק\' הליכה בלי התיק, ואז לבדוק שהרצועות צמודות.',
  crawl: '5 דק\' תנועה קלה, סיבובי כתפיים ושורשי כף היד.',
  group: 'להגיע 10 דק\' לפני: ריצה קלה, סיבובי ירכיים וכתפיים.',
};

// The session the checklist is built around: the group if there is one, otherwise the heaviest.
export const mainSession = list => list.find(s => s.k === 'group') || [...list].sort((a, b) => (b.l || 0) - (a.l || 0))[0];

// sessions: today's training. main: the one that is about to start. at: start time in minutes since midnight.
// level: 'must' blocks the start, 'core' matters most, 'prep' is preparation.
export function buildChecklist({ sessions, main = mainSession(sessions), at, kg = 70, hot = false }) {
  const minutes = sessions.reduce((t, s) => t + (s.min || 0), 0);
  // Before about 9:30 a full meal three hours ahead would mean waking up in the middle of the night.
  const early = at < 570;
  const water = waterPlan(kg, minutes, hot, early);
  const sea = sessions.some(s => s.sea);
  const alone = sessions.some(s => s.k === 'dune' || s.k === 'carry' || s.id === 'long');
  const gear = [...new Set(sessions.map(s => (s.k === 'dune' && s.weighted ? GEAR.duneWeighted : GEAR[s.k])))];
  // Hours of running: nobody carries all the water, and food becomes part of the workout.
  const far = main.ultra && main.min >= 90;
  if (far) gear.push(`תיק ריצה או חגורה עם ${ml(Math.min(1500, water.bottle))} מים`, 'משהו מלוח', 'כסף ופלסטרים');
  else if (water.bottle) gear.push(`בקבוק עם ${ml(water.bottle)}`);
  if (alone && main.k !== 'group') gear.push('מישהו יודע איפה אתה ומתי אתה חוזר');

  const items = [
    {
      id: 'sleep', icon: 'bed', level: 'core', t: 'ישנת לפחות 7 שעות', when: 'הלילה', due: 0,
      d: 'בגיל הזה עדיף 8 עד 10.',
      why: 'בשינה הגוף מתקן את השריר ומתחזק. כשישנים מעט, האימון מרגיש קשה יותר והסיכון לפציעה עולה.',
      fix: 'ישנת מעט? לקצר היום בשליש, ולוותר על דיונות ומשקל.',
    },
    early
      ? {
        id: 'meal', icon: 'food', level: 'core', t: 'אכלת משהו קטן', when: `ב-${hm(at - 45)} בערך`, due: at - 45,
        d: 'בננה, 2 עד 3 תמרים או פרוסה עם דבש.',
        why: 'לפני אימון בוקר אין זמן לעכל ארוחה מלאה. ארוחת ערב טובה עושה את רוב העבודה, ומשהו קטן וקל נותן דחיפה.',
        fix: 'לא נכנס כלום בבוקר? 2 תמרים מספיקים. ומחר ארוחת ערב גדולה יותר.',
      }
      : {
        id: 'meal', icon: 'food', level: 'core', t: 'אכלת ארוחה מלאה', when: `עד ${hm(at - 180)}`, due: at - 180,
        d: 'אורז, פסטה או כריך, עם עוף, ביצים או טונה. מעט שומן.',
        why: 'הגוף צריך בערך 3 שעות כדי לעכל ארוחה. קרוב יותר לאימון היא יושבת בבטן, ובלי לאכול בכלל נגמר הדלק באמצע.',
        fix: 'לא אכלת? בננה, 2 עד 3 תמרים או פרוסה עם דבש, ולהתחיל בעוד חצי שעה לפחות.',
      },
    early
      ? {
        id: 'water', icon: 'drop', level: 'core', t: `שתית ${ml(water.before)} מים`, when: 'כשקמים', due: at - 60, ml: water.before, from: at - 120, until: at,
        d: `לפי ${kg} ק"ג, בלגימות ולא בבת אחת.`,
        why: 'אחרי לילה שלם בלי לשתות קמים קצת יבשים. הכמות הזו מספיקה, ולא מרגישים אותה בבטן בזמן האימון.',
        fix: `לא שתית? כוס עכשיו, לאט, ולהתחיל בעוד 20 דקות.`,
      }
      : {
        id: 'water', icon: 'drop', level: 'core', t: `שתית ${ml(water.before)} מים`, when: `בין ${hm(at - 240)} ל-${hm(at - 120)}`, due: at - 120, ml: water.before, from: at - 270, until: at - 45,
        d: `לפי ${kg} ק"ג, בלגימות ולא בבת אחת.`,
        why: '7 מ"ל לכל ק"ג, שעתיים עד ארבע שעות לפני: מספיק זמן לספוג, והעודף יוצא לפני שמתחילים. סימן טוב הוא שתן בצבע צהוב בהיר. 2.5 ליטר זו בערך הכמות של יום שלם, לא של לפני אימון.',
        fix: 'לא שתית? 300 מ"ל עכשיו, לאט, ולהתחיל בעוד 20 דקות. לא משלימים הכול בבת אחת.',
      },
    !early && {
      id: 'last', icon: 'glass', level: 'core', t: `עוד כוס מים, ${ml(water.last)}`, when: `ב-${hm(at - 20)}`, due: at - 20, ml: water.last, from: at - 45, until: at + 5,
      d: 'הכוס האחרונה לפני שמתחילים.',
      why: 'משלימה את מה שהלך מאז, בלי להרגיש מים בבטן בזמן האימון.',
      fix: 'כמה לגימות עכשיו, ולקחת איתך בקבוק.',
    },
    {
      id: 'gear', icon: 'bag', level: 'prep', t: 'הציוד מוכן', when: `עד ${hm(at - 30)}`, due: at - 30,
      list: gear,
      why: far ? `בריצה ארוכה שותים לפי הצמא, בערך ${water.perHour} מ"ל בשעה ואף פעם לא יותר מליטר. מתכננים מראש איפה ממלאים שוב.` : water.bottle ? `בזמן האימון שותים בערך כוס כל 15 עד 20 דקות. לאימון של ${minutes} דקות זה ${ml(water.bottle)}.` : 'לאימון קצר מ-45 דקות לא חייבים לקחת מים, אם שתית לפני.',
      fix: 'חסר משהו? עכשיו הזמן, לא באמצע האימון.',
    },
    far && {
      id: 'fuel', icon: 'food', level: 'core', t: 'אוכל לדרך', when: `עד ${hm(at - 30)}`, due: at - 30,
      d: `${Math.round(main.min / 60 * 30 / 10) * 10} עד ${Math.round(main.min / 60 * 50 / 10) * 10} גרם פחמימות לכל הריצה. בננה או 2 תמרים גדולים הם בערך 30 גרם.`,
      why: 'הגוף שומר דלק לשעה וחצי עד שעתיים. באולטרה אוכלים 30 עד 50 גרם פחמימות בשעה, והבטן צריכה להתאמן על זה כמו הרגליים. מה שלא ניסית באימון לא אוכלים במרוץ.',
      fix: 'אין אוכל לקחת? לקצר היום לשעה וחצי.',
    },
    hot && {
      id: 'heat', icon: 'sun', level: 'core', t: 'חם היום: כובע, קרם הגנה ומים קרים', when: 'לפני שיוצאים', due: at - 25,
      d: at >= 570 && at < 1050 ? 'בשעות האלה חם מדי. עדיף להזיז לפני 9:00 או אחרי 18:00.' : 'להוריד קצב ולשתות כל 15 עד 20 דקות.',
      why: 'סחרחורת, בחילה או בלבול בחום הם סימן לעצור מיד: צל, להרטיב ולקרר, ולהתקשר 101.',
      fix: 'ביום חם לא יוצאים בלי מים וכובע.',
    },
    sea && {
      id: 'sea', icon: 'buoy', level: 'must', t: 'חוף מוכרז, מציל במשמרת, ולא לבד', when: 'לפני שנכנסים', due: at - 15,
      d: 'דגל לבן בתחנת ההצלה. אדום או שחור: לא נכנסים.',
      why: 'גם שחיין חזק נתקע בזרם. מציל וחבר לידך הם ההבדל.',
      fix: 'אין מציל או חבר? עוברים לבריכה.',
    },
    {
      id: 'body', icon: 'heart', level: 'must', t: 'אין כאב, חום או מחלה', when: 'ממש לפני', due: at - 12,
      d: 'כאב חד, או כאב שמתגבר בתנועה: לא מתאמנים עליו.',
      why: (main.ultra ? 'לא לוקחים איבופרופן ודומיו לפני ריצה ארוכה או תוך כדי: הם מסתירים כאב ומעמיסים על הכליות. ' : '') + 'חום, שלשול או הקאות מייבשים את הגוף ומעלים סיכון למכת חום. כאב בשוקיים או בברכיים שמתעלמים ממנו הופך לפציעה של שבועות.',
      fix: 'היום נחים. אם הכאב חוזר, עוצרים ונבדקים אצל רופא.',
    },
    {
      id: 'warm', icon: 'flame', level: 'prep', t: 'חימום של 8 עד 10 דקות', when: `ב-${hm(at - 10)}`, due: at - 10,
      d: WARMUP[main.k],
      why: 'שריר חם עובד טוב יותר ונפצע פחות. מתיחות ארוכות משאירים לסוף.',
      fix: 'אין זמן? 5 הדקות הראשונות של האימון בקצב ממש קל.',
    },
  ].filter(Boolean).sort((a, b) => a.due - b.due);

  return { items, at, early, water, minutes, main };
}

// Water items count as done when enough was logged in their time window.
// log: [{ m: minutes since midnight, ml }]
export function loggedIn(log, item) {
  return log.reduce((t, x) => t + (x.m >= item.from && x.m <= item.until ? x.ml : 0), 0);
}
export const waterDone = (log, item) => !!item.ml && loggedIn(log, item) >= item.ml * 0.9;

// How much was logged in the hour before `m`.
export const lastHour = (log, m) => log.reduce((t, x) => t + (x.m > m - 60 && x.m <= m ? x.ml : 0), 0);

export function progress(items, checks) {
  const open = items.filter(i => !checks[i.id]);
  return { total: items.length, done: items.length - open.length, open, next: open[0] || null, blocked: open.filter(i => i.level === 'must'), ready: !open.length };
}

export const AFTER = 'לשתות בערך חצי ליטר בשעה הקרובה, ולאכול תוך שעתיים: פחמימות וחלבון.';
