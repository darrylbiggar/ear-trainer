/* Accordion Music Practice — offline service worker, version 1 (December 2026).
   Scope: the GitHub Pages /ear-trainer/ directory.
   Source apps are retained unchanged. Audio recordings are cached on demand or
   by the explicit Download offline pack action in offline-home.html.
*/
'use strict';
const SHELL_CACHE = 'accordion-practice-shell-v1';
const PAGE_CACHE = 'accordion-practice-pages-v1';
const SOUND_CACHE = 'accordion-practice-sounds-v1';
const SCOPE = self.registration.scope;
const PIANO_PREFIX = 'https://tonejs.github.io/audio/salamander/';
const TONE_JS = 'https://unpkg.com/tone@14.8.49/build/Tone.js';
const SHELL = ['offline-home.html', 'app.webmanifest', 'pwa-icon-192.png', 'pwa-icon-512.png']
  .map(p => new URL(p, SCOPE).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('accordion-practice-shell-') && k !== SHELL_CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function fromCacheOrNetwork(request, cacheName) {
  const cache = await caches.open(cacheName);
  if (request.cache !== 'reload' && request.cache !== 'no-store') {
    const hit = await cache.match(request, {ignoreSearch: true, ignoreVary: true});
    if (hit) return hit;
  }
  const result = await fetch(request);
  if (result.ok || result.type === 'opaque') {
    try { await cache.put(request, result.clone()); } catch (_) { /* Storage may be full. */ }
  }
  return result;
}

async function networkFirstPage(request) {
  const pageCache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      try { await pageCache.put(request, response.clone()); } catch (_) { /* Cache quota. */ }
    }
    return response;
  } catch (_) {
    const hit = await pageCache.match(request, {ignoreSearch: true, ignoreVary: true}) ||
      await (await caches.open(SHELL_CACHE)).match(request, {ignoreSearch: true, ignoreVary: true});
    if (hit) return hit;
    return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Not downloaded</title><p>This page has not been saved for offline use. ' +
      'Reconnect, open Music Practice, and select Download for offline use.</p>',
      {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8'}});
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.href === TONE_JS || (url.href.startsWith(PIANO_PREFIX) && url.pathname.endsWith('.mp3'))) {
    event.respondWith(fromCacheOrNetwork(request, SOUND_CACHE));
    return;
  }
  // Only intercept pages and assets within this PWA directory; leave all other sites alone.
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
  } else {
    event.respondWith(fromCacheOrNetwork(request, PAGE_CACHE));
  }
});
