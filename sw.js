// Keeps the page working offline. Raise VERSION whenever files change.
const VERSION = 'tito-1';
const FILES = ['./', 'index.html', 'css/style.css', 'fonts/jost.woff2', 'js/model.js', 'js/store.js', 'js/clock.js', 'js/text.js', 'js/app.js', 'lang/en.js', 'lang/es.js', 'lang/se.js', 'lang/eu.js', 'lang/fr.js', 'lang/de.js', 'lang/ja.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tito-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Fresh from the network when there is one, from the cache when there isn't.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r ?? (e.request.mode === 'navigate' ? c.match('index.html') : Response.error())))));
});
