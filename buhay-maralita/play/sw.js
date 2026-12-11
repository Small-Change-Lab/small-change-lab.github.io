// sw.js — The website's service worker: it makes the game a real installable app on phones (Chrome's "Install app"),
// and lets it open without internet after one visit.
//
// Network first: when online, every file comes fresh from the site (the page is revalidated, not taken from the
// browser's 10-minute cache), so a new release is used at once. A copy of each file is kept, and used only offline.
// Old game bundles (js/game.<hash>.js), and old copies of a css file stamped ?v=<hash>, are removed from the copy when a new one arrives.
// Registered by js/device.js on https only, and never inside the Android app (Capacitor).
'use strict';

const CACHE = 'buhay-play';
const BUNDLE = /\/js\/game\.[0-9a-f]+\.js$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** Keep a copy for offline. Failing (a full disk, say) must never cost the player the file itself. */
async function keep(req, copy) {
  try {
    const cache = await caches.open(CACHE);
    if (BUNDLE.test(req.url))
      for (const k of await cache.keys()) if (BUNDLE.test(k.url) && k.url !== req.url) await cache.delete(k);
    const u = new URL(req.url);
    if (/\.css$/.test(u.pathname) && u.searchParams.has('v'))
      for (const k of await cache.keys()) {
        const o = new URL(k.url);
        if (o.pathname === u.pathname && o.search !== u.search) await cache.delete(k);
      }
    await cache.put(req, copy);
  } catch (err) {
    console.warn('sw: could not keep', req.url, err);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    (async () => {
      try {
        const res = await fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined);
        // Whole files only: music is asked for in parts (206), which cannot be kept.
        if (res.status === 200 && res.type === 'basic') e.waitUntil(keep(req, res.clone()));
        return res;
      } catch (err) {
        const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const page = (await caches.match('./')) || (await caches.match('./index.html'));
          if (page) return page;
        }
        throw err;
      }
    })(),
  );
});
