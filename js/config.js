/* =====================================================================
 * CONFIGURACIÓN GLOBAL, ESTADO DE LA APP Y DATOS DE MODO DEMO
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
  scanners: { puerta: null, fotos: null },
  demoDB: null
};

function crearDatosDemoIniciales() {
  return {
    familias: [
      { id: 'F001', num: '18402', nombre: 'Elena Morales Ruiz', email: 'elena.morales@ejemplo.es', movil: '611223344', kids: ['Sofía (6)', 'Hugo (3)'], n: 2, verified: true, obs: '' },
      { id: 'F002', num: '19115', nombre: 'Carlos Mendoza Ortega', email: 'cmendoza@ejemplo.es', movil: '622334455', kids: ['Valeria (8)'], n: 2, verified: true, obs: 'Acceso con carrito' },
      { id: 'F003', num: '20489', nombre: 'Patricia Navarro Gil', email: 'pnavarro@ejemplo.es', movil: '633445566', kids: ['Mateo (4)', 'Lucas (2)', 'Noa (7)'], n: 2, verified: true, obs: '' },
      { id: 'F004', num: '15730', nombre: 'Javier Torres Romero', email: 'jtorres@ejemplo.es', movil: '644556677', kids: ['Martina (5)'], n: 1, verified: false, obs: 'Pendiente confirmar nº colegiado' },
      { id: 'F005', num: '21004', nombre: 'Laura Jiménez Castro', email: 'ljimenez@ejemplo.es', movil: '655667788', kids: ['Daniel (9)', 'Paula (6)'], n: 2, verified: true, obs: '' }
    ],
    entradas: { F001: '17:05', F003: '17:12' },
    fotos: { F001: '17:18' },
    fotou: { F001: 'admin' },
    nfotos: { F001: 0 },
    fotosGaleria: {},
    sent: { F001: '14/12/2026 10:30', F002: '14/12/2026 10:31' },
    log: [
      ['16/12/2026 17:18:10', 'admin', 'foto_activada', 'F001', '18402', 'Elena Morales Ruiz', 'QR'],
      ['16/12/2026 17:12:44', 'puerta1', 'entrada', 'F003', '20489', 'Patricia Navarro Gil', 'QR'],
      ['16/12/2026 17:05:02', 'puerta1', 'entrada', 'F001', '18402', 'Elena Morales Ruiz', 'QR']
    ],
    usuarios: [
      { u: 'fjcastilla.admin', nombre: 'Administrador Codegra', rol: 'admin', perm: [], activo: true },
      { u: 'puerta1', nombre: 'Control Puerta Principal', rol: 'user', perm: ['entrada'], activo: true },
      { u: 'fotomaton', nombre: 'Set Papá Noel', rol: 'user', perm: ['foto'], activo: true },
      { u: 'secretaria', nombre: 'Secretaría Codegra', rol: 'user', perm: ['familias_editar', 'correos', 'exportar', 'log'], activo: true }
    ]
  };
}

APP.demoDB = crearDatosDemoIniciales();

/* Utilidades compartidas */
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
