// ═══════════════════════════════════════════════════
// SERVICE WORKER — Gira Cantonal
// Versión: cambiá este número cada vez que actualices
// los archivos para que el caché se refresque.
// ═══════════════════════════════════════════════════
const CACHE_VERSION = 'gira-cantonal-v1';

const ARCHIVOS_CACHE = [
  './GiraCantonal.html',
  './cantones.geojson',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Lato:wght@300;400;700;900&display=swap'
];

// ── INSTALACIÓN: guarda todos los archivos en caché ──
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache => {
      // Cachear de a uno para no fallar todo si uno falla
      return Promise.allSettled(
        ARCHIVOS_CACHE.map(url =>
          cache.add(url).catch(err => console.warn('No se pudo cachear:', url, err))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// ── ACTIVACIÓN: borrar cachés viejos ──
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: cache-first para assets, network-first para el HTML ──
self.addEventListener('fetch', event => {
  const url = event.request.url;

  // Tiles del mapa: cache con fallback a red
  if (url.includes('basemaps.cartocdn.com') || url.includes('tile')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(cache =>
        cache.match(event.request).then(cached => {
          if (cached) return cached;
          return fetch(event.request).then(response => {
            if (response && response.status === 200) {
              cache.put(event.request, response.clone());
            }
            return response;
          }).catch(() => cached); // sin red: devuelve caché o undefined
        })
      )
    );
    return;
  }

  // Fuentes de Google: cache-first
  if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(event.request).then(cached =>
        cached || fetch(event.request).then(response => {
          if (response && response.status === 200) {
            caches.open(CACHE_VERSION).then(c => c.put(event.request, response.clone()));
          }
          return response;
        })
      )
    );
    return;
  }

  // Todo lo demás: cache-first, fallback a red
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && event.request.method === 'GET') {
          caches.open(CACHE_VERSION).then(c => c.put(event.request, response.clone()));
        }
        return response;
      }).catch(() => {
        // Sin red y sin caché: devolver página de error mínima
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return new Response('<h2 style="font-family:sans-serif;padding:20px">Sin conexión. Abrí la app desde el ícono instalado.</h2>', {
            headers: { 'Content-Type': 'text/html' }
          });
        }
      });
    })
  );
});
