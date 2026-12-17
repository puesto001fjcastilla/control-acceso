/* =====================================================================
 * CARGADOR DE PARTIAL HTMLS (MODULARIZACIÓN EN GITHUB PAGES)
 * ===================================================================== */
const HTML_PARTIALS = [
  { id: 'slot-login',    url: './views/login.html?v=11' },
  { id: 'slot-puerta',   url: './views/puerta.html?v=11' },
  { id: 'slot-fotos',    url: './views/fotos.html?v=11' },
  { id: 'slot-familias', url: './views/familias.html?v=11' },
  { id: 'slot-correos',  url: './views/correos.html?v=11' },
  { id: 'slot-admin',    url: './views/admin.html?v=11' },
  { id: 'slot-modales',  url: './views/modales.html?v=11' }
];

async function cargarVistasHTML() {
  await Promise.all(HTML_PARTIALS.map(async (p) => {
    const el = document.getElementById(p.id);
    if (!el) return;
    try {
      const res = await fetch(p.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      el.outerHTML = await res.text();
    } catch (err) {
      console.error(`Error cargando ${p.url}:`, err);
    }
  }));
}
