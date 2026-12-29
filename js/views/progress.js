// What was done so far, and the fitness tests over time.
import { esc, map, tx, when } from '../html.js';
import { fmtShort, mmss, parse } from '../dates.js';
import { totals } from '../schedule.js';
import { btn } from './parts.js';

export const METRICS = [
  { id: 'run', t: 'ריצת 2 ק"מ', show: mmss, better: -1, diff: d => `${mmss(Math.abs(d))} דק'` },
  { id: 'pull', t: 'מתח', show: x => x, better: 1, diff: d => Math.abs(d) },
  { id: 'push', t: 'שכיבות סמיכה', show: x => x, better: 1, diff: d => Math.abs(d) },
];

export const metricsFor = race => (race ? METRICS.filter(m => m.id === 'run') : METRICS);

export function progressView(ctx) {
  const { plan, state, unit } = ctx;
  const t = totals(plan);
  const kpis = [[t.done, t.due ? `מתוך ${t.due}` : '', 'אימונים בוצעו'], [+t.km.toFixed(1), 'ק"מ', 'ריצה'], t.swim ? [t.swim >= 1000 ? +(t.swim / 1000).toFixed(1) : t.swim, t.swim >= 1000 ? 'ק"מ' : 'מ\'', 'שחייה'] : [streak(plan), 'שבועות', 'רצף פעיל']];
  return `<div class="view" data-key="v-progress"><main class="wrap stack pg">
    <header class="pl-h"><h1>ההתקדמות שלך</h1></header>
    <dl class="kpis">${map(kpis, ([v, u, l]) => `<div class="card"><dt>${esc(l)}</dt><dd><b>${v}</b> <span>${esc(u)}</span></dd></div>`)}</dl>
    <section class="card" data-key="km"><h2 class="h">ק"מ ריצה בשבוע</h2><div class="legend"><span><i class="d"></i>בוצע</span><span><i class="p"></i>בתוכנית</span></div>
      <div class="chart" id="km-chart" data-keep></div>
      <details class="tbl"><summary>הצגה כטבלה</summary><table><thead><tr><th>שבוע</th><th>בתוכנית</th><th>בוצע</th></tr></thead><tbody>${map(kmRows(plan), r => `<tr><td>${esc(r.name)}</td><td>${r.plan}</td><td>${r.past ? r.done : ''}</td></tr>`)}</tbody></table></details></section>
    <section class="card" data-key="tests"><div class="card-h"><h2 class="h">מבדקים</h2>${btn('מבדק חדש', 'sheet', { cls: 'small solid', ic: 'plus', data: { name: 'test' } })}</div>
      ${map(metricsFor(unit.race), m => metric(m, series(state, m.id)))}
      <p class="fine">כדאי לעשות מבדק פעם בחודש, בשבוע קל. ${unit.race ? 'הזמן ב-2 ק"מ מעדכן את הקצב הקל שלך מהשבוע הבא.' : 'מתח ושכיבות סמיכה מעדכנים את החזרות בתוכנית מהשבוע הבא.'}</p></section></main></div>`;
}

export const series = (state, id) => [{ date: state.created, v: state.inp[id] }, ...state.tests.map(t => ({ date: t.date, v: t[id] }))].filter(p => p.v != null);

function metric(m, pts) {
  if (!pts.length) return `<div class="mt"><div><span>${esc(m.t)}</span><b>אין עדיין</b></div></div>`;
  const last = pts[pts.length - 1].v;
  const d = last - pts[0].v;
  const good = Math.sign(d) === m.better;
  return `<div class="mt" data-key="m-${m.id}"><div><span>${esc(m.t)}</span><b>${m.show(last)}</b>${pts.length < 2 ? '<small>נקודת ההתחלה</small>' : d ? `<small class="${good ? 'up' : 'down'}">${m.id === 'run' ? (good ? 'מהיר ב-' : 'איטי ב-') : good ? 'עלייה של ' : 'ירידה של '}${tx(m.diff(d))}</small>` : '<small>ללא שינוי</small>'}</div>
    ${when(pts.length > 1, () => `<div class="spark" id="sp-${m.id}" data-keep data-spark="${m.id}"></div>`)}</div>`;
}

export function kmRows(plan) {
  return plan.weeks.filter(w => w.w >= 0 || w.days.some(d => d.s.some(s => s.k === 'run'))).map(w => {
    const runs = w.days.flatMap(d => d.s).filter(s => s.k === 'run');
    return { w: w.w, name: w.w < 0 ? 'פתיחה' : String(w.w + 1), plan: runs.reduce((t, s) => t + (s.km || 0), 0), done: +runs.reduce((t, s) => t + (s.done?.km || 0), 0).toFixed(1), past: w.iso <= plan.today, now: w.days.some(d => d.iso === plan.today) };
  });
}

// Weeks in a row, up to now, with at least one session done.
function streak(plan) {
  const past = plan.weeks.filter(w => w.iso <= plan.today).reverse();
  let n = 0;
  for (const [i, w] of past.entries()) {
    if (w.days.some(d => d.s.some(s => s.done))) n++;
    else if (i) break;
  }
  return n;
}

/* ---------- charts, drawn at their real width ---------- */

export function drawKm(el, plan, onPick) {
  const rows = kmRows(plan);
  const W = el.clientWidth;
  const H = 168;
  const base = H - 22;
  const max = Math.max(...rows.map(r => Math.max(r.plan, r.done)), 5);
  const slot = (W - 30) / rows.length;
  const bw = Math.min(24, Math.max(4, slot - 2));
  const y = v => (v / max) * (base - 14);
  const x = i => W - 30 - (i + 0.5) * slot - bw / 2;
  const bar = (v, i, cls) => {
    const h = y(v);
    if (h < 0.5) return '';
    const r = Math.min(4, h, bw / 2);
    return `<path class="${cls}" d="M${x(i).toFixed(1)} ${base}V${(base - h + r).toFixed(1)}q0 ${-r} ${r} ${-r}h${(bw - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}V${base}Z"/>`;
  };
  const step = max > 60 ? 20 : max > 20 ? 10 : 5;
  const grid = [];
  for (let v = 0; v <= max; v += step) grid.push(`<path class="grid" d="M0 ${(base - y(v)).toFixed(1)}H${W - 30}"/><text x="${W}" y="${(base - y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`);
  const every = Math.ceil(rows.length / 10);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="קילומטרים בשבוע, מה בוצע מול התוכנית">${grid.join('')}${rows.map((r, i) =>
    `<g class="b ${r.now ? 'now' : ''}" data-i="${i}" tabindex="0"><rect x="${(W - 30 - (i + 1) * slot).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${base}" fill="transparent"/>${bar(r.plan, i, 'plan')}${bar(r.done, i, 'done')}${i % every === 0 && r.w >= 0 ? `<text class="${r.now ? 'cur' : ''}" x="${(x(i) + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${esc(r.name)}</text>` : ''}</g>`).join('')}</svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip');
  const show = g => {
    const r = rows[+g.dataset.i];
    tip.replaceChildren();
    const b = document.createElement('b');
    b.textContent = r.past ? `${r.done} מתוך ${r.plan} ק"מ` : `${r.plan} ק"מ`;
    const s = document.createElement('span');
    s.textContent = r.w < 0 ? 'ימי פתיחה' : `שבוע ${r.name}`;
    tip.append(b, s);
    tip.hidden = false;
    const cx = W - 30 - (+g.dataset.i + 0.5) * slot;
    tip.style.left = `${Math.min(W - 66, Math.max(66, cx))}px`;
  };
  const hide = () => { tip.hidden = true; };
  for (const g of el.querySelectorAll('.b')) {
    g.addEventListener('pointerenter', () => show(g));
    g.addEventListener('focus', () => show(g));
    g.addEventListener('blur', hide);
  }
  el.onpointerleave = hide;
}

export function drawSpark(el, pts, better) {
  const W = el.clientWidth;
  const H = 52;
  const t0 = parse(pts[0].date).getTime();
  const span = Math.max(1, parse(pts[pts.length - 1].date).getTime() - t0);
  const vs = pts.map(p => p.v);
  const lo = Math.min(...vs);
  const range = Math.max(1, Math.max(...vs) - lo);
  // Better is always drawn higher, so a faster run also climbs.
  const xy = pts.map(p => [W - 8 - ((parse(p.date).getTime() - t0) / span) * (W - 16), better > 0 ? H - 8 - ((p.v - lo) / range) * (H - 16) : 8 + ((p.v - lo) / range) * (H - 16)]);
  const line = 'M' + xy.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L');
  const end = xy[xy.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(pts.map(p => `${fmtShort(parse(p.date))}: ${p.v}`).join(', '))}"><path class="ln" d="${line}"/>${xy.map(p => `<circle class="pt" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3"/>`).join('')}<circle class="end" cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="5"/></svg>`;
}
