// Colours follow the selection type and the light or dark setting.
import { mix } from './scene.js';
import { unitOf } from './units.js';

const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
// Inside claude.ai the page around us sets data-theme, and "auto" follows that instead of the device.
let host = root.dataset.host || null;
let choice = 'auto';
let applied = root.dataset.theme || null;

export const isDark = () => root.dataset.theme === 'dark';

export function applyTheme(next, inp) {
  choice = next;
  const dark = choice === 'dark' || (choice === 'auto' && (host ? host === 'dark' : system.matches));
  applied = dark ? 'dark' : 'light';
  if (root.dataset.theme !== applied) root.dataset.theme = applied;
  const u = unitOf(inp);
  const set = (k, v) => root.style.setProperty(k, v);
  set('--main', u.main);
  set('--deep', u.deep);
  set('--tint', dark ? u.soft : u.main);
  if (dark) {
    // The prototype's night colours for the navy unit, and the same idea in the other units' hues.
    const sea = u.main === '#0b5470';
    set('--bg', sea ? '#071a22' : mix(mix(u.deep, '#10161b', 0.3), '#000000', 0.4));
    set('--card', sea ? '#0e2833' : mix(mix(u.deep, '#1b252c', 0.35), '#000000', 0.08));
    set('--line', sea ? '#1d3f4d' : mix(mix(u.deep, '#45545e', 0.35), '#ffffff', 0.06));
    set('--soft', sea ? '#0b222c' : mix(mix(u.deep, '#141c22', 0.35), '#000000', 0.24));
  } else for (const k of ['--bg', '--card', '--line', '--soft']) root.style.removeProperty(k);
}

export function watchTheme(redraw) {
  system.addEventListener?.('change', () => choice === 'auto' && !host && redraw());
  new MutationObserver(() => {
    const v = root.dataset.theme || null;
    if (v === applied) return;
    host = v;
    redraw();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}
