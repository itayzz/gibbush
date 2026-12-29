// Turns the plan into a calendar file, so the phone's own calendar can remind about each session.
import { iso, parse, toMin } from './dates.js';
import { buildChecklist, mainSession, ml } from './checklist.js';
import { hourOf, training } from './schedule.js';
import { isUltra } from './units.js';

const pad = n => String(n).padStart(2, '0');
const text = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

// Lines may hold at most 75 bytes, and Hebrew letters take two.
function fold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 73) {
      out.push(cur);
      cur = ' ';
      size = 1;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n');
}

const stamp = (dateIso, min) => {
  const d = parse(dateIso);
  d.setMinutes(min);
  return `${iso(d).replace(/-/g, '')}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
};

export function planToIcs(plan, state, now = new Date()) {
  const utc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gibbush//plan//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${isUltra(state.inp) ? 'הכנה לאולטרה' : 'הכנה לגיבוש'}`];
  let events = 0;
  const add = rows => {
    lines.push('BEGIN:VEVENT', ...rows, 'END:VEVENT');
    events++;
  };
  for (const day of plan.weeks.flatMap(w => w.days)) {
    if (day.out || day.iso < plan.today) continue;
    const list = training(day).filter(s => !s.done && !s.skipped && !s.held);
    if (list.length) {
      const at = toMin(hourOf(state, day));
      const { water, minutes, early } = buildChecklist({ sessions: list, at, kg: state.inp.kg });
      const main = mainSession(list);
      const more = list.length > 1 ? ` ועוד ${list.length - 1}` : '';
      const eat = early ? 'משהו קטן לאכול וכוס מים' : `ארוחה מלאה, ואז ${ml(water.before)} מים`;
      add([
        `UID:${day.iso}@gibbush`, `DTSTAMP:${utc}`, `DTSTART:${stamp(day.iso, at)}`, `DTEND:${stamp(day.iso, at + Math.max(30, minutes))}`,
        `SUMMARY:${text(main.t + more)}`, `DESCRIPTION:${text(list.map(s => `${s.t}: ${s.d}`).join('\n'))}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:-PT${early ? 60 : 200}M`, `DESCRIPTION:${text(`לפני האימון: ${eat}`)}`, 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT30M', `DESCRIPTION:${text(`עוד חצי שעה: ${main.t}. לעבור על הצ'קליסט`)}`, 'END:VALARM',
      ]);
    } else if (day.left === 0) {
      const next = parse(day.iso);
      next.setDate(next.getDate() + 1);
      add([`UID:${day.iso}@gibbush`, `DTSTAMP:${utc}`, `DTSTART;VALUE=DATE:${day.iso.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${iso(next).replace(/-/g, '')}`, `SUMMARY:${text(day.s[0].t)}`]);
    }
  }
  lines.push('END:VCALENDAR');
  return { ics: lines.map(fold).join('\r\n') + '\r\n', events };
}
