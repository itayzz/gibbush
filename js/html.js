// Template helpers. Views return HTML strings; morph() applies them without rebuilding the page,
// so transitions keep running and focus, scroll and open <details> survive.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

// Parts that must read left to right inside Hebrew: 5×21, +200, −40%.
const LTR = /[+−]\d[\d.,]*%?|\d[\d.,:]*(?:\s?[–×]\s?\d[\d.,:]*)+/g;
export const tx = s => esc(s).replace(LTR, m => `<bdi dir="ltr">${m}</bdi>`);

export const when = (cond, html) => (cond ? (typeof html === 'function' ? html() : html) : '');
export const map = (list, fn) => list.map(fn).join('');
export const count = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

const keyOf = n => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

export function morph(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  syncChildren(el, t.content);
}

function syncChildren(a, b) {
  const keyed = new Map();
  for (const n of a.childNodes) if (keyOf(n)) keyed.set(keyOf(n), n);
  let cur = a.firstChild;
  for (const n of [...b.childNodes]) {
    const k = keyOf(n);
    const m = k ? keyed.get(k) : cur && !keyOf(cur) ? cur : null;
    if (m && alike(m, n)) {
      if (m === cur) cur = cur.nextSibling;
      else a.insertBefore(m, cur);
      syncNode(m, n);
    } else a.insertBefore(n, cur);
  }
  while (cur) {
    const next = cur.nextSibling;
    cur.remove();
    cur = next;
  }
}

function syncNode(m, n) {
  if (m.nodeType !== 1) {
    if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue;
    return;
  }
  // data-keep marks an element whose content is drawn by its own code.
  if (m.hasAttribute('data-keep') && n.hasAttribute('data-keep')) return;
  for (const { name, value } of [...n.attributes]) {
    if (m.getAttribute(name) === value) continue;
    m.setAttribute(name, value);
    if (name === 'value' && 'value' in m) m.value = value;
  }
  for (const { name } of [...m.attributes]) {
    if (!n.hasAttribute(name) && !(name === 'open' && m.nodeName === 'DETAILS')) m.removeAttribute(name);
  }
  syncChildren(m, n);
}
