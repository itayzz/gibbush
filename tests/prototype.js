// The original prototype's plan(), copied as it was, with "today" passed in instead of read from the clock.
// It is the reference for the rules: plan.test.js checks that the new code still gives the same training.
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const diff = (a, b) => Math.round((b - a) / 864e5);
const r05 = x => Math.round(x * 2) / 2;
const parseDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const secs = t => { const m = /^(\d{1,2})[:.](\d{1,2})$/.exec(String(t).trim()); return m ? m[1] * 60 + +m[2] : NaN; };

export function prototypePlan(inp, fbs, today) {
  let start = addD(today, (7 - today.getDay()) % 7);
  const gib = parseDate(inp.date);
  if (!gib) return { err: 'date' };
  let total = diff(start, gib);
  if (total < 10) return { err: 'close' };
  let N = Math.ceil((total + 1) / 7);
  if (N > 30) { N = 30; start = addD(addD(gib, -gib.getDay()), -29 * 7); }
  const s2 = secs(inp.run);
  const lvl = isNaN(s2) ? 1 : s2 <= 480 ? 3 : s2 <= 540 ? 2 : s2 <= 600 ? 1 : 0;
  const tw = N >= 6 ? 2 : 1, rest = N - tw, nb = Math.round(rest * .4), nbu = Math.round(rest * .35);
  const phase = w => w < nb ? 'base' : w < nb + nbu ? 'build' : w < rest ? 'peak' : 'taper';
  const phStart = { base: 0, build: nb, peak: nb + nbu, taper: rest };
  const longStart = Math.max(3, [4, 5, 6, 7][lvl] - (inp.runs === '0' ? 1 : 0)), cap = [9, 10, 12, 13][lvl];
  const pull = Math.max(1, +inp.pull || 1), push = Math.max(5, +inp.push || 5);
  const swim0 = { none: 0, basic: 600, strong: 1000 }[inp.swim] || 0, swimCap = inp.swim === 'strong' ? 2000 : 1500;
  const restDay = +inp.rest, G = new Set(inp.group.map(Number));
  let prog = 0, adj = 1, peakLong = longStart;
  const weeks = [], tot = { km: 0, swim: 0, extra: 0 };

  for (let w = 0; w < N; w++) {
    const ph = phase(w), pIn = w - phStart[ph];
    const newNext = w + 1 < rest && phase(w + 1) !== ph;
    const deload = ph !== 'taper' && w < rest - 1 && ((w % 4 === 3 && pIn > 0) || (w % 4 === 2 && newNext));
    const fb = fbs[w - 1]; let runF = 1;
    if (fb === 'easy') adj *= 1.08;
    if (fb === 'hard') adj *= .9;
    if (fb === 'pain') { runF = .6; }
    adj = Math.min(1.2, Math.max(.75, adj));
    let L;
    if (ph === 'taper') L = peakLong * (w === N - 1 ? .45 : .65);
    else { const full = Math.min(cap, longStart + .75 * prog); L = full * (deload ? .7 : 1); if (!deload) peakLong = full; }
    L = Math.max(3, r05(L * adj * runF));
    const R2 = Math.max(3, r05(L * .65));
    const reps = n => Math.max(1, Math.round(n * .6) + Math.floor(prog / 2));
    const sets = ph === 'taper' ? 3 : ph === 'peak' ? 6 : 5;
    const sw = Math.round(Math.min(swimCap, swim0 + 100 * prog) * (deload ? .7 : 1) * (ph === 'taper' ? .6 : 1) * adj / 50) * 50;

    const ss = [{ k: 'run', id: 'long', km: L, l: 2 },
      { k: 'swim', m: sw, l: 1 },
      ...(w < N - 1 ? [{ k: 'str', id: 'A', sets, pull: reps(pull), push: reps(push), l: 1 }] : [])];
    if (w < N - 1) ss.push({ k: 'run', id: 'r2', km: R2, l: 1.5 });
    if (inp.gdunes === 'no' && (ph === 'build' || ph === 'peak') && !deload && fb !== 'pain')
      ss.push(ph === 'peak' ? { k: 'dune', climbs: Math.min(10, 5 + pIn), l: 2.5 } : { k: 'dune', climbs: Math.min(12, 6 + pIn), l: 2.5 });
    if (ph !== 'taper') ss.push({ k: 'str', id: 'B', l: 1 });
    if ((ph === 'build' || ph === 'peak') && !deload) ss.push({ k: 'swim', m: sw, l: 1 });

    const days = [];
    for (let d = 0; d < 7; d++) { const dt = addD(start, w * 7 + d), left = diff(dt, gib); days.push({ dt, left, g: G.has(d) && left > 2, gOrig: G.has(d), s: [], load: G.has(d) && left > 2 ? 3 : 0 }); }
    const isRunny = x => x && x.s.some(y => y.k === 'run' || y.k === 'dune');
    for (const it of ss) {
      let best = -1, bc = 1e9;
      days.forEach((x, d) => {
        if (x.left < 3 || d === restDay) return;
        let c = x.load * 2;
        if (x.s.some(y => y.k === it.k)) c += 6;
        const pg = d > 0 && days[d - 1].g, ng = d < 6 && days[d + 1].g;
        if (it.k === 'run' || it.k === 'dune') {
          if (x.g) c += 6;
          if (ng) c += it.id === 'long' ? 2 : 1;
          if (pg) c += 1;
          if (it.k === 'dune' && (pg || ng)) c += 2;
          if (isRunny(days[d - 1]) || isRunny(days[d + 1])) c += 2;
        } else if (x.g) c += 2;
        if (c < bc) { bc = c; best = d; }
      });
      if (best < 0) continue;
      days[best].s.push(it); days[best].load += it.l;
      tot.extra++; if (it.km) tot.km += it.km; if (it.k === 'swim') tot.swim++;
    }
    weeks.push({ w, ph, deload, days, L });
    if (ph !== 'taper' && !deload) prog++;
  }
  return { N, start, gib, weeks, tot, nb, nbu, rest, tw };
}
