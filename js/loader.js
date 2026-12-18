/* =====================================================================
 * INICIO ARCHIVO: js/loader.js
 * CARGADOR DINÁMICO DE VISTAS HTML PARCIALES (/views/*.html)
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Mapa de anclajes y archivos de vista ---------- */
const VISTAS_HTML = [
  { slot: 'slot-login',    url: './views/login.html' },
  { slot: 'slot-puerta',   url: './views/puerta.html' },
  { slot: 'slot-fotos',    url: './views/fotos.html' },
  { slot: 'slot-familias', url: './views/familias.html' },
  { slot: 'slot-correos',  url: './views/correos.html' },
  { slot: 'slot-admin',    url: './views/admin.html' },
  { slot: 'slot-modales',  url: './views/modales.html' }
];
/* ---------- FIN BLOQUE: Mapa de anclajes y archivos de vista ---------- */

/* ---------- INICIO BLOQUE: Función principal de carga sin caché ---------- */
async function cargarVistasHTML() {
  const cacheBuster = `?v=${Date.now()}`;

  await Promise.all(
    VISTAS_HTML.map(async ({ slot, url }) => {
      const contenedor = document.getElementById(slot);
      if (!contenedor) return;

      try {
        const res = await fetch(url + cacheBuster, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
        contenedor.innerHTML = await res.text();
      } catch (err) {
        console.error(`[loader.js] Error cargando ${url}:`, err);
      }
    })
  );
}
/* ---------- FIN BLOQUE: Función principal de carga sin caché ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/loader.js
 * ===================================================================== */
