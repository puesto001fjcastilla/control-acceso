/* =====================================================================
 * INICIO ARCHIVO: sw.js
 * SERVICE WORKER: permite instalar la web como aplicación en el móvil
 * y abrirla aunque falle el wifi.
 *  - Archivos de esta web con número de versión (?v=N): se sirven de la
 *    copia guardada al instante (son siempre iguales para ese número; al
 *    publicar cambios se sube el número y se descargan de nuevo).
 *  - El resto de archivos de esta web: "red primero" (siempre la versión
 *    más nueva; la copia guardada solo se usa si no hay conexión).
 *  - Librerías externas (estilos, iconos, lector QR, fuentes): se guardan
 *    para poder abrir la app sin conexión y se actualizan en segundo plano.
 *  - NO toca las llamadas al servidor (Google Apps Script): son POST y
 *    pasan siempre directas.
 * ===================================================================== */
const CACHE = 'control-acceso-v6';

const HOSTS_LIBRERIAS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

const PRECARGA = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.webmanifest',
  './assets/icons/icono-blanco-192.png',
  './assets/icons/logo-cabecera.png',
  './favicon.ico',
  './assets/logo-codegra.png',
  './assets/logo-cajarural.webp',
  // Lector QR: se guarda ya para poder escanear aunque se abra la app sin conexión
  './js/libs/html5-qrcode.min.js?v=1',
  './js/libs/qrcode.min.js?v=1'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECARGA).catch(() => {}))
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

/** Clave sin "?v=..." para no guardar una copia nueva en cada apertura. */
function claveSinVersion(url) {
  const u = new URL(url);
  u.search = '';
  return u.toString();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1a) Archivos de esta web con versión (?v=N): copia guardada al instante.
  if (url.origin === self.location.origin && url.searchParams.has('v')) {
    event.respondWith(
      caches.open(CACHE).then((c) =>
        c.match(req.url).then((guardada) => {
          if (guardada) return guardada;
          return fetch(req).then((res) => {
            if (res.ok) {
              const copia = res.clone();
              // Guarda esta versión y borra las versiones anteriores del mismo archivo
              c.keys().then((claves) => Promise.all(
                claves
                  .filter((k) => { const ku = new URL(k.url); return ku.pathname === url.pathname && ku.search !== url.search; })
                  .map((k) => c.delete(k))
              )).then(() => c.put(req.url, copia));
            }
            return res;
          }).catch(() =>
            // Sin conexión y sin esta versión exacta: vale cualquier versión guardada del archivo
            c.keys().then((claves) => {
              const otra = claves.find((k) => new URL(k.url).pathname === url.pathname);
              return otra ? c.match(otra) : (caches.match(claveSinVersion(req.url)).then((r) => r || Response.error()));
            })
          );
        })
      )
    );
    return;
  }

  // 1b) Resto de archivos de esta web: red primero, copia guardada si no hay conexión.
  if (url.origin === self.location.origin) {
    const clave = claveSinVersion(req.url);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copia = res.clone();
            caches.open(CACHE).then((c) => c.put(clave, copia));
          }
          return res;
        })
        .catch(() =>
          caches.match(clave).then((r) =>
            r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
          )
        )
    );
    return;
  }

  // 2) Librerías externas conocidas: copia guardada al instante y actualización en segundo plano.
  if (HOSTS_LIBRERIAS.includes(url.hostname)) {
    event.respondWith(
      caches.open(CACHE).then((c) =>
        c.match(req).then((guardada) => {
          const red = fetch(req)
            .then((res) => {
              if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
              return res;
            })
            .catch(() => guardada || Response.error());
          return guardada || red;
        })
      )
    );
  }
  // 3) Todo lo demás (servidor de Google, Drive, etc.) pasa sin tocar.
});
/* FIN ARCHIVO: sw.js */
