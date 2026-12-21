// The workout in progress: sets with rest timers, a climb counter, or a stopwatch.
// All timing comes from timestamps, so locking the phone does not lose anything.
import { esc, map, tx } from '../html.js';
import { icon } from '../icons.js';
import { mmss } from '../dates.js';
import { btn, setText } from './parts.js';

export const setsOf = s => (s.ex || []).flatMap((e, i) => Array.from({ length: e.sets }, (_, n) => ({ e, i, n })));
export const elapsed = (a, t) => Math.max(0, ((a.pausedAt || t) - a.start - a.pausedMs) / 1000);

const ring = (share, inner, cls = '') => `<div class="ring ${cls}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" class="r0"/><circle cx="60" cy="60" r="54" class="r1" pathLength="1" style="stroke-dashoffset:${(1 - Math.max(0, Math.min(1, share))).toFixed(4)}"/></svg><div class="ring-in">${inner}</div></div>`;

export function workoutView({ s, a, t }) {
  const body = s.ex ? strength(s, a, t) : s.climbs ? climbs(s, a, t) : watch(s, a, t);
  return `<div class="view wo" data-key="v-wo"><header class="wo-h wrap"><button type="button" class="icon-btn" data-act="sheet" data-name="leave" aria-label="יציאה מהאימון">${icon('x')}</button>
    <div><b>${tx(s.t)}</b></div><span class="wo-c">${mmss(elapsed(a, t))}</span></header>${body}</div>`;
}

function strength(s, a, t) {
  const sets = setsOf(s);
  const cur = sets[a.step];
  if (!cur) return done('סיימת את כל הסטים');
  const { e, n } = cur;
  const resting = a.restUntil > t;
  const holding = a.holdUntil > t;
  const prev = sets[a.step - 1];
  const left = Math.ceil(((resting ? a.restUntil : a.holdUntil) - t) / 1000);
  const main = resting
    ? ring(left / (prev?.e.rest || 60), `<small>מנוחה</small><b>${mmss(left)}</b>`, 'rest')
    : e.unit === 'sec'
      ? ring(holding ? left / e.reps : 1, `<b>${holding ? left : e.reps}</b><small>שניות</small>`)
      : ring((n + 1) / e.sets, `<b>${e.reps}</b><small>${e.unit === 'm' ? 'מטר' : 'חזרות'}</small>`);
  const next = resting ? `<p class="wo-next">הבא: ${esc(e.n)}</p>` : `<p class="wo-cue">${tx(e.cue || '')}</p>`;
  const go = resting ? btn('לדלג על המנוחה', 'rest-skip', { cls: 'cta', ic: 'skip' })
    : e.unit === 'sec' && !holding ? btn(`להתחיל ${e.reps} שניות`, 'hold', { cls: 'cta', ic: 'play' })
      : btn(holding ? 'סיימתי מוקדם' : 'סיימתי את הסט', 'set-done', { cls: 'cta', ic: 'check' });
  return `<main class="wo-m wrap"><div class="wo-t"><h1>${esc(e.n)}</h1><p>סט ${n + 1} מתוך ${e.sets}</p></div>${main}${next}
    <div class="wo-go">${go}<div class="wo-sub">${resting ? btn('עוד 15 שניות', 'rest-more', { cls: 'glassy' }) : ''}${a.step ? btn('סט אחורה', 'set-back', { cls: 'glassy', ic: 'undo' }) : ''}</div></div></main>
    <ol class="wo-l wrap">${map(s.ex, (x, i) => `<li class="${i < cur.i ? 'on' : i === cur.i ? 'is' : ''}"><b>${esc(x.n)}</b><span>${setText(x)}</span><i style="--p:${i < cur.i ? 1 : i === cur.i ? (n / x.sets).toFixed(2) : 0}"></i></li>`)}</ol>`;
}

function climbs(s, a) {
  const n = a.step;
  if (n >= s.climbs) return done('סיימת את כל העליות');
  return `<main class="wo-m wrap"><div class="wo-t"><h1>עלייה ${n + 1}</h1><p>מתוך ${s.climbs}</p></div>
    <button type="button" class="tap" data-act="climb" aria-label="סיימתי עלייה">${ring(n / s.climbs, `<b>${n}</b><small>עליות</small>`)}</button>
    <p class="wo-cue">${tx(s.d)}</p>
    <div class="wo-go">${btn('עליתי', 'climb', { cls: 'cta', ic: 'plus' })}<div class="wo-sub">${n ? btn('עלייה אחורה', 'set-back', { cls: 'glassy', ic: 'undo' }) : ''}${btn('לסיים כאן', 'finish', { cls: 'glassy' })}</div></div></main>`;
}

function watch(s, a, t) {
  const sec = elapsed(a, t);
  const goal = (s.min || 30) * 60;
  const target = s.km ? `${s.km} ק"מ` : s.m ? `${s.m} מ'` : `${s.min} דק'`;
  return `<main class="wo-m wrap"><div class="wo-t"><h1>${esc(target)}</h1><p>${s.pace ? `קצב נוח: ${mmss(s.pace[0])} עד ${mmss(s.pace[1])} לק"מ` : s.kg ? `עם ${s.kg} ק"ג, הולכים ולא רצים` : 'בקצב נוח ורציף'}</p></div>
    ${ring(sec / goal, `<small>${a.pausedAt ? 'בהפסקה' : 'זמן'}</small><b class="${sec >= 3600 ? 'sm' : ''}">${mmss(sec)}</b>`, a.pausedAt ? 'paused' : '')}
    <p class="wo-cue">${tx(s.d)}</p>
    <div class="wo-go">${btn('סיימתי', 'finish', { cls: 'cta', ic: 'check' })}<div class="wo-sub">${btn(a.pausedAt ? 'להמשיך' : 'הפסקה', 'pause', { cls: 'glassy', ic: a.pausedAt ? 'play' : 'pause' })}</div></div></main>`;
}

const done = title => `<main class="wo-m wrap"><div class="wo-t"><h1>${title}</h1><p>כמה דקות מתיחות, ואז מים ואוכל.</p></div>${ring(1, icon('check', 'xl'), 'ok')}<div class="wo-go">${btn('לסיים ולשמור', 'finish', { cls: 'cta' })}</div></main>`;
