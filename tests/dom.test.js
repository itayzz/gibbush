// Tests that need a real browser: redrawing the page, and the lists of files the app is made of.
import { test, eq, ok, results } from './harness.js';
import { morph } from '../js/html.js';

test('ציור מחדש שומר על שדות, הרחבות פתוחות וציורים', () => {
  const el = document.createElement('div');
  const view = (v, extra = '') => `<label>x<input type="range" min="0" max="10" value="${v}"></label>${extra}<details data-key="d"><summary>s</summary><p>${v}</p></details><div data-key="pic" data-keep></div>`;
  morph(el, view(3));
  const input = el.querySelector('input');
  const details = el.querySelector('details');
  details.open = true;
  el.querySelector('[data-key=pic]').innerHTML = '<svg></svg>';
  morph(el, view(7, '<p>new</p>'));
  ok(el.querySelector('input') === input && input.value === '7', 'the field is the same one, with the new value');
  ok(el.querySelector('details') === details && details.open && details.textContent === 's7');
  ok(el.querySelector('[data-key=pic] svg'), 'a drawing is left alone');
  morph(el, view(7));
  eq(el.querySelectorAll(':scope > p').length, 0);
});

// Every module the app imports has to be saved for offline use and preloaded, or it will be missing one day.
export async function checkFiles() {
  const name = 'כל קובצי האפליקציה נשמרים לעבודה בלי אינטרנט';
  try {
    const read = async f => { const r = await fetch(new URL(`../${f}`, import.meta.url)); if (!r.ok) throw new Error(`${f} is missing`); return r.text(); };
    const seen = new Set();
    const visit = async f => {
      if (seen.has(f)) return;
      seen.add(f);
      const code = await read(f);
      await Promise.all([...code.matchAll(/from '(\.[^']+)'/g)].map(m => visit(new URL(m[1], `https://x/${f}`).pathname.slice(1))));
    };
    await visit('js/app.js');
    const saved = [...(await read('sw.js')).matchAll(/'((?:js|css|icons)\/[^']+)'/g)].map(m => m[1]);
    const preloaded = [...(await read('index.html')).matchAll(/modulepreload" href="([^"]+)"/g)].map(m => m[1]);
    eq(saved.filter(f => f.startsWith('js/')).sort(), [...seen].sort(), 'sw.js:');
    eq(preloaded.sort(), [...seen].sort(), 'index.html:');
    await Promise.all(saved.map(read));
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
  }
}
