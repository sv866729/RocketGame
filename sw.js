// Network first, with a saved copy as the fallback: a push to GitHub Pages shows
// up on the next launch with no version number to bump, and the app opens offline.
const CACHE = 'orbit-yard';
const SHELL = [ // every file the app needs; one wrong name here turns offline off
  './', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/store.js', 'js/install.js', 'js/ui.js', 'js/bodies.js', 'js/orbit.js', 'js/parts.js', 'js/sim.js', 'js/plan.js', 'js/designs.js', 'js/draw.js', 'js/art.js', 'js/stages.js', 'js/gear.js', 'js/sound.js', 'js/build.js', 'js/fly.js',
  'icons/icon-180.png', 'icons/icon-192.png',
];
const PATIENCE = 2500; // ms to wait on a weak signal before using the saved copy

self.addEventListener('install', (event) => {
  const files = SHELL.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const url = request.url.split(/[?#]/)[0];
  const fresh = fetch(request.url, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(url, response.clone()).catch(() => {});
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));

  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(url);
    if (!saved) return fresh;
    const timeout = new Promise((resolve) => setTimeout(resolve, PATIENCE, saved));
    return Promise.race([fresh.then((r) => (r.ok ? r : saved), () => saved), timeout]);
  })());
});
