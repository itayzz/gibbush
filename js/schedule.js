// Joins the plan with what actually happened: done, skipped and moved sessions, and pain reports.
import { buildPlan, isLegs, placementCost, restDaySession } from './plan.js';
import { buildUltra } from './ultra.js';
import { isUltra } from './units.js';
import { diff, iso, parse, toMin } from './dates.js';

const copy = x => JSON.parse(JSON.stringify(x));
const isFixed = s => s.fixed || s.k === 'gib';

// Each track has its own rules. Both return the same kind of plan.
const build = (state, today) => {
  const opt = { created: state.created, fb: state.fb, tests: state.tests };
  return isUltra(state.inp) ? buildUltra(state.inp, { ...opt, done: state.done, today: iso(today) }) : buildPlan(state.inp, opt);
};

export const isTraining = s => s.k !== 'rest' && s.k !== 'gib';

export function schedule(state, today) {
  const plan = build(state, today);
  if (plan.err) return plan;
  const now = iso(today);
  plan.today = now;
  plan.weeks = plan.weeks.map(w => {
    const week = state.frozen[w.iso] ? { ...copy(state.frozen[w.iso]), w: w.w } : w;
    overlay(week, state, now);
    return week;
  });
  plan.week = plan.weeks.find(w => w.days.some(d => d.iso === now)) || null;
  plan.day = plan.week?.days.find(d => d.iso === now) || null;
  plan.toGib = diff(today, plan.gib);
  return plan;
}

function overlay(week, state, now) {
  const done = state.done[week.iso] || {};
  const moved = state.moved[week.iso] || {};
  const skipped = state.skipped[week.iso] || {};
  const dayOf = date => Math.max(0, week.days.findIndex(d => d.iso === date));

  const pool = [];
  week.days.forEach((d, i) => {
    pool.push(...d.s.filter(s => isTraining(s)).map(s => ({ ...s, day: i, planned: i })));
    d.s = d.s.filter(isFixed);
  });
  for (const s of pool) {
    const rec = done[s.key];
    if (rec) {
      s.done = rec;
      s.day = dayOf(rec.date);
    } else {
      if (moved[s.key] != null) s.day = moved[s.key];
      if (skipped[s.key]) s.skipped = true;
    }
  }
  // Something was done and then the details were edited, so the new plan no longer has it.
  for (const [key, rec] of Object.entries(done)) {
    if (!pool.some(s => s.key === key)) pool.push({ k: rec.k, key, t: rec.t, d: '', l: 0, km: rec.km || undefined, m: rec.m || undefined, done: rec, day: dayOf(rec.date) });
  }

  const painFrom = state.pain[week.iso];
  for (const s of pool) {
    const d = week.days[s.day];
    s.wk = week.iso;
    s.date = d.iso;
    if (!s.done && !s.skipped) {
      if (painFrom && isLegs(s.k) && d.iso >= painFrom) s.held = true;
      else if (d.iso < now) s.missed = true;
    }
    d.s.push(s);
  }
  for (const d of week.days) {
    d.s.sort((a, b) => (b.k === 'group') - (a.k === 'group') || (b.l || 0) - (a.l || 0));
    if (!d.s.length && !d.out) d.s.push(restDaySession());
  }
}

export const training = day => (day ? day.s.filter(isTraining) : []);
export const openSessions = day => training(day).filter(s => !s.done && !s.skipped && !s.held);

export function findSession(plan, wk, key) {
  return plan.weeks.find(w => w.iso === wk)?.days.flatMap(d => d.s).find(s => s.key === key && isTraining(s)) || null;
}

// The hour of that day's training: a change for that day, the group's or the long run's hour, or the usual hour.
export function hourOf(state, day) {
  if (state.hours[day.iso]) return state.hours[day.iso];
  // An ultra's long run takes hours, so it has a start time of its own.
  if (day.s.some(s => s.ultra && s.id === 'long')) return state.inp.lhour;
  return (day.g ? state.inp.ghour : state.inp.hour);
}
export const minuteOf = (state, day) => toMin(hourOf(state, day));

// The days a session can move to, from today on, with the best one marked.
export function moveOptions(plan, state, session) {
  const week = plan.weeks.find(w => w.iso === session.wk);
  const days = week.days.map(d => ({ ...d, s: d.s.filter(s => isTraining(s) && s.key !== session.key && !s.skipped) }));
  const rest = +state.inp.rest;
  const options = days.map((d, i) => {
    const allowed = d.iso >= plan.today && !d.out && d.left >= 3 && i !== session.day;
    return { ...d, i, allowed, rest: i === rest, cost: allowed ? placementCost(days, i, session, rest) : Infinity };
  });
  const low = Math.min(...options.map(o => o.cost));
  for (const o of options) o.best = Number.isFinite(o.cost) && o.cost === low;
  return options.filter(o => o.allowed);
}

/* ---------- totals ---------- */

export function weekTotals(week) {
  const list = week.days.flatMap(d => d.s).filter(isTraining);
  const sum = (arr, f) => arr.reduce((t, s) => t + (f(s) || 0), 0);
  const done = list.filter(s => s.done);
  return {
    planned: list.length,
    done: done.length,
    km: sum(list.filter(s => s.k === 'run'), s => s.km),
    kmDone: sum(done.filter(s => s.k === 'run'), s => s.done.km),
    swimDone: sum(done.filter(s => s.k === 'swim'), s => s.done.m),
  };
}

export function totals(plan) {
  const past = plan.weeks.filter(w => w.iso <= plan.today);
  const rows = past.map(w => ({ ...weekTotals(w), week: w }));
  const due = past.flatMap(w => w.days).flatMap(training).filter(s => !s.held && (s.done || s.date < plan.today));
  return {
    rows,
    done: rows.reduce((t, r) => t + r.done, 0),
    due: due.length,
    km: rows.reduce((t, r) => t + r.kmDone, 0),
    swim: rows.reduce((t, r) => t + r.swimDone, 0),
  };
}

// Freeze the weeks that are over, so editing the details never rewrites the past.
export function freezePast(state, today) {
  const plan = build(state, today);
  if (plan.err) return;
  const now = iso(today);
  for (const w of plan.weeks) if (w.days[6].iso < now && !state.frozen[w.iso]) state.frozen[w.iso] = copy(w);
}

export const daysBetween = (a, b) => diff(parse(a), parse(b));
