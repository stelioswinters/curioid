/*
 * CURIOID 2.0 transitional root worker.
 * It deliberately preserves caches created by the original edition.
 * No skipWaiting() is used, so already-open legacy tabs can finish first.
 */
'use strict';
const SCOPE_PATH = '/curioid/';
const CACHE_NAME = 'curioid-v2-runtime-shell';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const shell = [
      SCOPE_PATH,
      SCOPE_PATH + 'homepage.js',
      SCOPE_PATH + 'curioid-icon.svg',
      SCOPE_PATH + 'favicon.svg',
      SCOPE_PATH + 'apps/one-button-ritual/',
      SCOPE_PATH + 'generated/one-button-ritual.js',
      SCOPE_PATH + 'apps/doors98/',
      SCOPE_PATH + 'generated/doors98.js',
      SCOPE_PATH + 'apps/echonoise/',
      SCOPE_PATH + 'generated/echonoise-page.js',
      SCOPE_PATH + 'apps/umbra/',
      SCOPE_PATH + 'generated/umbra-page.js',
      SCOPE_PATH + 'generated/umbra-runtime.js',
      SCOPE_PATH + 'generated/umbra-studio.css'
    ];
    for (const url of shell) {
      try { await cache.add(url); } catch { /* optional shell item */ }
    }
  })());
});

self.addEventListener('activate', event => {
  // Do not delete the original edition's cache names or visitor data.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const shell = await cache.match(SCOPE_PATH);
        if (shell) return shell;
      }
      throw error;
    }
  })());
});