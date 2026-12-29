// Entry point: loads the saved state, picks the screen, and handles every tap.
import { DEFAULT_INPUT, canSave, cleanInput, emptyState, load, onChange, replaceState, save, state, update } from './store.js';
import { add, iso, now, parse, toMin, today } from './dates.js';
import { isUltra, unitOf } from './units.js';
import { PHASES } from './plan.js';
import { daysBetween, findSession, freezePast, hourOf, minuteOf, moveOptions, schedule, training } from './schedule.js';
import { MAX_PER_HOUR, buildChecklist, lastHour, loggedIn, progress, waterDone, waterPlan } from './checklist.js';
import { morph } from './html.js';
import { heroScene, phaseDune } from './scene.js';
import { applyTheme, isDark, watchTheme } from './theme.js';
import { planToIcs } from './calendar.js';
import { stepsOf, onboardingView, revealView } from './views/onboarding.js';
import { todayView } from './views/today.js';
import { prepView } from './views/prep.js';
import { plannerView } from './views/planner.js';
import { METRICS, drawKm, drawSpark, progressView, series } from './views/progress.js';
import { meView } from './views/me.js';
import { sheets } from './views/sheets.js';
import { elapsed, setsOf, workoutView } from './views/workout.js';
import { icon } from './icons.js';

const $ = id => document.getElementById(id);
const app = $('app');
const nav = $('nav');
const dialog = $('sheet');
const toastBox = $('toast');
const embedded = !!window.claude;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Apps like TikTok open links in a small browser of their own. It cannot install the app, and what is saved there stays there.
const inApp = !standalone && /musical_ly|BytedanceWebview|ByteLocale|TikTok|trill_|Instagram|FBAN|FBAV|Snapchat/i.test(navigator.userAgent);

// Screen state that is not worth saving.
const ui = { sel: null, sheet: null, form: null, reveal: false, prompt: null, pick: null, stay: false };

/* ---------- navigation ---------- */

const ROUTES = ['today', 'plan', 'progress', 'me', 'prep', 'workout'];
let route = 'today';
const readRoute = () => (ROUTES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today');
function go(to, { replace = false } = {}) {
  if (to === readRoute() && to === route) return render();
  if (replace) history.replaceState(null, '', `#${to}`);
  else location.hash = to;
  if (replace) onRoute();
}
function onRoute() {
  const next = readRoute();
  if (next !== route) closeSheet();
  if (next !== 'prep') ui.pick = null;
  route = next;
  render();
  window.scrollTo(0, 0);
  enter();
}
// The new screen slides in. The checklist only fades, because its water is fixed to the window.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function enter() {
  if (calm.matches) return;
  const from = route === 'prep' ? { opacity: 0 } : { opacity: 0, transform: 'translateY(12px)' };
  const to = route === 'prep' ? { opacity: 1 } : { opacity: 1, transform: 'none' };
  app.firstElementChild?.animate?.([from, to], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
addEventListener('hashchange', onRoute);

/* ---------- everything a screen needs to know ---------- */

function context() {
  const t = today();
  const plan = schedule(state, t);
  const date = now();
  const nowMin = date.getHours() * 60 + date.getMinutes();
  const { day, week } = plan;
  const all = plan.weeks.flatMap(w => w.days);
  const tomorrow = all.find(d => d.iso === iso(add(t, 1)));
  const log = state.water[plan.today] || [];
  const hot = state.hot[plan.today] ?? (t.getMonth() >= 5 && t.getMonth() <= 8);
  const open = training(day).filter(s => !s.done && !s.skipped && !s.held);
  // Two sessions today: the checklist is for the one that was picked, or for the heavier one.
  const pick = ui.pick && open.find(s => s.wk === ui.pick.wk && s.key === ui.pick.sk);
  const list = open.length ? buildChecklist({ sessions: open, main: pick || undefined, at: minuteOf(state, day), kg: state.inp.kg, hot }) : null;
  const checks = { ...(state.checks[plan.today] || {}) };
  if (list) for (const i of list.items) if (waterDone(log, i)) checks[i.id] = true;
  const dayMinutes = training(day).filter(s => !s.skipped && !s.held).reduce((x, s) => x + (s.min || 0), 0);
  const sel = Math.min(plan.weeks.length - 1, Math.max(0, ui.sel ?? Math.max(0, plan.weeks.indexOf(week))));
  return {
    state, canSave, ui, plan, day, week, now: date, nowMin, hot, list, checks, sel, embedded, ios, dayMinutes,
    unit: unitOf(state.inp),
    hour: day ? hourOf(state, day) : state.inp.hour,
    prep: list ? progress(list.items, checks) : { ready: false, done: 0, total: 0, open: [], blocked: [] },
    waterLogged: i => loggedIn(log, i),
    water: log.reduce((x, y) => x + y.ml, 0),
    waterGoal: waterPlan(state.inp.kg, dayMinutes, hot).day,
    canUndoWater: log.length > 0,
    tomorrow, tomorrowHour: tomorrow ? hourOf(state, tomorrow) : '',
    canInstall: !embedded && !standalone && (ios || !!ui.prompt || /android/i.test(navigator.userAgent)),
    moveFor: s => moveOptions(plan, state, s),
  };
}

/* ---------- drawing ---------- */

const VIEWS = { today: todayView, plan: plannerView, progress: progressView, me: meView, prep: prepView };
let ctx = null;

function render() {
  applyTheme(state.theme, state.inp || state.draft);
  if (!state.inp || ui.reveal) {
    ctx = null;
    nav.hidden = true;
    const draft = state.draft || DEFAULT_INPUT;
    document.body.className = 'on-ob';
    if (ui.reveal) {
      ctx = context();
      morph(app, revealView({ plan: ctx.plan, state }));
    } else morph(app, onboardingView({ draft, step: state.step, homeFirst: ios && !embedded && !standalone && !inApp }));
    drawPictures();
    renderSheet();
    return;
  }
  ctx = context();
  if (route === 'workout') {
    if (!activeSession()) return go('today', { replace: true });
    nav.hidden = true;
    document.body.className = 'on-wo';
    drawWorkout();
    renderSheet();
    return;
  }
  document.body.className = `on-${route}`;
  morph(app, VIEWS[route](ctx));
  nav.hidden = route === 'prep';
  drawNav();
  drawPictures();
  renderSheet();
}

function drawNav() {
  const tabs = [['today', 'היום', 'today'], ['plan', 'התוכנית', 'dune'], ['progress', 'התקדמות', 'progress'], ['me', 'הפרטים', 'me']];
  morph(nav, `<div class="nav-in">${tabs.map(([id, t, ic]) => `<button type="button" data-act="go" data-to="${id}" ${route === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${t}</span></button>`).join('')}</div>`);
}

// Pictures and charts need real pixel sizes, so they are drawn after the HTML is in place.
// Each one is redrawn only when something it shows has changed.
function drawOnce(el, key, fn) {
  if (!el || !el.clientWidth) return;
  const k = `${el.clientWidth}x${el.clientHeight}|${isDark()}|${key}`;
  if (el.dataset.drawn === k) return;
  el.dataset.drawn = k;
  fn(el);
}
const loads = p => p.weeks.map(w => w.load.toFixed(1)).join();
const position = (p, t) => {
  const first = parse(p.weeks[0].iso);
  const total = p.weeks.length * 7;
  return Math.min(1, Math.max(0, ((t - first) / 864e5) / total));
};
const DEMO = [3, 5, 6.5, 4.5, 7, 8.5, 6, 9.5, 10, 6, 3].map(load => ({ load, ph: 'base' }));

// Where the big countdown is, so the sun and moon stay off it.
function textBox(scene) {
  const parts = scene.parentElement.querySelectorAll('.big > *');
  if (!parts.length) return null;
  const at = scene.getBoundingClientRect();
  const r = [...parts].map(e => e.getBoundingClientRect());
  return { x: Math.min(...r.map(b => b.left)) - at.left, top: Math.min(...r.map(b => b.top)) - at.top, bottom: Math.max(...r.map(b => b.bottom)) - at.top };
}

function drawPictures() {
  const scene = $('scene');
  if (scene) {
    const t = now();
    const demo = 'demo' in scene.dataset;
    const unit = unitOf(state.inp || state.draft);
    const p = ctx?.plan;
    const pos = demo ? 0.2 : position(p, t);
    const text = textBox(scene);
    drawOnce(scene, `${unit.main}|${demo ? 'demo' : loads(p)}|${pos.toFixed(3)}|${Math.floor(t / 6e5)}|${text ? Math.round(text.x) : ''}`, el => {
      const s = heroScene(el.clientWidth, el.clientHeight, {
        unit, date: t, weeks: demo ? DEMO : p.weeks, pos, draw: 'draw' in el.dataset, foot: +el.dataset.foot || undefined, text, dim: isDark(),
        flag: demo ? '' : `${p.gib.getDate()}/${p.gib.getMonth() + 1}`,
      });
      el.innerHTML = s.svg;
      el.style.background = s.css;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.sky.top);
    });
  } else document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue(route === 'workout' ? '--deep' : '--bg').trim() || '#0b5470');

  if (!ctx) return;
  const colors = Object.fromEntries(Object.entries(PHASES).map(([k, v]) => [k, v.color]));
  drawOnce($('pd'), `${loads(ctx.plan)}|${ctx.sel}`, el => {
    el.innerHTML = phaseDune(el.clientWidth, el.clientHeight, { weeks: ctx.plan.weeks, colors, selected: ctx.sel, pos: position(ctx.plan, today()) });
  });
  const crest = document.querySelector('#pd .pd-top');
  if (crest) $('pd-label').style.cssText = crest.style.cssText;
  drawOnce($('km-chart'), JSON.stringify(state.done) + loads(ctx.plan), el => drawKm(el, ctx.plan));
  for (const m of METRICS) {
    const pts = series(state, m.id);
    drawOnce($(`sp-${m.id}`), JSON.stringify(pts), el => drawSpark(el, pts, m.better));
  }
}
new ResizeObserver(() => drawPictures()).observe(app);
document.fonts?.ready.then(() => drawPictures());

/* ---------- sheets and messages ---------- */

function openSheet(name, data = {}) {
  if (name === 'test') {
    const last = Object.fromEntries(METRICS.map(m => [m.id, series(state, m.id).pop()?.v ?? DEFAULT_INPUT[m.id]]));
    ui.form = { ...last };
  }
  ui.sheet = { name, data };
  renderSheet();
}
function closeSheet() {
  ui.sheet = null;
  ui.form = null;
  if (dialog.open) dialog.close();
}
function renderSheet() {
  if (!ui.sheet) return dialog.open && dialog.close();
  const html = sheets[ui.sheet.name](ctx || { ui, embedded, ios, state }, ui.sheet.data);
  if (!html) return closeSheet();
  morph(dialog, `<div class="sheet-in" data-key="sheet-${ui.sheet.name}">${html}</div>`);
  if (!dialog.open) dialog.showModal();
}
// "close" arrives late, so by then another sheet may already be open.
dialog.addEventListener('close', () => { if (!dialog.open) { ui.sheet = null; ui.form = null; } });
dialog.addEventListener('click', e => e.target === dialog && dialog.close());

let toastTimer = 0;
function toast(text, undo) {
  toastBox.replaceChildren();
  const span = document.createElement('span');
  span.textContent = text;
  toastBox.append(span);
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'ביטול';
    b.onclick = () => { toastBox.classList.remove('on'); undo(); };
    toastBox.append(b);
  }
  toastBox.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove('on'), undo ? 6000 : 3800);
}
// Change something the user may want to take back.
function change(text, fn) {
  const before = JSON.stringify(state);
  update(fn);
  toast(text, () => replaceState(JSON.parse(before)));
}
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };

/* ---------- sessions ---------- */

const put = (obj, wk, key, v) => { (obj[wk] ||= {})[key] = v; };
const drop = (obj, wk, key) => { if (obj[wk]) delete obj[wk][key]; };
const session = d => findSession(ctx.plan, d.wk, d.sk);

function record(s, extra = {}) {
  // A session from an earlier day is recorded on that day. One done early is recorded today.
  const date = s.date < ctx.plan.today ? s.date : ctx.plan.today;
  return { date, at: Date.now(), k: s.k, t: s.t, km: s.km || 0, m: s.m || 0, sec: 0, ...extra };
}

/* ---------- workout ---------- */

let timer = 0;
let lock = null;
let audio = null;

const activeSession = () => (state.active && ctx ? findSession(ctx.plan, state.active.wk, state.active.key) : null);
function drawWorkout() {
  const s = activeSession();
  if (!s) return;
  morph(app, workoutView({ s, a: state.active, t: Date.now() }));
  drawPictures();
  if (!timer) timer = setInterval(tick, 250);
}
function tick() {
  if (route !== 'workout' || !state.active) {
    clearInterval(timer);
    timer = 0;
    lock?.release?.().catch(() => {});
    lock = null;
    return;
  }
  const a = state.active;
  const t = Date.now();
  if (a.restUntil && t >= a.restUntil) {
    a.restUntil = 0;
    save();
    signal();
  }
  if (a.holdUntil && t >= a.holdUntil) {
    signal();
    nextSet();
  }
  drawWorkout();
}
function nextSet() {
  const a = state.active;
  const sets = setsOf(activeSession());
  const was = sets[a.step];
  a.holdUntil = 0;
  a.step++;
  a.restUntil = sets[a.step] ? Date.now() + was.e.rest * 1000 : 0;
  save();
  drawWorkout();
}
function signal() {
  buzz([120, 80, 120]);
  if (!audio) return;
  [0, 0.18].forEach((d, i) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = i ? 1175 : 880;
    g.gain.setValueAtTime(0.0001, audio.currentTime + d);
    g.gain.exponentialRampToValueAtTime(0.35, audio.currentTime + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + d + 0.16);
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + d);
    o.stop(audio.currentTime + d + 0.18);
  });
}
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (route === 'workout' && state.active) keepAwake();
  render();
});

function complete(wk, key, extra) {
  const s = findSession(ctx.plan, wk, key);
  update(st => { put(st.done, wk, key, record(s, extra)); st.active = null; });
  buzz([30, 40, 30]);
  if (route !== 'today') go('today', { replace: true });
  openSheet('finished', { wk, sk: key });
}

/* ---------- taps ---------- */

const actions = {
  go: d => go(d.to),
  sheet: ({ name, act, ...data }) => openSheet(name, data),
  close: () => closeSheet(),
  none: () => {},

  // first setup
  'ob-next': () => {
    if (inApp && !state.step && !ui.stay) return openSheet('browser');
    const d = state.draft || { ...DEFAULT_INPUT };
    if (!(stepsOf(d)[state.step]?.ok(d) ?? true)) return;
    if (state.step < stepsOf(d).length - 1) {
      update(s => { s.draft = d; s.step++; });
      enter();
    }
    else {
      ui.reveal = true;
      update(s => { s.inp = { ...cleanInput(d), asof: iso(today()) }; s.created = iso(today()); s.draft = null; s.step = 0; });
      buzz(20);
    }
    window.scrollTo(0, 0);
  },
  'stay-here': () => { ui.stay = true; closeSheet(); actions['ob-next'](); },
  'copy-link': async () => {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      toast('הקישור הועתק. עכשיו להדביק אותו בדפדפן.');
    } catch { toast(`ההעתקה לא הצליחה. הכתובת: ${location.host}${location.pathname}`); }
  },
  'ob-back': () => { update(s => { s.step = Math.max(0, s.step - 1); }); window.scrollTo(0, 0); enter(); },
  'ob-done': () => {
    ui.reveal = false;
    navigator.storage?.persist?.().catch(() => {});
    go('today');
  },

  // form fields
  set: d => setField(d.f, d.v),
  nudge: d => {
    const f = form();
    setField(d.f, Math.min(+d.max, Math.max(+d.min, +f[d.f] + +d.by)));
  },
  day: d => {
    const g = new Set(form().group);
    if (!g.delete(+d.v)) g.add(+d.v);
    setField('group', [...g].sort());
  },
  edit: () => { ui.form = { ...state.inp }; ui.sheet = { name: 'edit', data: {} }; renderSheet(); },
  'save-edit': () => {
    const inp = cleanInput(ui.form);
    // New running details count from today, so the plan starts from them and not from the old ones.
    if (isUltra(inp) && (!isUltra(state.inp) || ['longest', 'wkm', 'dist'].some(k => inp[k] !== state.inp[k]))) inp.asof = iso(today());
    closeSheet();
    change('התוכנית עודכנה', s => {
      // Nothing done yet and the plan is new: simply start over from today. Otherwise the past is kept as it was.
      if (!Object.values(s.done).some(w => Object.keys(w).length) && daysBetween(s.created, iso(today())) < 7) { s.created = iso(today()); inp.asof = s.created; }
      else freezePast(s, today());
      s.inp = inp;
    });
    ui.sel = null;
  },
  // After a selection: everything done so far stays, and the running details start from what was really run.
  'to-ultra': () => {
    const since = iso(add(today(), -30));
    const runs = Object.values(state.done).flatMap(w => Object.values(w)).filter(r => r.k === 'run' && r.date >= since).map(r => r.km);
    ui.form = { ...state.inp, unit: 'ultra', date: '', longest: Math.min(50, Math.round(Math.max(0, ...runs))) || DEFAULT_INPUT.longest, wkm: Math.round(runs.reduce((a, b) => a + b, 0) / 4 / 5) * 5 || DEFAULT_INPUT.wkm };
    ui.sheet = { name: 'edit', data: { fresh: true } };
    renderSheet();
  },
  'save-test': () => {
    const race = isUltra(state.inp);
    const t = { date: iso(today()), run: ui.form.run, pull: race ? null : ui.form.pull, push: race ? null : ui.form.push };
    closeSheet();
    change(race ? 'המבדק נשמר. הקצב יתעדכן מהשבוע הבא' : 'המבדק נשמר. החזרות יתעדכנו מהשבוע הבא', s => { s.tests = [...s.tests.filter(x => x.date !== t.date), t].sort((a, b) => (a.date < b.date ? -1 : 1)); });
  },

  // checklist
  check: ({ id }) => {
    const date = ctx.plan.today;
    const item = ctx.list?.items.find(i => i.id === id);
    if (!item) return;
    const on = !ctx.checks[id];
    const wasReady = ctx.prep.ready;
    update(s => {
      const c = (s.checks[date] ||= {});
      const log = (s.water[date] ||= []);
      if (on) c[id] = true;
      else delete c[id];
      if (item.ml) {
        // Ticking a water item also logs it in today's water, and unticking takes it back.
        if (on) {
          const missing = item.ml - loggedIn(log, item);
          if (missing > 0) log.push({ m: Math.min(Math.max(ctx.nowMin, 0), item.due), ml: missing, by: id });
        } else s.water[date] = log.filter(x => x.by !== id);
      }
    });
    if (!on && ctx.checks[id]) toast('המים האלה רשומים ביומן המים. אפשר לבטל אותם במסך היום.');
    buzz(on ? 12 : 6);
    if (ctx.prep.ready && !wasReady) {
      buzz([20, 60, 40]);
      if (ui.sheet?.name === 'missing') closeSheet();
    }
  },
  hot: () => update(s => { s.hot[ctx.plan.today] = !ctx.hot; }),
  pain: () => {
    const { week, plan } = ctx;
    closeSheet();
    change(ctx.unit.race ? 'נרשם. הריצות מושהות עד סוף השבוע' : 'נרשם. ריצות ודיונות מושהות עד סוף השבוע', s => { s.pain[week.iso] = plan.today; s.fb[week.iso] = 'pain'; });
    go('today');
  },
  'pain-over': () => change('חוזרים לתוכנית. השבוע הבא יהיה קל יותר', s => { delete s.pain[ctx.week.iso]; }),
  sick: () => {
    const open = training(ctx.day).filter(s => !s.done);
    closeSheet();
    change('היום נחים. החלמה מהירה', s => open.forEach(x => put(s.skipped, x.wk, x.key, true)));
    go('today');
  },

  // water
  drink: d => {
    update(s => { (s.water[ctx.plan.today] ||= []).push({ m: ctx.nowMin, ml: +d.ml }); });
    buzz(10);
    if (lastHour(state.water[ctx.plan.today], ctx.nowMin) > MAX_PER_HOUR) toast('יותר מליטר בשעה האחרונה. עוצרים לשעה, הרבה מים מהר מדי זה מסוכן.');
  },
  undrink: () => update(s => {
    const x = s.water[ctx.plan.today]?.pop();
    if (x?.by) drop(s.checks, ctx.plan.today, x.by);
  }),

  // sessions
  prep: d => { closeSheet(); ui.pick = { wk: d.wk, sk: d.sk }; go('prep'); },
  // Group training runs without the app, so this only sends the user off.
  off: () => { closeSheet(); go('today', { replace: true }); toast('בהצלחה! אחרי האימון מסמנים כאן שבוצע.'); },
  start: d => {
    const s = session(d);
    if (!s) return;
    closeSheet();
    audio ||= window.AudioContext ? new AudioContext() : null;
    audio?.resume?.();
    const t = Date.now();
    update(st => { st.active = { wk: d.wk, key: d.sk, start: t, step: 0, restUntil: 0, holdUntil: 0, pausedAt: 0, pausedMs: 0 }; });
    keepAwake();
    go('workout');
  },
  done: d => {
    const s = session(d);
    if (!s) return;
    closeSheet();
    if (d.fin) return complete(d.wk, d.sk);
    change('סומן שבוצע', st => { drop(st.skipped, d.wk, d.sk); put(st.done, d.wk, d.sk, record(s)); });
    buzz(12);
  },
  reopen: d => { closeSheet(); update(s => { drop(s.done, d.wk, d.sk); drop(s.skipped, d.wk, d.sk); }); },
  skip: d => { closeSheet(); change('דילגנו. ממשיכים מהאימון הבא', s => put(s.skipped, d.wk, d.sk, true)); },
  move: d => {
    closeSheet();
    change('האימון הועבר', s => put(s.moved, d.wk, d.sk, +d.day));
  },
  fb: d => {
    const same = state.fb[d.wk] === d.v;
    const text = { easy: 'השבוע הבא יעלה בקצת', ok: 'מצוין, ממשיכים לפי התוכנית', hard: 'השבוע הבא ירד ב-10%', pain: `השבוע הבא: פחות ריצה${ctx.unit.race ? '' : ' ובלי דיונות'}. כאב שחוזר צריך בדיקה.` }[d.v];
    if (same) update(s => { delete s.fb[d.wk]; });
    else change(text, s => { s.fb[d.wk] = d.v; });
  },

  // workout
  'set-done': nextSet,
  'set-back': () => { const a = state.active; a.step = Math.max(0, a.step - 1); a.restUntil = 0; a.holdUntil = 0; save(); drawWorkout(); },
  'rest-skip': () => { state.active.restUntil = 0; save(); drawWorkout(); },
  'rest-more': () => { state.active.restUntil += 15000; save(); drawWorkout(); },
  hold: () => { const a = state.active; a.holdUntil = Date.now() + setsOf(activeSession())[a.step].e.reps * 1000; save(); drawWorkout(); },
  climb: () => { state.active.step++; save(); buzz(15); drawWorkout(); },
  pause: () => {
    const a = state.active;
    if (a.pausedAt) { a.pausedMs += Date.now() - a.pausedAt; a.pausedAt = 0; } else a.pausedAt = Date.now();
    save();
    drawWorkout();
  },
  finish: () => {
    const s = activeSession();
    const a = state.active;
    if (!s) return;
    const sec = Math.round(elapsed(a, Date.now()));
    if (s.k === 'run') return openSheet('finish', { wk: a.wk, sk: a.key, km: s.km, sec });
    closeSheet();
    complete(a.wk, a.key, { sec });
  },
  abandon: () => { closeSheet(); update(s => { s.active = null; }); go('today', { replace: true }); },

  // plan screen
  week: d => { ui.sel = ctx.sel + +d.by; render(); },
  'open-day': d => {
    ui.sel = ctx.plan.weeks.findIndex(w => w.days.some(x => x.iso === d.iso));
    go('plan');
    requestAnimationFrame(() => requestAnimationFrame(() => $(`d-${d.iso}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
  },

  // settings
  theme: d => update(s => { s.theme = d.v; }),
  gear: ({ id }) => { update(s => { if (s.gear[id]) delete s.gear[id]; else s.gear[id] = true; }); buzz(8); },
  calendar: async () => {
    const { ics, events } = planToIcs(ctx.plan, state);
    const ok = await deliver(new File([ics], 'gibbush.ics', { type: 'text/calendar' }));
    if (ok) toast(`${events} אירועים מוכנים. לפתוח את הקובץ ולאשר הוספה ליומן.`);
  },
  'backup-file': () => deliver(new File([JSON.stringify(state)], `gibbush-${iso(today())}.json`, { type: 'application/json' })),
  'backup-copy': async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(state));
      toast('הגיבוי הועתק. לשמור אותו בהערות או לשלוח לעצמך.');
    } catch { toast('ההעתקה לא הצליחה בדפדפן הזה.'); }
  },
  install: async () => {
    if (!ui.prompt) return openSheet('install');
    ui.prompt.prompt();
    ui.prompt = null;
    update(s => { s.seenInstall = true; });
  },
  'install-later': () => update(s => { s.seenInstall = true; }),
  reset: () => { closeSheet(); ui.sel = null; replaceState({ ...emptyState(), theme: state.theme }); go('today'); },
  'new-plan': () => {
    const last = Object.fromEntries(METRICS.map(m => [m.id, series(state, m.id).pop()?.v]));
    const draft = { ...state.inp, ...last, date: '' };
    ui.sel = null;
    replaceState({ ...emptyState(), theme: state.theme, draft, step: 1 });
  },
};

// Phones open the share sheet, computers download.
async function deliver(file) {
  try {
    if (navigator.canShare?.({ files: [file] }) && /android|iphone|ipad/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file] });
      return true;
    }
  } catch (e) {
    if (e.name === 'AbortError') return false;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return true;
}

const form = () => ui.form || state.draft || DEFAULT_INPUT;
const NUMERIC = new Set(['rest', 'run', 'runs', 'pull', 'push', 'kg', 'dist', 'longest', 'wkm', 'rdays']);
function setField(name, value) {
  const v = NUMERIC.has(name) ? (value === '' ? null : +value) : value;
  if (ui.form) {
    ui.form = { ...ui.form, [name]: v };
    renderSheet();
  } else update(s => { s.draft = { ...DEFAULT_INPUT, ...s.draft, [name]: v }; });
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.type === 'submit' && el.closest('form')) return;
  actions[el.dataset.act]?.({ ...el.dataset });
});
document.addEventListener('input', e => {
  const el = e.target;
  if ('week' in el.dataset) {
    if (+el.value !== ctx.sel) buzz(4);
    ui.sel = +el.value;
    render();
  } else if (el.type === 'range' && el.dataset.set) setField(el.dataset.set, el.value);
});
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.type !== 'range' && el.dataset.set) setField(el.dataset.set, el.value);
  if (el.dataset.file === 'restore' && el.files[0]) restore(await el.files[0].text());
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  if (f.dataset.form === 'hour' && toMin(data.hour) != null) {
    closeSheet();
    update(s => { s.hours[ctx.plan.today] = data.hour; });
  }
  if (f.dataset.form === 'finish') {
    const km = Math.min(200, Math.max(0, +data.km || 0));
    const sec = ui.sheet.data.sec;
    closeSheet();
    complete(f.dataset.wk, f.dataset.sk, { km, sec });
  }
  if (f.dataset.form === 'restore') restore(data.text);
});

function restore(text) {
  const msg = $('restore-msg');
  let raw = null;
  try { raw = JSON.parse(text); } catch { /* handled below */ }
  const ok = raw && cleanInput(raw.inp)?.unit && raw.created;
  if (!ok) { if (msg) msg.textContent = 'זה לא נראה כמו גיבוי של האפליקציה.'; return; }
  closeSheet();
  ui.reveal = false;
  replaceState(raw);
  toast('הנתונים שוחזרו');
}

/* ---------- start ---------- */

onChange(() => render());
watchTheme(() => render());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.prompt = e; if (state.inp) render(); });
// Keeps "in 40 minutes" and the sky honest while the screen stays open.
setInterval(() => { if (document.visibilityState === 'visible' && route !== 'workout' && !ui.sheet && state.inp && !ui.reveal) render(); }, 30000);

function boot(data) {
  load(data?.state);
  // Weeks that are over are kept as they were, so an update to the app never rewrites them.
  if (state.inp) { freezePast(state, today()); save(); }
  route = readRoute();
  if (state.active && state.inp) route = 'workout';
  render();
  window.claude?.hot?.snapshot?.(() => ({ state }));
}
const hot = window.claude?.hot;
if (hot?.ready) hot.ready(boot);
else boot(hot?.data);

if ('serviceWorker' in navigator && !embedded && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
