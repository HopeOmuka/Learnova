/*
 * Learnova service worker.
 *
 * It exists so the browser can offer "Install app" and open Learnova in its own
 * window. It deliberately does not cache API responses or app files: the local
 * server is the single source of truth, so updates appear immediately and no
 * stale plan data is ever served. Every request simply continues to the network.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // No respondWith(): the browser handles every request normally.
});
