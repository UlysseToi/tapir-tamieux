// Service worker — l'appli s'ouvre et fonctionne sans réseau.
// ⚠️ Changer CACHE_VERSION à chaque mise en ligne pour que la nouvelle version soit proposée.

import { runPendingBackup } from './js/drive-core.js';

const CACHE_VERSION = 'tapir-v1.8.0';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/engine.js',
  './js/db.js',
  './js/drive.js',
  './js/drive-core.js',
  './js/messages.js',
  './js/tapir.js',
  './js/celebrate.js',
  './js/charts.js',
  './js/config.js',
  './vendor/confetti.browser.js',
  './fonts/LilitaOne-Regular.ttf',
  './fonts/Anton-Regular.ttf',
  './fonts/Bangers-Regular.ttf',
  './assets/icons/souplesse-grand-ecart.png',
  './assets/icons/traction-barre.png',
  './assets/icons/abdos-crunch.png',
  './assets/icons/pompes-pushup.png',
  './assets/logo-tapir-tamieux.png',
  './assets/tapir/tapir-flex.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-192.png',
  './assets/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
  );
  // Pas de skipWaiting automatique : l'appli affiche « Nouvelle version disponible ».
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('tapir-') && k !== CACHE_VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Google & co : réseau direct

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then((r) => r || fetch(req))
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        // Mise en cache des fichiers ajoutés plus tard (ex. nouvelles poses du tapir).
        if (res.ok && res.type === 'basic') {
          const cache = await caches.open(CACHE_VERSION);
          cache.put(req, res.clone());
        }
        return res;
      } catch (e) {
        return new Response('', { status: 504, statusText: 'Hors ligne' });
      }
    })()
  );
});

// Background Sync : relance la sauvegarde Drive au retour du réseau, même appli fermée.
self.addEventListener('sync', (event) => {
  if (event.tag !== 'tapir-backup') return;
  event.waitUntil(
    (async () => {
      const d = new Date();
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      try {
        await runPendingBackup(key);
      } catch (e) {
        // Jeton expiré : on ne réessaie pas en boucle, l'appli proposera « Reconnecter Google ».
        if (e && e.name === 'AuthError') return;
        throw e; // erreur réseau : Chrome réessaiera plus tard
      }
    })()
  );
});
