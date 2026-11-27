// Service Worker de App Shell do RendePrato.
// Guarda apenas a casca estática da própria origem para abrir o app instalado rapidamente.
// Nunca intercepta chamadas de API (/api/) nem métodos diferentes de GET: preços e cestas
// sempre vêm da rede. Sincronização offline fica para o FRONT-010.
const CACHE_PREFIX = 'rendeprato-app-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

function shouldHandle(request) {
  if (request.method !== 'GET') {
    return false;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return false;
  }
  return !url.pathname.includes('/api/');
}

function cacheResponse(cacheKey, response) {
  if (!response || !response.ok) {
    return Promise.resolve();
  }
  const copy = response.clone();
  return caches
    .open(CACHE_NAME)
    .then((cache) => cache.put(cacheKey, copy))
    .catch(() => undefined);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (!shouldHandle(request)) {
    return;
  }

  // Navegação: rede primeiro (pega deploys novos), casca em cache quando sem sinal.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          event.waitUntil(cacheResponse('/', response));
          return response;
        })
        .catch(() =>
          caches.match('/').then((cached) => cached || Response.error())
        )
    );
    return;
  }

  // Ativos estáticos: responde do cache e atualiza em segundo plano.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkUpdate = fetch(request).then((response) => {
        event.waitUntil(cacheResponse(request, response));
        return response;
      });
      if (cached) {
        event.waitUntil(networkUpdate.catch(() => undefined));
        return cached;
      }
      return networkUpdate;
    })
  );
});
