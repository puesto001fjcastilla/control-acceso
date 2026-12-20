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
