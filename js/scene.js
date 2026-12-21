// The landscape. The sky follows the real time of day, the background belongs to the selection type,
// and the dune in front is the plan itself: its ridge is the training load, week by week.
import { esc } from './html.js';

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => {
  const A = rgb(a);
  const B = rgb(b);
  return hex(A.map((x, i) => x + (B[i] - x) * t));
};
const n1 = x => x.toFixed(1);

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/* ---------- sky ---------- */

// Sunrise and sunset for Israel's latitude, close enough for a picture.
export function sunTimes(d) {
  const day = (d - new Date(d.getFullYear(), 0, 1)) / 864e5;
  const rad = Math.PI / 180;
  const decl = -23.44 * Math.cos((2 * Math.PI * (day + 11)) / 365) * rad;
  const half = Math.acos(clamp(-Math.tan(32 * rad) * Math.tan(decl), -1, 1)) / rad / 15;
  const noon = 12 - d.getTimezoneOffset() / 60 - 34.8 / 15;
  return { rise: noon - half, set: noon + half };
}

export function skyAt(d, unit) {
  const { rise, set } = sunTimes(d);
  const h = d.getHours() + d.getMinutes() / 60;
  const up = Math.min(h - rise, set - h); // hours since sunrise or until sunset, negative at night
  const stops = [
    [-1.4, mix(unit.deep, '#000000', 0.5), mix(unit.deep, '#000000', 0.12), mix(unit.main, '#000000', 0.2)],
    [-0.5, mix(unit.deep, '#160c2c', 0.4), mix(unit.main, '#5c3868', 0.55), '#c86b5b'],
    [0.2, mix(unit.main, '#0b1c33', 0.28), mix(unit.main, '#cf6f5b', 0.45), '#ffb97c'],
    [1.4, unit.main, mix(unit.main, '#ffffff', 0.2), '#f5dcae'],
    [2.8, unit.main, mix(unit.main, '#ffffff', 0.28), mix(unit.main, '#ffffff', 0.72)],
  ];
  let i = 0;
  while (i < stops.length - 2 && up > stops[i + 1][0]) i++;
  const t = clamp((up - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
  const at = k => mix(stops[i][k], stops[i + 1][k], t);
  const isDay = h >= rise && h <= set;
  const night = 24 - (set - rise);
  const path = isDay ? (h - rise) / (set - rise) : ((h - set + 24) % 24) / night;
  return { top: at(1), mid: at(2), low: at(3), dark: clamp((0.3 - up) / 1.6), isDay, path };
}

// `hor` is where the horizon is, 0..1 of the height. The warm part of the sky sits right above it.
export const skyCss = (s, hor = 0.6) => `linear-gradient(180deg, ${s.top} 0%, ${s.mid} ${Math.round(hor * 72)}%, ${s.low} ${Math.round(hor * 100)}%)`;

/* ---------- background, by selection type ---------- */

function noise(seed, step, soft = true) {
  const r = seeded(seed);
  const v = Array.from({ length: 97 }, r);
  return x => {
    const p = x / step + 40;
    const i = Math.floor(p);
    const f = p - i;
    const t = soft ? f * f * (3 - 2 * f) : f;
    const a = v[((i % 97) + 97) % 97];
    return a + (v[(((i + 1) % 97) + 97) % 97] - a) * t;
  };
}
const SHAPES = {
  hills: s => { const a = noise(s, 130); const b = noise(s + 9, 52); return x => a(x) * 0.7 + b(x) * 0.3; },
  peaks: s => { const a = noise(s, 74, false); const b = noise(s + 5, 27, false); const c = noise(s + 8, 9, false); return x => a(x) * 0.66 + b(x) * 0.25 + c(x) * 0.09; },
  mesa: s => { const a = noise(s, 105); const b = noise(s + 3, 34); return x => clamp((a(x) - 0.4) * 6.5) * 0.72 + b(x) * 0.1 + a(x) * 0.16; },
  dunes: s => { const a = noise(s, 160); return x => 0.35 * a(x) + 0.65 * (1 - Math.abs(Math.sin(x / 88 + s))) ** 1.3; },
};
function ridge(W, H, base, amp, f, step = 5) {
  let d = `M${W + step} ${H}`;
  for (let x = W + step; x >= -step; x -= step) d += `L${x} ${n1(base - amp * f(x))}`;
  return d + `L${-step} ${H}Z`;
}

function layers(shape, W, H, hor, amp, sky, unit, seeds) {
  const lit = mix(unit.ground, unit.deep, sky.dark * 0.82);
  return seeds.map((seed, i) => {
    const depth = (i + 1) / seeds.length;
    const fill = mix(sky.low, lit, 0.22 + 0.62 * depth);
    return `<path d="${ridge(W, H, hor + i * amp * 0.34, amp * (1 - i * 0.16), SHAPES[shape](seed))}" fill="${fill}"/>`;
  }).join('');
}

function wavePath(W, y, len, amp) {
  let d = `M${-len} ${n1(y)}`;
  for (let x = -len; x < W + len; x += len) d += `q${len / 4} ${-amp} ${len / 2} 0t${len / 2} 0`;
  return d;
}

function sea(W, H, hor, sky, unit, sunX) {
  const far = mix(mix(unit.main, sky.low, 0.42), '#000000', sky.dark * 0.35);
  const near = mix(mix(unit.main, '#0a2c3b', 0.2), '#000000', sky.dark * 0.45);
  const glint = mix(sky.low, '#ffffff', 0.55);
  let out = `<defs><linearGradient id="sea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${far}"/><stop offset="1" stop-color="${near}"/></linearGradient></defs>
    <rect y="${n1(hor)}" width="${W}" height="${n1(H - hor)}" fill="url(#sea)"/>`;
  for (let i = 0; i < 9; i++) {
    const y = hor + 4 + i * i * 0.9 + i * 3;
    const w = 12 + i * 6 + (i % 2) * 14;
    out += `<rect x="${n1(sunX - w / 2 + (i % 3) * 5 - 5)}" y="${n1(y)}" width="${w}" height="${1.4 + i * 0.12}" rx="1" fill="${glint}" opacity="${n1(0.75 - i * 0.06)}"/>`;
  }
  const swell = mix(near, '#ffffff', 0.28);
  [[14, 84, 3, 23], [34, 122, 4.5, 31], [60, 168, 6, 41]].forEach(([dy, len, amp, sec], i) => {
    out += `<g class="drift" style="--len:${len}px;animation-duration:${sec}s;animation-delay:-${(Date.now() / 1000) % sec}s"><path d="${wavePath(W, hor + dy, len, amp)}" fill="none" stroke="${swell}" stroke-width="${1.2 + i * 0.5}" opacity="${0.55 - i * 0.08}"/></g>`;
  });
  return out;
}

function trees(W, base, amp, f, fill, seed) {
  const r = seeded(seed);
  let out = '';
  for (let x = 12; x < W; x += 14 + r() * 34) {
    const y = base - amp * f(x);
    const s = 3.5 + r() * 4.5;
    out += `<ellipse cx="${n1(x)}" cy="${n1(y - s * 0.7)}" rx="${n1(s)}" ry="${n1(s * 0.82)}" fill="${fill}"/>`;
  }
  return out;
}

function clouds(W, y, sky, seed) {
  const r = seeded(seed);
  const fill = mix(sky.low, '#ffffff', 0.45 * (1 - sky.dark));
  let d = `M${W + 30} ${y + 60}L${W + 30} ${y}`;
  for (let x = W + 30; x > -30;) {
    const w = 26 + r() * 46;
    d += `q${-w * 0.1} ${-w * (0.34 + r() * 0.3)} ${-w} ${n1(r() * 4 - 2)}`;
    x -= w;
  }
  return `<path d="${d}L-40 ${y + 60}Z" fill="${fill}" opacity=".78"/>`;
}

function background(unit, W, H, hor, sky, sunX, scale = 1) {
  const amp = 58 * scale;
  if (unit.land === 'sea') return sea(W, H, hor, sky, unit, sunX);
  if (unit.land === 'peaks') return layers('peaks', W, H, hor + 8, amp * 1.5, sky, unit, [21, 34, 55]);
  if (unit.land === 'mesa') return layers('mesa', W, H, hor + 6, amp, sky, unit, [13, 41, 87]);
  if (unit.land === 'dunes') return layers('dunes', W, H, hor + 6, amp, sky, unit, [3, 8, 14]);
  if (unit.land === 'clouds') return layers('peaks', W, H, hor + 14, amp * 1.25, sky, unit, [71, 29]) + clouds(W, hor + 16 * scale, sky, 5) + clouds(W, hor + 34 * scale, sky, 17);
  if (unit.land === 'green') {
    const f = SHAPES.hills(77);
    const dark = mix(mix(unit.ground, '#22350f', 0.5), unit.deep, sky.dark * 0.8);
    return layers('hills', W, H, hor + 4, amp, sky, unit, [23, 61]) + trees(W, hor + amp * 0.62, amp * 0.7, f, dark, 9) + `<path d="${ridge(W, H, hor + amp * 0.62, amp * 0.7, f)}" fill="${mix(mix(unit.ground, unit.deep, 0.18), unit.deep, sky.dark * 0.8)}"/>`;
  }
  return layers('hills', W, H, hor + 4, amp, sky, unit, [19, 47, 83]);
}

// `top` is the highest the sun or moon climbs. No stars where `quiet` says there is text.
function skyBody(W, hor, sky, top, quiet, text) {
  const arc = Math.sin(Math.PI * sky.path);
  const x = W * (0.3 - 0.16 * sky.path);
  let y = hor - 6 - arc * (hor - 6 - top);
  if (text && x + 30 > text.x && y > text.top - 34 && y < text.bottom + 28) y = Math.min(hor - 6, text.bottom + 28);
  let stars = '';
  if (sky.dark > 0.35) {
    const r = seeded(99);
    for (let i = 0; i < Math.min(90, W / 7); i++) {
      const sx = r() * W;
      const sy = r() * hor * 0.92;
      const star = `<circle cx="${n1(sx)}" cy="${n1(sy)}" r="${n1(0.5 + r() * 0.9)}" fill="#fff" opacity="${((0.25 + r() * 0.65) * sky.dark).toFixed(2)}"/>`;
      if (!quiet(sx, sy)) stars += star;
    }
  }
  const body = sky.isDay
    ? `<circle cx="${n1(x)}" cy="${n1(y)}" r="64" fill="url(#glow)"/><circle cx="${n1(x)}" cy="${n1(y)}" r="19" fill="${mix('#fff6dc', '#ffd19a', 1 - arc)}"/>`
    : `<circle cx="${n1(x)}" cy="${n1(y)}" r="46" fill="url(#glow)" opacity=".5"/><path transform="translate(${n1(x)} ${n1(y)}) rotate(-24)" d="M5 -14.1A15 15 0 1 0 5 14.1A14.5 14.5 0 0 1 5 -14.1Z" fill="#f4efe0"/>`;
  return {
    x,
    svg: `<defs><radialGradient id="glow"><stop offset="0" stop-color="#fff3d2" stop-opacity=".75"/><stop offset=".35" stop-color="#ffe3b0" stop-opacity=".28"/><stop offset="1" stop-color="#ffe3b0" stop-opacity="0"/></radialGradient></defs>${stars}${body}`,
  };
}

/* ---------- the dune ---------- */

// Smooth curve through points that never overshoots them.
function monotone(xs, ys) {
  const n = xs.length;
  const d = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])));
  return x => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = clamp((x - xs[i]) / h);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// The load curve over time 0..1, one value per week, ending low at the selection day.
export function loadCurve(weeks) {
  const max = Math.max(...weeks.map(w => w.load), 1);
  const v = weeks.map(w => 0.12 + 0.88 * (w.load / max));
  const n = weeks.length;
  const xs = [0, ...v.map((_, i) => (i + 0.5) / n), 1];
  const ys = [v[0] * 0.72, ...v, Math.min(0.16, v[n - 1])];
  return monotone(xs, ys);
}

// Rounds a curve a little, so two equal weeks look like one crest and not like a table top.
const soften = (curve, r) => t => (curve(clamp(t - r)) + 2 * curve(clamp(t - r / 2)) + 3 * curve(t) + 2 * curve(clamp(t + r / 2)) + curve(clamp(t + r))) / 9;

function duneShape(W, H, left, right, low, amp, curve, wobble = 2.2) {
  const n = noise(31, 26);
  const yAt = x => low - amp * curve(clamp((W - right - x) / (W - left - right))) - n(x) * wobble;
  const pts = [];
  for (let x = W + 4; x >= -4; x -= 4) pts.push([x, yAt(x)]);
  const d = `M${W + 4} ${H + 2}` + pts.map(p => `L${p[0]} ${n1(p[1])}`).join('') + `L-4 ${H + 2}Z`;
  const line = 'M' + pts.map(p => `${p[0]} ${n1(p[1])}`).join('L');
  return { yAt, pts, d, line };
}

// The shaded side of every crest, which is what makes it read as sand and not as a chart.
// It follows the ridge down to the valley, then the ground back, then an S-shaped crest line up.
function shade(pts, H) {
  let out = '';
  for (let i = 3; i < pts.length - 3; i++) {
    const y = pts[i][1];
    if (!(y < pts[i - 1][1] && y <= pts[i + 1][1])) continue;
    let j = i;
    while (j < pts.length - 1 && pts[j + 1][1] >= pts[j][1]) j++;
    let k = i;
    while (k > 0 && pts[k - 1][1] >= pts[k][1]) k--;
    if (Math.max(pts[j][1] - y, pts[k][1] - y) < 5) continue;
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[j];
    const w = Math.max(30, x0 - x1);
    const yb = Math.min(H, y1 + 12 + (y1 - y0) * 0.32);
    const side = pts.slice(i, j + 1).map(p => `L${p[0]} ${n1(p[1])}`).join('');
    out += `<path d="M${x0} ${n1(y0)}${side}C${n1(x1 + w * 0.16)} ${n1(y1 + (yb - y1) * 0.75)} ${n1(x0 - w * 0.4)} ${n1(yb)} ${n1(x0 + w * 0.16)} ${n1(yb)}C${n1(x0 + w * 0.3)} ${n1(y0 + (yb - y0) * 0.7)} ${n1(x0 - w * 0.2)} ${n1(y0 + (yb - y0) * 0.42)} ${x0} ${n1(y0)}Z" fill="url(#shade)"/>`;
  }
  return out;
}

// Everything behind the hero. `pos` is how far along the plan today is, 0..1.
// `foot` is how much flat sand is left under the dune, for a button to stand on.
export function heroScene(W, H, { unit, date, weeks, pos, flag, draw = false, foot = 12, text = null, dim = false }) {
  const sky = skyAt(date, unit);
  const tall = foot > 40;
  const hor = H * (tall ? 0.56 : 0.6);
  const body = skyBody(W, hor, sky, tall ? H * 0.4 : 58, tall ? (x, y) => y > H * 0.07 && y < H * 0.37 : (x, y) => y < 200 && x > W * 0.24, text);
  const curve = soften(loadCurve(weeks), 0.62 / weeks.length);
  const amp = tall ? Math.min(210, H * 0.25) : Math.min(118, H * 0.31);
  const low = H - foot;
  const dune = duneShape(W, H, 30, 22, low, amp, curve);
  const xAt = t => W - 22 - t * (W - 52);
  const back = noise(63, 150);
  const backD = ridge(W, H, low - 6, amp * 0.95, x => 0.18 + 0.62 * back(x + 60));
  const lit = mix(mix('#e0c48a', sky.low, 0.22), unit.deep, sky.dark * 0.8);
  // On a dark screen the dune in front is in shade, so the sand behind it is too.
  const sand = dim ? mix(lit, mix(unit.deep, '#4c4a3c', 0.6), 0.6) : lit;

  let prints = '';
  const px = xAt(pos);
  for (let x = xAt(0), i = 0; x > px + 10; x -= 10, i++) prints += `<ellipse cx="${n1(x)}" cy="${n1(dune.yAt(x) + 6 + (i % 2) * 4)}" rx="2.7" ry="1.5"/>`;
  const fx = xAt(1);
  const fy = dune.yAt(fx);
  const my = dune.yAt(px);

  return {
    sky,
    css: skyCss(sky, hor / H),
    svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="sh0"/><stop offset="1" class="sh1"/></linearGradient>
        <linearGradient id="dune" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n1(low - amp)}" y2="${n1(Math.min(H, low + foot * 0.6))}"><stop offset="0" class="dn0"/><stop offset="1" class="dn1"/></linearGradient></defs>
      ${body.svg}
      ${background(unit, W, H, hor, sky, body.x)}
      <path d="${backD}" fill="${sand}"/>
      <path class="dune" d="${dune.d}"/>
      ${shade(dune.pts, H)}
      <path class="rim${draw ? ' draw' : ''}" pathLength="1" d="${dune.line}"/>
      <g class="prints">${prints}</g>
      <g class="flag${draw ? ' pop' : ''}" transform="translate(${n1(fx)} ${n1(fy)})"><path class="pole" d="M0 4V-40"/><path class="cloth" d="M0 -40C8 -45 15 -35 25 -39L20 -31L25 -23C15 -20 8 -29 0 -25Z"/></g>
      ${pos < 0.985 ? `<g class="me-dot" transform="translate(${n1(px)} ${n1(my - 1)})"><circle class="ping" r="7"/><circle r="7.500" class="halo"/><circle r="5" class="core"/></g>` : ''}
    </svg>
    ${flag ? `<span class="flag-date" style="left:${n1(fx + 6)}px;top:${n1(fy - 64)}px">${esc(flag)}</span>` : ''}`,
  };
}

// A small picture of a selection type's landscape, at golden hour.
export function thumb(unit, id) {
  const W = 170;
  const H = 104;
  const sky = { top: unit.main, mid: mix(unit.main, '#ffffff', 0.22), low: '#f6d9a8', dark: 0, isDay: true, path: 0.8 };
  const curve = monotone([0, 0.3, 0.55, 0.8, 1], [0.2, 0.55, 0.32, 0.8, 0.45]);
  const dune = duneShape(W, H, 0, 0, H + 6, 34, curve, 1);
  const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="t-${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset=".5" stop-color="${sky.mid}"/><stop offset=".74" stop-color="${sky.low}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#t-${id})"/><circle cx="42" cy="38" r="10" fill="#fff1cf"/>
    ${background(unit, W, H, 62, sky, 42, 0.62)}
    <path d="${dune.d}" fill="#ecdcb6"/></svg>`;
  return svg.replaceAll('id="sea"', `id="sea-${id}"`).replaceAll('url(#sea)', `url(#sea-${id})`);
}

/* ---------- the plan as a dune, coloured by phase ---------- */

export function phaseDune(W, H, { weeks, colors, selected, pos }) {
  const n = weeks.length;
  const curve = loadCurve(weeks);
  const low = H - 26;
  const shape = duneShape(W, low, 0, 0, low, H - 74, curve, 0);
  const col = i => W - ((i + 1) * W) / n;
  const w = W / n;
  const clipId = 'pd-clip';
  const bands = weeks.map((x, i) => `<rect x="${n1(col(i))}" y="0" width="${n1(w + 0.6)}" height="${low}" fill="${colors[x.ph]}"/>`).join('');
  const ticks = weeks.map((x, i) => (i ? `<rect x="${n1(col(i) + w - 0.75)}" y="0" width="1.500" height="${low}" class="gap"/>` : '')).join('');
  const sx = col(selected);
  const cx = sx + w / 2;
  const top = shape.yAt(cx);
  const px = W - pos * W;
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
    <defs><clipPath id="${clipId}"><path d="${shape.d}"/></clipPath></defs>
    <g clip-path="url(#${clipId})">${bands}${ticks}<rect class="dim" x="${W}" y="0" width="0" height="${low}"/>
      <rect class="dim" x="0" y="0" width="${n1(Math.max(0, sx))}" height="${low}"/><rect class="dim" x="${n1(sx + w)}" y="0" width="${n1(Math.max(0, W - sx - w))}" height="${low}"/></g>
    <path class="stem" d="M${n1(cx)} ${n1(top - 4)}V${n1(Math.max(26, top - 16))}"/>
    <circle class="now" cx="${n1(px)}" cy="${low + 9}" r="4"/>
  </svg><span class="pd-top" style="left:${n1(clamp(cx, 52, W - 52))}px;top:${n1(Math.max(0, top - 52))}px"></span>`;
}
