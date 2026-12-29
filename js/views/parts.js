// Pieces shared by several screens.
import { esc, tx, when, map } from '../html.js';
import { icon } from '../icons.js';
import { mmss } from '../dates.js';
import { laterAdvice } from '../ultra.js';

export const tile = (k, cls = '') => `<span class="tile k-${esc(k)} ${cls}">${icon(k)}</span>`;

export const btn = (label, act, { cls = '', data = {}, ic = '', off = false, type = 'button' } = {}) =>
  `<button type="${type}" class="btn ${cls}" data-act="${act}"${map(Object.entries(data), ([k, v]) => ` data-${k}="${esc(v)}"`)}${off ? ' disabled' : ''}>${ic ? icon(ic) : ''}<span>${esc(label)}</span></button>`;

// Up to two hours in minutes, beyond that in hours.
export const lengthText = min => (min <= 120 ? `${min} דק'` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} שעות`);

export function facts(s) {
  const f = [];
  if (s.km) f.push(['מרחק', `${s.km} ק"מ`]);
  if (s.m) f.push(['מרחק', `${s.m} מ'`]);
  if (s.climbs) f.push(['עליות', s.climbs]);
  if (s.kg) f.push(['משקל', `${s.kg} ק"ג`]);
  if (s.ex) f.push(['תרגילים', s.ex.length]);
  if (s.min) f.push(['זמן', lengthText(s.min)]);
  if (s.pace) f.push(['קצב לק"מ', `${mmss(s.pace[0])} עד ${mmss(s.pace[1])}`]);
  return f;
}
export const factList = list => `<dl class="facts">${map(list, ([k, v]) => `<div><dt>${esc(k)}</dt><dd>${tx(v)}</dd></div>`)}</dl>`;

// Rising water. `p` is how full it is, 0..1.
export const tank = (p, cls = '') =>
  `<div class="tank ${cls}" style="--p:${Math.max(0, Math.min(1, p)).toFixed(3)}" aria-hidden="true"><i><b class="w2"></b><b class="w1"></b></i></div>`;

export const exercises = list => `<ol class="exs">${map(list, e => `<li><b>${esc(e.n)}</b><span class="exs-n">${setText(e)}</span><p>${tx(e.cue || '')}</p></li>`)}</ol>`;
export const setText = e => `${e.sets} סטים של ${e.reps}${e.unit === 'sec' ? " שנ'" : e.unit === 'm' ? " מ'" : ''}`;

export const sessionState = s => (s.done ? 'done' : s.skipped ? 'skipped' : s.held ? 'held' : s.missed ? 'missed' : '');
const STATE_TEXT = { done: 'בוצע', skipped: 'דילוג', held: 'מושהה בגלל כאב', missed: 'לא סומן' };
export const stateTag = s => {
  const st = sessionState(s);
  return st ? `<span class="tag ${st}">${when(st === 'done', () => icon('check'))}${STATE_TEXT[st]}</span>` : '';
};

export const sheetHead = (title, sub = '', lead = '') => `<div class="sh-h">${lead}<div><h2>${tx(title)}</h2>${when(sub, () => `<p>${tx(sub)}</p>`)}</div><button type="button" class="icon-btn" data-act="close" aria-label="סגירה">${icon('x')}</button></div>`;

// Said wherever an ultra plan appears, when the date does not leave time to build up safely.
export const tightText = ({ tight, race }) => `אין מספיק זמן ל-${race.name}. בקצב הבטוח הריצה הארוכה תגיע ל-${tight.reach} ק"מ, וצריך לפחות ${tight.need}. מהמקום שלך היום צריך בערך ${tight.weeks} שבועות. ${laterAdvice(race)}`;
