/* =====================================================================
 * CONFIGURACIÓN GLOBAL Y ESTRUCTURA DE DATOS BASADA EN EL CSV OFICIAL
 * ===================================================================== */
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbxnlbNB0BMoyk7VwLr6egDzqQJCBBskYN-Vu262f3RuYgoLZDLDeD8kYwiwNe2TRz0JVQ/exec';

const STORAGE_KEYS = {
  API_URL_OVERRIDE: 'navidad2026_api_url_override',
  TOKEN: 'navidad2026_token',
  USER: 'navidad2026_user',
  DEMO_ENABLED: 'navidad2026_demo_enabled',
  DEMO_ACTIVE: 'navidad2026_demo_active'
};

const APP = {
  apiUrl: localStorage.getItem(STORAGE_KEYS.API_URL_OVERRIDE) || DEFAULT_API_URL,
  token: localStorage.getItem(STORAGE_KEYS.TOKEN) || '',
  user: JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || 'null'),
  demoEnabled: localStorage.getItem(STORAGE_KEYS.DEMO_ENABLED) !== 'false',
  demoMode: localStorage.getItem(STORAGE_KEYS.DEMO_ACTIVE) === 'true',
  familias: [],
  estado: { sent: {}, cuota: 1500, entradas: {}, fotos: {}, nfotos: {} },
  firmasCache: {},
  correoCfg: null,
  filtroPuerta: 'todos',
  tabActual: 'puerta',
  familiaFotoActiva: null,
  marcoSeleccionado: 'bastones',
  perfilFamiliaId: null,
  fotosPorFamiliaCache: {},
  galeriasVistas: {},   // galerías ya abiertas en Censo (reabrir = instantáneo)
  scanners: { puerta: null, fotos: null },
  demoDB: null
};

/* Derivado: Nombre + Apellidos del colegiado/a */
function nombreCompletoFam(f) {
  if (!f) return '';
  return [f.nombre, f.apellidos].filter(Boolean).join(' ').trim();
}

/* ---------- Buscador tolerante (Puerta, Censo y Tarjetas QR) ----------
   - Sin tildes ni diéresis y sin mayúsculas: «garcia» = «García», «nunez» = «Núñez», «guell» = «Güell».
   - Palabras en cualquier orden: «garcia maria» encuentra «María García».
   - Signos como guiones, puntos o apóstrofos no estorban: «sanchez-mora» = «Sánchez Mora».
   - Códigos sin ceros: «f1» encuentra F001 y «c3577» encuentra C03577.
   - Teléfonos con o sin espacios: «600 12 34 56» = «600123456». */
/** El servidor nunca deja que un código pase a otra persona: si tuvo que dar otro, lo avisamos. */
function avisarCodigosReasignados(res) {
  const c = (res && res.cambios) || [];
  if (!c.length) return;
  const lista = c.slice(0, 3).map(x => `${x.nombre || 'Colegiado'}: ${x.antes} → ${x.despues}`).join(' · ');
  showToast(`🔒 ${c.length === 1 ? 'Un código ya era' : c.length + ' códigos ya eran'} de otra persona y se han cambiado para que ningún QR se mezcle. ${lista}${c.length > 3 ? '…' : ''}`, 'warning');
}

/** Último número de código usado alguna vez (aunque esa ficha ya no esté), para no repetirlo. */
function maxCodigoUsado(prefijo) {
  let max = Number(APP.estado?.idMax?.[prefijo] || 0);
  (APP.familias || []).forEach(f => {
    const m = new RegExp('^' + prefijo + '(\\d+)$').exec(String(f.id || ''));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  Object.keys(APP.estado?.sent || {}).concat(Object.keys(APP.estado?.entradas || {})).forEach(id => {
    const m = new RegExp('^' + prefijo + '(\\d+)$').exec(id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return max;
}

function normalizarBusqueda(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[·'’‘`´"“”.,;:()\[\]\/\\_+\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CACHE_BUSQUEDA_ = new WeakMap();
const quitaCeros_ = c => String(c || '').toLowerCase().replace(/^([a-z]*)0+(\d)/, '$1$2');
const esCodigo_ = p => /^[a-z]*\d+$/.test(p);

/** Datos de búsqueda ya preparados de una familia (se recalculan solo si cambian sus datos). */
function datosBusquedaFam_(f, extra) {
  const campos = [f.id, f.num, f.nombre, f.apellidos, (f.kids || []).join(' '), ...(extra || [])];
  const firma = campos.join('|');
  const c = CACHE_BUSQUEDA_.get(f);
  if (c && c.firma === firma) return c;
  const soloDigitos = campos.map(x => String(x || '').replace(/\D/g, '')).filter(d => d.length >= 3);
  const d = {
    firma,
    texto: ' ' + normalizarBusqueda(campos.join(' ')) + ' ' + soloDigitos.join(' ') + ' ',
    codigos: new Set([f.id, f.num].filter(Boolean).map(quitaCeros_))
  };
  CACHE_BUSQUEDA_.set(f, d);
  return d;
}

/** ¿La familia coincide con lo escrito? extra = otros campos (email, móvil, observaciones…). */
function familiaCoincide(f, consulta, extra) {
  const q = normalizarBusqueda(consulta);
  if (!q) return true;
  const { texto, codigos } = datosBusquedaFam_(f, extra);
  const vale = p => {
    if (!esCodigo_(p)) return texto.includes(p);
    if (texto.includes(' ' + p)) return true;                 // F00 → F001…F009; J9 → J90004
    if (codigos.has(quitaCeros_(p))) return true;             // F1 = F001; C3577 = C03577
    return /^\d{3,}$/.test(p) && texto.includes(p);           // 3577 dentro de C03577, trozos de móvil
  };
  if (q.split(' ').every(vale)) return true;
  // Números escritos con espacios (teléfonos, nº de colegiado): se prueban juntos
  const junto = q.replace(/ /g, '');
  return /\d/.test(junto) && junto.length >= 3 && (texto.includes(junto) || codigos.has(quitaCeros_(junto)));
}

function crearDatosDemoIniciales() {
  return {
    familias: [
      { id: 'F001', num: 'C03577', movil: '675100658', nombre: 'Maravillas', apellidos: 'García Perez', email: 'Maravillasgp@gmail.com', kids: ['Joel López Talavera', 'Enzo López Talavera', 'Jonas Talavera Arciskeviciute', 'Liepa talavera Arciskeviciute'], obs: '' },
      { id: 'F002', num: 'J90004', movil: '625324634', nombre: 'MARIA DE LOS ANGELES', apellidos: 'ARMILLAS GONZALEZ', email: 'marmillasgonzalez@gmail.com', kids: ['CLHOE', 'LIA'], obs: '' },
      { id: 'F003', num: 'J90002', movil: '660645383', nombre: 'Francisco Javier', apellidos: 'Castilla Ferro', email: 'fcojaviercastilla@gmail.com', kids: ['Abigail', 'Maria Gracia', 'Ezequiel'], obs: '' }
    ],
    entradas: { F001: '17:05' },
    fotos: {},
    fotou: {},
    nfotos: {},
    fotosGaleria: {},
    sent: {},
    log: [
      ['16/12/2026 17:05:02', 'puerta1', 'entrada', 'F001', 'C03577', 'Maravillas García Perez', 'Demo']
    ],
    usuarios: [
      { u: 'fjcastilla.admin', nombre: 'Administrador Codegra', rol: 'admin', perm: [], activo: true },
      { u: 'puerta1', nombre: 'Control Puerta Principal', rol: 'user', perm: ['entrada'], activo: true },
      { u: 'fotomaton', nombre: 'Fotos Papá Noel', rol: 'user', perm: ['foto'], activo: true },
      { u: 'secretaria', nombre: 'Secretaría Codegra', rol: 'user', perm: ['familias_editar', 'correos', 'exportar', 'log'], activo: true }
    ]
  };
}

APP.demoDB = crearDatosDemoIniciales();

/* Carga una librería solo cuando hace falta (lector QR, generador de QR).
 * Devuelve una promesa; si ya está cargada, no la descarga otra vez. */
const LIBRERIAS_CARGANDO = {};
function cargarLibreria(src, nombreGlobal) {
  if (window[nombreGlobal]) return Promise.resolve();
  if (!LIBRERIAS_CARGANDO[src]) {
    LIBRERIAS_CARGANDO[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => (window[nombreGlobal] ? resolve() : reject(new Error('No se pudo cargar ' + nombreGlobal)));
      s.onerror = () => { delete LIBRERIAS_CARGANDO[src]; s.remove(); reject(new Error('No se pudo cargar ' + nombreGlobal)); };
      document.head.appendChild(s);
    });
  }
  return LIBRERIAS_CARGANDO[src];
}
const LIB_LECTOR_QR = './js/libs/html5-qrcode.min.js?v=1';
const LIB_GENERADOR_QR = './js/libs/qrcode.min.js?v=1';

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function horaActual() {
  return new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function tienePermiso(perm) {
  if (!APP.user) return false;
  if (APP.user.rol === 'admin') return true;
  if (perm === '*') return true;
  if (perm === 'admin') return false;
  return [].concat(perm).some(p => (APP.user.perm || []).includes(p));
}

function esAdmin() {
  return APP.user && APP.user.rol === 'admin';
}

function esSuperAdmin() {
  return APP.user?.rol === 'superadmin';
}

function esAdmin() {
  return APP.user?.rol === 'admin' || APP.user?.rol === 'superadmin';
}

function tienePermiso(perm) {
  if (esAdmin()) return true;
  const lista = Array.isArray(perm) ? perm : [perm];
  return lista.some(p => (APP.user?.perm || []).includes(p));
}

function showToast(msg, tipo = 'info') {
  const container = document.getElementById('toast-container');
  const colors = {
    success: 'bg-elfo-600 text-white border-elfo-700',
    error: 'bg-navidad-600 text-white border-navidad-700',
    warning: 'bg-estrella-500 text-codegra-900 border-estrella-600',
    info: 'bg-codegra-800 text-white border-codegra-700'
  };
  const icons = { success: 'check-circle-2', error: 'alert-circle', warning: 'alert-triangle', info: 'info' };
  const el = document.createElement('div');
  el.className = `pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-float border text-xs font-bold transition-all duration-300 ${colors[tipo] || colors.info}`;
  el.innerHTML = `<i data-lucide="${icons[tipo] || 'info'}" class="w-4 h-4 shrink-0"></i><span class="flex-1 leading-snug">${escapeHtml(msg)}</span>`;
  container.appendChild(el);
  refreshIcons();
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-8px)';
    setTimeout(() => el.remove(), 300);
  }, 3600);
}
