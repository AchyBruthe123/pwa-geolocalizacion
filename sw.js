// sw.js - Service Worker de la PWA GeoPWA
//
// Estrategia:
//   · install  -> precaché del app shell (incluida ./geo-helper.js)
//   · activate -> limpieza de caches antiguas + toma de control
//   · fetch    -> navegaciones: network-first con fallback a cache offline
//                -> estáticos mismo origen: cache-first + actualización en background
//
// Rutas relativas para que funcione en GitHub Pages (subruta del repositorio).
// Sin async/await: se usan promesas y event.waitUntil().

var CACHE_VERSION = 'geopwa-v1';

// App shell a precachear. Todo con rutas relativas.
var CACHE_APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './geo-helper.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) {
        return cache.addAll(CACHE_APP_SHELL);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (claves) {
        return Promise.all(
          claves.map(function (clave) {
            if (clave !== CACHE_VERSION) return caches.delete(clave);
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var peticion = event.request;

  // Solo interceptamos peticiones GET; el resto pasa directo a la red.
  if (peticion.method !== 'GET') return;

  var url;
  try {
    url = new URL(peticion.url);
  } catch (e) {
    return;
  }

  // No tocamos peticiones de otros orígenes (mapas, APIs externas, etc.).
  if (url.origin !== self.location.origin) return;

  // Navegaciones: red primero, cache como plan B offline.
  if (peticion.mode === 'navigate') {
    event.respondWith(
      fetch(peticion)
        .then(function (respuesta) {
          if (respuesta && respuesta.status === 200) {
            var copia = respuesta.clone();
            caches.open(CACHE_VERSION).then(function (cache) {
              cache.put('./index.html', copia);
            });
          }
          return respuesta;
        })
        .catch(function () {
          return caches.match('./index.html').then(function (cacheada) {
            return cacheada || caches.match('./');
          });
        })
    );
    return;
  }

  // Estáticos del app shell: cache primero, red como respaldo.
  event.respondWith(
    caches.match(peticion).then(function (cacheada) {
      if (cacheada) return cacheada;

      return fetch(peticion).then(function (respuesta) {
        if (!respuesta || respuesta.status !== 200 || respuesta.type === 'opaque') {
          return respuesta;
        }
        var copia = respuesta.clone();
        caches.open(CACHE_VERSION).then(function (cache) {
          cache.put(peticion, copia);
        });
        return respuesta;
      });
    })
  );
});

// Permite activar una nueva versión sin cerrar la app.
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
