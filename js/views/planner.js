// The whole plan: a dune you can slide a finger along, and the chosen week under it.
import { esc, map, tx, when } from '../html.js';
import { icon } from '../icons.js';
import { DAY_NAMES, fmtLong, fmtShort, parse } from '../dates.js';
import { PHASES } from '../plan.js';
import { ULTRA_PHASES } from '../ultra.js';
import { isTraining, weekTotals } from '../schedule.js';
import { sessionState, stateTag, tightText, tile } from './parts.js';
import { feedbackButtons } from './today.js';

export const weekName = w => (w.w < 0 ? 'ימי פתיחה' : `שבוע ${w.w + 1}`);
const dayRange = w => {
  const d = w.days.filter(x => !x.out);
  return d.length < 2 ? fmtShort(parse(d[0].iso)) : `${fmtShort(parse(d[0].iso))} עד ${fmtShort(parse(d[d.length - 1].iso))}`;
};

export function plannerView(ctx) {
  const { plan, sel, unit } = ctx;
  const w = plan.weeks[sel];
  const n = plan.weeks.length;
  const t = weekTotals(w);
  const phases = [];
  for (const x of plan.weeks) {
    const last = phases[phases.length - 1];
    if (last && last.ph === x.ph) last.n++;
    else phases.push({ ph: x.ph, n: 1 });
  }
  return `<div class="view" data-key="v-plan"><main class="planner">
    <header class="wrap pl-h"><h1>${plan.N > 1 ? `תוכנית של ${plan.N} שבועות` : unit.race ? 'הדרך למרוץ' : 'הדרך לגיבוש'}</h1><p>${esc(unit.name)}, ${esc(fmtLong(plan.gib))}</p></header>
    <div class="pd-wrap wrap"><div class="pd" id="pd" data-keep></div><div class="pd-label" id="pd-label"><b>${esc(weekName(w))}</b><span>${t.km} ק"מ ריצה</span></div>
      <input type="range" class="pd-range" min="0" max="${n - 1}" step="1" value="${sel}" data-week aria-label="בחירת שבוע" aria-valuetext="${esc(`${weekName(w)}, ${PHASES[w.ph].name}`)}">
      <div class="pd-ph" aria-hidden="true">${map(phases, p => `<span style="flex:${p.n};--c:${PHASES[p.ph].color}" class="${p.ph === w.ph ? 'on' : ''}">${p.n / n > 0.13 ? esc(PHASES[p.ph].name) : ''}</span>`)}</div></div>
    <div class="wrap stack">
      <section class="wk-h"><div class="wk-n"><button type="button" class="icon-btn" data-act="week" data-by="-1" aria-label="שבוע קודם"${sel ? '' : ' disabled'}>${icon('back')}</button>
        <div><h2>${esc(weekName(w))}</h2><p>${tx(dayRange(w))}</p></div>
        <button type="button" class="icon-btn" data-act="week" data-by="1" aria-label="השבוע הבא"${sel < n - 1 ? '' : ' disabled'}>${icon('next')}</button></div>
        <p class="wk-p"><span class="chip" style="--c:${PHASES[w.ph].color}">${esc(PHASES[w.ph].name)}</span>${when(w.deload, () => '<span class="chip light">שבוע קל</span>')}<span>${esc(w.deload ? 'פחות נפח השבוע, כדי שהגוף יספיק להתאושש.' : unit.race ? ULTRA_PHASES[w.ph] : PHASES[w.ph].text)}</span></p>
        ${when(plan.tight, () => `<p class="warn">${icon('alert')}<span>${tx(tightText(plan))}</span></p>`)}
        ${when(w.warn, () => `<p class="warn">${icon('alert')}<span>${tx(w.warn)}</span></p>`)}
        <dl class="facts wide"><div><dt>ריצה</dt><dd>${t.km} ק"מ</dd></div><div><dt>אימונים</dt><dd>${t.planned}</dd></div><div><dt>בוצעו</dt><dd>${t.done}</dd></div></dl></section>
      <section class="card days-card">${map(w.days.filter(d => !d.out), d => dayRow(d, plan))}</section>
      ${when(w.days[0].iso <= plan.today && w.w < plan.N - 1, () => `<section class="card"><h2 class="h">איך היה השבוע?</h2><p class="desc">לפי התשובה משתנה העומס בהמשך.</p>${feedbackButtons(w.iso, ctx.state.fb[w.iso])}</section>`)}
      <p class="fine">התוכנית נבנית לפי כללי אימון קבועים. היא לא תחליף לרופא או למאמן${unit.race ? '' : ', ואין בה דרישות רשמיות של צה"ל'}. כאב שחוזר אומר לעצור ולהיבדק.</p>
    </div></main></div>`;
}

function dayRow(d, plan) {
  const date = parse(d.iso);
  return `<div class="dr ${d.iso === plan.today ? 'now' : ''} ${d.iso < plan.today ? 'past' : ''}" id="d-${d.iso}" data-key="d-${d.iso}"><div class="dr-n"><b>${DAY_NAMES[date.getDay()]}</b><small>${d.iso === plan.today ? 'היום' : fmtShort(date)}</small></div>
    <div class="dr-s">${map(d.s, s => (isTraining(s)
      ? `<button type="button" class="ds ${sessionState(s)}" data-key="${esc(s.key)}" data-act="sheet" data-name="session" data-wk="${esc(s.wk)}" data-sk="${esc(s.key)}">${tile(s.k)}<span><b>${tx(s.t)}</b><small>${tx(s.d)}</small>${stateTag(s)}</span></button>`
      : `<div class="ds ${s.k}">${tile(s.k)}<span><b>${tx(s.t)}</b><small>${tx(s.d)}</small></span></div>`))}</div></div>`;
}
