// Makes the app open without internet. Fresh files are used whenever the network answers in time,
// and the saved copy steps in when it does not.
const CACHE = 'gibbush-v1';
const FONTS = 'gibbush-fonts';
const WAIT = 2500;
const FILES = [
  './', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/calendar.js', 'js/checklist.js', 'js/dates.js', 'js/gear.js', 'js/html.js', 'js/icons.js', 'js/plan.js',
  'js/scene.js', 'js/schedule.js', 'js/store.js', 'js/theme.js', 'js/ultra.js', 'js/units.js',
  'js/views/fields.js', 'js/views/me.js', 'js/views/onboarding.js', 'js/views/parts.js', 'js/views/planner.js',
  'js/views/prep.js', 'js/views/progress.js', 'js/views/sheets.js', 'js/views/today.js', 'js/views/workout.js',
  'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('gibbush-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) e.respondWith(savedFirst(request));
  else if (url.origin === location.origin) e.respondWith(freshFirst(request));
});

async function freshFirst(request) {
  const cache = await caches.open(CACHE);
  // Every page address is the same app, whatever comes after the question mark.
  const saved = () => (request.mode === 'navigate' ? cache.match('./') : cache.match(request, { ignoreSearch: true }));
  const network = fetch(request).then(r => {
    if (r.ok && request.mode !== 'navigate') cache.put(request, r.clone());
    return r;
  });
  network.catch(() => {});
  const slow = new Promise(resolve => setTimeout(resolve, WAIT));
  try {
    const first = await Promise.race([network, slow]);
    if (first && (first.ok || first.status < 500)) return first;
  } catch { /* offline */ }
  return (await saved()) || network;
}

// Fonts never change under the same address.
async function savedFirst(request) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok || r.type === 'opaque') cache.put(request, r.clone());
  return r;
}
