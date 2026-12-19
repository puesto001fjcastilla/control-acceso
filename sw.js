/* =====================================================================
 * INICIO ARCHIVO: sw.js
 * SERVICE WORKER: permite instalar la web como aplicación en el móvil.
 * Estrategia "red primero": siempre intenta descargar la versión más
 * reciente; solo usa la copia guardada si no hay conexión.
 * No toca las llamadas al servidor (Google Apps Script) ni otras webs.
 * ===================================================================== */
const CACHE = 'control-acceso-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './css/styles.css']).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Solo peticiones GET de esta misma web; lo demás pasa sin tocar.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
/* FIN ARCHIVO: sw.js */
