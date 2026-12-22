/* =====================================================================
 * NÚCLEO DE INTERFAZ: ENTORNO, LOGIN, NAVEGACIÓN, KPIs Y ARRANQUE
 * ===================================================================== */
let GALERIA_ACTUAL = [];
let ZOOM_IDX = 0;
let LOG_FILTRO_USUARIO = '';
let MASCOT_TIMER = null;

/* ---------- Control de Entorno (Admin / Superadmin) ---------- */
function actualizarUIEntorno() {
  const loginDemoWrap = document.getElementById('login-demo-wrapper');
  if (loginDemoWrap) loginDemoWrap.classList.toggle('hidden', !APP.demoEnabled);

  const topBanner = document.getElementById('demo-top-banner');
  const bannerAdminBtns = document.getElementById('demo-banner-admin-actions');
  if (topBanner) {
    topBanner.classList.toggle('hidden', !APP.demoMode);
    if (APP.demoMode && bannerAdminBtns) bannerAdminBtns.classList.toggle('hidden', !esAdmin());
  }

  const badge = document.getElementById('env-status-badge');
  const dot = document.getElementById('env-status-dot');
  const label = document.getElementById('env-status-label');
  if (badge && dot && label) {
    if (APP.demoMode) {
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-estrella-100 text-amber-900 border-estrella-400 ' + (esAdmin() ? 'cursor-pointer hover:bg-amber-200' : 'cursor-default');
      dot.className = 'w-2 h-2 rounded-full bg-estrella-600 animate-pulse';
      label.textContent = 'MODO DEMO';
    } else {
      badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-elfo-50 text-elfo-700 border-elfo-200 ' + (esAdmin() ? 'cursor-pointer hover:bg-elfo-100' : 'cursor-default');
      dot.className = 'w-2 h-2 rounded-full bg-elfo-600';
      label.textContent = 'EN VIVO';
    }
  }

  const adminControls = document.getElementById('admin-system-controls');
  if (adminControls) {
    if (esAdmin()) {
      adminControls.classList.remove('hidden');
      const adminSwitch = document.getElementById('admin-demo-switch');
      const adminStatusTxt = document.getElementById('admin-demo-status-text');
      const btnResetDemo = document.getElementById('btn-reset-demo-admin');
      const adminApiInput = document.getElementById('admin-api-url');

      if (adminSwitch) adminSwitch.checked = APP.demoMode || APP.demoEnabled;
      if (adminStatusTxt) {
        adminStatusTxt.textContent = APP.demoMode
          ? 'Activo ahora · Simulacro en curso'
          : (APP.demoEnabled ? 'Habilitado en login (sesión actual en Real)' : 'Desactivado (oculto en login)');
      }
      if (btnResetDemo) btnResetDemo.classList.toggle('hidden', !APP.demoMode);
      if (adminApiInput && !adminApiInput.value) adminApiInput.value = APP.apiUrl;
    } else {
      adminControls.classList.add('hidden');
    }
  }
  refreshIcons();
}

function onEnvBadgeClick() {
  if (esAdmin()) cambiarTab('admin');
}

async function toggleDemoModeDesdeAdmin(activar) {
  if (!esAdmin()) return showToast('Solo un administrador puede cambiar el modo demo', 'error');

  APP.demoEnabled = activar;
  APP.demoMode = activar;
  localStorage.setItem(STORAGE_KEYS.DEMO_ENABLED, String(activar));
  localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, String(activar));

  if (activar) {
    showToast('Modo Demo activado para simulacro', 'warning');
    actualizarUIEntorno();
    await sincronizarTodo(false);
  } else if (APP.token && APP.apiUrl) {
    showToast('Modo Demo desactivado. Conectando a producción...', 'success');
    actualizarUIEntorno();
    try { await sincronizarTodo(true); } catch (e) { cerrarSesion(); }
  } else {
    showToast('Modo Demo desactivado. Inicia sesión con credenciales reales.', 'info');
    cerrarSesion();
  }
}

function reiniciarDatosDemo() {
  if (!esAdmin() || !APP.demoMode) return;
  APP.demoDB = crearDatosDemoIniciales();
  APP.fotosPorFamiliaCache = {};
  APP.galeriasVistas = {};
  APP.familiaFotoActiva = null;
  document.getElementById('fotomaton-activo')?.classList.add('hidden');
  document.getElementById('fotomaton-empty')?.classList.remove('hidden');
  sincronizarTodo(false);
  showToast('Datos de simulacro reiniciados al estado inicial', 'success');
}

function restaurarApiUrlDefecto() {
  if (!esAdmin()) return;
  localStorage.removeItem(STORAGE_KEYS.API_URL_OVERRIDE);
  APP.apiUrl = DEFAULT_API_URL;
  const input = document.getElementById('admin-api-url');
  const statusEl = document.getElementById('admin-api-ping-status');
  if (input) input.value = DEFAULT_API_URL;
  if (statusEl) statusEl.textContent = 'Restaurada URL por defecto';
  showToast('URL del servidor restaurada al valor por defecto', 'info');
}

async function probarYGuardarApiAdmin() {
  if (!esAdmin()) return;
  const input = document.getElementById('admin-api-url');
  const statusEl = document.getElementById('admin-api-ping-status');
  const url = (input?.value || '').trim();

  if (!url || !url.startsWith('https://')) {
    return showToast('Introduce una URL HTTPS válida terminada en /exec', 'error');
  }

  if (statusEl) statusEl.textContent = 'Probando conexión...';
  try {
    const res = await fetch(url);
    const text = await res.text();
    if (text.includes('API Navidad 2026')) {
      APP.apiUrl = url;
      if (url === DEFAULT_API_URL) localStorage.removeItem(STORAGE_KEYS.API_URL_OVERRIDE);
      else localStorage.setItem(STORAGE_KEYS.API_URL_OVERRIDE, url);
      if (statusEl) statusEl.textContent = '✅ Conectado: API Navidad 2026';
      showToast('Servidor verificado y guardado correctamente', 'success');
    } else {
      if (statusEl) statusEl.textContent = '⚠️ Respuesta inesperada (revisa permisos de despliegue)';
      showToast('El servidor respondió pero no devolvió la cabecera esperada', 'warning');
    }
  } catch (e) {
    if (statusEl) statusEl.textContent = '❌ Error de red o CORS';
    showToast('No se pudo contactar con esa URL', 'error');
  }
}

/* ---------- Autenticación ---------- */
function togglePassVisibility() {
  const inp = document.getElementById('login-pass');
  const icon = document.getElementById('pass-eye-icon');
  if (!inp || !icon) return;
  const isPass = inp.type === 'password';
  inp.type = isPass ? 'text' : 'password';
  icon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
  refreshIcons();
}

function mostrarErrorLogin(msg) {
  const box = document.getElementById('login-error-box');
  const txt = document.getElementById('login-error-text');
  if (!box || !txt) return;
  if (!msg) return box.classList.add('hidden');
  txt.textContent = msg;
  box.classList.remove('hidden');
  refreshIcons();
}

async function manejarLogin(e) {
  e.preventDefault();
  mostrarErrorLogin('');

  const u = (document.getElementById('login-user')?.value || '').trim();
  const clave = document.getElementById('login-pass')?.value || '';
  if (!u || !clave) return mostrarErrorLogin('Introduce tu usuario y contraseña.');

  const btn = document.getElementById('btn-login-submit');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i><span>Verificando acceso...</span>`;
    refreshIcons();
  }

  try {
    APP.demoMode = false;
    localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, 'false');

    const data = await apiCall('login', u, clave);
    APP.token = data.token;
    APP.user = data.usuario;
    localStorage.setItem(STORAGE_KEYS.TOKEN, APP.token);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(APP.user));

    iniciarApp();
    showToast(`¡Bienvenido/a, ${APP.user.nombre}!`, 'success');
  } catch (err) {
    mostrarErrorLogin(err.message);
    showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span>Entrar al Evento</span><i data-lucide="sparkles" class="w-5 h-5"></i>`;
      refreshIcons();
    }
  }
}

function entrarModoDemo() {
  if (!APP.demoEnabled) return showToast('El modo demo ha sido desactivado por el administrador.', 'error');
  APP.demoMode = true;
  localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, 'true');
  APP.token = 'demo-token';
  APP.user = { u: 'fjcastilla.admin', nombre: 'Superadmin (Demo)', rol: 'superadmin', perm: [], activo: true };
  iniciarApp();
  showToast('Modo Demo activado · Puedes desactivarlo en Actividad y Admin', 'warning');
}

function cerrarSesion() {
  detenerCamaras();
  APP.token = '';
  APP.user = null;
  APP.demoMode = false;
  LOG_FILTRO_USUARIO = '';
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
  localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, 'false');
  // Protección de datos: al salir se borra la copia del censo guardada en este móvil.
  // (Las entradas pendientes de envío se conservan y se enviarán al volver a entrar.)
  if (typeof borrarCopiaLocalDatos === 'function') borrarCopiaLocalDatos();
  APP.firmasCache = {};
  APP.galeriasVistas = {};
  if (typeof CACHE_TARJETAS === 'object') Object.keys(CACHE_TARJETAS).forEach(k => delete CACHE_TARJETAS[k]);
  if (typeof actualizarIndicadorConexion === 'function') actualizarIndicadorConexion();
  if (typeof cerrarRecuento === 'function') cerrarRecuento();
  if (typeof detenerChat === 'function') detenerChat();
  document.getElementById('view-app')?.classList.add('hidden');
  document.getElementById('view-login')?.classList.remove('hidden');
  document.getElementById('desk-usuarios-activos-box')?.classList.add('hidden');
  document.getElementById('mob-usuarios-activos-box')?.classList.add('hidden');
  actualizarUIEntorno();
}

function iniciarApp() {
  if (typeof iniciarChat === 'function') iniciarChat();
  document.getElementById('view-login')?.classList.add('hidden');
  document.getElementById('view-app')?.classList.remove('hidden');

  pintarCabeceraUsuario_();
  actualizarUIEntorno();
  construirNavegacion();
  sincronizarTodo(false);
  if (typeof esSuperAdmin === 'function' && esSuperAdmin()) {
    cargarUsuariosActivosSidebar();
  }
}

/** Nombre, inicial y rol del usuario en la cabecera y el menú. */
function pintarCabeceraUsuario_() {
  const inicial = (APP.user?.nombre || APP.user?.u || 'U').charAt(0).toUpperCase();
  ['desk-user-avatar', 'mob-user-avatar', 'sheet-user-avatar'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = inicial;
  });
  ['desk-user-name', 'sheet-user-name'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = APP.user?.nombre || APP.user?.u || 'Usuario';
  });

  const rolText = APP.user?.rol === 'superadmin'
    ? 'Superadmin'
    : (APP.user?.rol === 'admin'
        ? 'Administrador Total'
        : `Operador (${(APP.user?.perm || []).join(', ') || 'Consulta'})`);
  ['desk-user-role', 'sheet-user-role'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = rolText;
  });
}

/* ---------- Permisos sobre la marcha ----------
   El servidor ya comprueba los permisos al momento en cada acción. Aquí el móvil pregunta cada
   poco «¿qué permisos tengo?» y, si el admin los ha cambiado, rehace menús y botones sin cerrar sesión. */
const CADA_CUANTO_PERMISOS_MS = 30000;
let COMPROBANDO_PERMISOS = false;

function huellaUsuario_(u) {
  return JSON.stringify([u?.rol || '', (u?.perm || []).slice().sort(), u?.nombre || '']);
}

async function refrescarMisPermisos() {
  if (!APP.user || APP.demoMode || !APP.token || COMPROBANDO_PERMISOS || document.hidden) return;
  if (navigator.onLine === false) return;
  COMPROBANDO_PERMISOS = true;
  try {
    const yo = await apiCall('yo');
    if (!yo || !yo.u || !APP.user) return;
    if (huellaUsuario_(yo) === huellaUsuario_(APP.user)) return;
    const antes = APP.user;
    APP.user = { ...APP.user, ...yo, perm: yo.perm || [] };
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(APP.user));
    aplicarCambioPermisos_(antes);
  } catch (e) {
    /* sin conexión o servidor ocupado: se vuelve a mirar en el siguiente intento */
  } finally {
    COMPROBANDO_PERMISOS = false;
  }
}

function aplicarCambioPermisos_(antes) {
  pintarCabeceraUsuario_();
  construirNavegacion(true);
  if (typeof renderListaPuerta === 'function') renderListaPuerta();
  if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
  if (typeof renderListaCorreos === 'function') renderListaCorreos();
  const cambioRol = (antes?.rol || '') !== APP.user.rol;
  const nPerm = (APP.user.perm || []).length, nAntes = (antes?.perm || []).length;
  const msg = cambioRol || nPerm !== nAntes || huellaUsuario_({ ...antes, nombre: '' }) !== huellaUsuario_({ ...APP.user, nombre: '' })
    ? 'El administrador ha cambiado tus permisos. Ya están aplicados.'
    : 'Tus datos de usuario se han actualizado.';
  showToast(msg, 'info');
}

setInterval(refrescarMisPermisos, CADA_CUANTO_PERMISOS_MS);

/* ---------- Datos en vivo entre móviles ----------
   Cada pocos segundos el móvil pregunta al servidor quién ha entrado, fotos y envíos.
   Así, cuando un colegiado pasa por una puerta, los demás móviles lo ven sin tocar nada.
   Solo se repinta si algo ha cambiado, y se para con la app en segundo plano. */
const CADA_CUANTO_ESTADO_MS = 12000;
const CADA_CUANTO_CENSO_MS = 120000;
let SINC_ESTADO_EN_CURSO = false;
let ULTIMA_SINC_CENSO = Date.now();

function huellaEstado_(e) {
  const pend = Object.fromEntries(Object.entries(e?.pendientesFotos || {}).map(([u, v]) => [u, v.n]));
  return JSON.stringify([e?.entradas || {}, e?.nfotos || {}, e?.sent || {}, e?.sentFotos || {}, pend]);
}

async function sincronizarEstadoEnVivo() {
  if (!APP.user || SINC_ESTADO_EN_CURSO || document.hidden) return;
  if (!APP.demoMode && (!APP.token || navigator.onLine === false)) return;
  if (document.getElementById('view-app')?.classList.contains('hidden')) return;
  SINC_ESTADO_EN_CURSO = true;
  try {
    // De vez en cuando, también el censo completo (altas o cambios de datos)
    if (Date.now() - ULTIMA_SINC_CENSO > CADA_CUANTO_CENSO_MS) {
      ULTIMA_SINC_CENSO = Date.now();
      await sincronizarTodo(false);
      return;
    }
    const est = await apiCall('estado');
    if (!est) return;
    const entradas = { ...(est.entradas || {}) };
    // Lo que este móvil acaba de registrar y el servidor aún no tiene, se mantiene
    (APP.entradasEnCurso ? [...APP.entradasEnCurso] : []).forEach(id => {
      if (!entradas[id] && APP.estado.entradas?.[id]) entradas[id] = APP.estado.entradas[id];
    });
    if (typeof colaEntradas === 'function') {
      colaEntradas().forEach(it => { if (!entradas[it.id]) entradas[it.id] = it.hora; });
    }
    const nuevo = { ...APP.estado, ...est, entradas };
    if (est.marco && typeof aplicarMarcoDelServidor === 'function') aplicarMarcoDelServidor(est.marco);
    if (huellaEstado_(nuevo) === huellaEstado_(APP.estado)) { APP.estado.cuota = est.cuota ?? APP.estado.cuota; return; }
    APP.estado = nuevo;
    if (typeof guardarCopiaLocalDatos === 'function') guardarCopiaLocalDatos();
    actualizarKPIs();
    if (typeof renderListaPuerta === 'function') renderListaPuerta();
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
    if (APP.tabActual === 'correos' && typeof renderListaCorreos === 'function') renderListaCorreos();
    if (typeof pintarRecuento === 'function') pintarRecuento();
  } catch (e) {
    /* sin conexión o servidor ocupado: se reintenta en el siguiente turno */
  } finally {
    SINC_ESTADO_EN_CURSO = false;
  }
}

setInterval(sincronizarEstadoEnVivo, CADA_CUANTO_ESTADO_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizarEstadoEnVivo(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refrescarMisPermisos(); });
window.addEventListener('online', () => refrescarMisPermisos());

/* ---------- Mascota Navideña Interactiva (Reno Rudolf) ---------- */
function interactuarMascota() {
  const bubble = document.getElementById('mascot-bubble');
  const txt = document.getElementById('mascot-text');
  if (!bubble || !txt) return;

  const dentro = Object.keys(APP.estado?.entradas || {}).length;
  const total = (APP.familias || []).length;
  const fotos = Object.values(APP.estado?.nfotos || {}).reduce((a, n) => a + Number(n || 0), 0);

  const frases = [
    `¡Feliz Navidad! Ya han entrado ${dentro} de ${total} colegiados.`,
    `¡Llevamos ${fotos} fotos mágicas con Papá Noel!`,
    `Consejo de reno: en Puerta puedes sumar adultos o niños extra con un toque.`,
    `¿Sabías que cada invitación QR es única y lleva los nombres de los peques?`,
    `¡Sigo guiando el trineo mientras vosotros organizáis la fiesta!`
  ];
  txt.textContent = frases[Math.floor(Math.random() * frases.length)];
  bubble.classList.remove('hidden');

  if (MASCOT_TIMER) clearTimeout(MASCOT_TIMER);
  MASCOT_TIMER = setTimeout(() => bubble.classList.add('hidden'), 5000);
}

function aplicarEstadoMascota() {
  const visible = localStorage.getItem('navidad_mascot_visible') !== 'false';
  document.getElementById('mascot-widget')?.classList.toggle('hidden', !visible);
  const sw = document.getElementById('toggle-mascot-switch');
  if (sw) sw.checked = visible;
}

function toggleMascotaVisible(visible) {
  localStorage.setItem('navidad_mascot_visible', String(!!visible));
  aplicarEstadoMascota();
  showToast(visible ? 'Reno Rudolf activado' : 'Reno Rudolf oculto (puedes reactivarlo en Admin)', 'info');
}

/* ---------- Navegación ---------- */
function construirNavegacion(mantenerTab = false) {
  const items = [
    { id: 'puerta', label: 'Puerta', fullLabel: 'Control de Puerta', icon: 'scan-line', show: tienePermiso('entrada') },
    { id: 'fotos', label: 'Fotos', fullLabel: 'Fotos con Papá Noel', icon: 'camera', show: tienePermiso('foto') },
    { id: 'familias', label: 'Censo', fullLabel: 'Censo de Colegiados', icon: 'users', show: true },
    { id: 'correos', label: 'Tarjetas QR', fullLabel: 'Tarjetas QR y Correos', icon: 'mail', show: tienePermiso('correos') },
    { id: 'admin', label: 'Admin', fullLabel: 'Actividad y Admin', icon: 'shield-check', show: tienePermiso(['log', 'admin']) }
  ].filter(x => x.show);

  const deskNav = document.getElementById('desktop-nav');
  const mobNav = document.getElementById('mobile-tabbar');
  if (!deskNav || !mobNav) return;
  deskNav.innerHTML = '';
  mobNav.innerHTML = '';

  items.forEach(it => {
    const bDesk = document.createElement('button');
    bDesk.id = `nav-desk-${it.id}`;
    bDesk.onclick = () => cambiarTab(it.id);
    bDesk.className = 'w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all text-codegra-100 hover:bg-white/10 cursor-pointer';
    bDesk.innerHTML = `<i data-lucide="${it.icon}" class="w-5 h-5"></i><span>${it.fullLabel}</span>`;
    deskNav.appendChild(bDesk);

    const bMob = document.createElement('button');
    bMob.id = `nav-mob-${it.id}`;
    bMob.onclick = () => cambiarTab(it.id);
    bMob.className = 'flex-1 flex flex-col items-center justify-center py-1.5 gap-1 rounded-2xl text-[11px] font-bold text-slate-400 transition-all cursor-pointer';
    bMob.innerHTML = `<i data-lucide="${it.icon}" class="w-5 h-5"></i><span>${it.label}</span>`;
    mobNav.appendChild(bMob);
  });

  const ver = (id, si) => document.getElementById(id)?.classList.toggle('hidden', !si);
  ver('btn-importar-csv', tienePermiso('familias_editar'));
  ver('btn-nueva-familia', tienePermiso('familias_editar'));
  const exp = esAdmin() || tienePermiso('exportar');
  ver('btn-exportar-asistencia', exp);
  ver('btn-informe', exp);
  ver('btn-encuesta', exp);
  ver('btn-vaciar-censo', esAdmin());
  ver('btn-borrar-log', esAdmin());
  ver('panel-usuarios-admin', esAdmin());

  if (items.length > 0) {
    const sigue = items.some(i => i.id === APP.tabActual);
    if (mantenerTab && sigue) {
      // La pestaña abierta sigue permitida: no la recargamos (no se corta la cámara ni la familia activa)
      marcarTabActiva_(APP.tabActual);
      if (APP.tabActual === 'admin' && esAdmin() && typeof cargarUsuariosAdmin === 'function') cargarUsuariosAdmin();
    } else {
      const target = sigue ? APP.tabActual : items[0].id;
      cambiarTab(target);
    }
  }
  refreshIcons();
}

function cambiarTab(id) {
  detenerCamaras();
  const reno = document.getElementById('mascot-widget');
  if (reno) reno.style.visibility = '';
  APP.tabActual = id;
  if (id === 'puerta' && typeof reabrirCamaraPuertaSiToca === 'function') reabrirCamaraPuertaSiToca();

  document.querySelectorAll('.tab-panel').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${id}`)?.classList.remove('hidden');

  const titulos = {
    puerta: ['Control de Puerta', 'Acreditación por colegiado/a con QR único o listado'],
    fotos: ['Fotos con Papá Noel', 'Marcos navideños con logos oficiales y Drive'],
    familias: ['Censo de Colegiados', '1 fila por colegiado/a · Menores inscritos y galería'],
    correos: ['Tarjetas QR y Correos', 'Pase único por colegiado con nombres de sus menores'],
    admin: ['Actividad y Admin', 'Configuración del sistema, auditoría y usuarios']
  };
  if (titulos[id]) {
    const t = document.getElementById('header-title');
    const s = document.getElementById('header-subtitle');
    if (t) t.textContent = titulos[id][0];
    const corto = { puerta: 'Puerta', fotos: 'Fotos', familias: 'Censo', correos: 'Tarjetas QR', admin: 'Admin' }[id];
    const tc = document.getElementById('header-title-corto');
    if (tc) tc.textContent = corto || titulos[id][0];
    if (s) s.textContent = titulos[id][1];
  }

  marcarTabActiva_(id);

  if (id === 'fotos' && typeof seleccionarMarcoFoto === 'function') {
    seleccionarMarcoFoto(APP.familiaFotoActiva && APP.marcoSeleccionado ? APP.marcoSeleccionado : obtenerMarcoDefecto());
  }
  cambiarTabResto_(id);
}

function marcarTabActiva_(id) {
  document.querySelectorAll('[id^="nav-desk-"]').forEach(b => {
    const active = b.id === `nav-desk-${id}`;
    b.className = active
      ? 'w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold bg-navidad-600 text-white shadow-md cursor-pointer'
      : 'w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold text-codegra-100 hover:bg-white/10 cursor-pointer';
  });

  document.querySelectorAll('[id^="nav-mob-"]').forEach(b => {
    const active = b.id === `nav-mob-${id}`;
    b.className = active
      ? 'flex-1 flex flex-col items-center justify-center py-1.5 gap-1 rounded-2xl text-[11px] font-extrabold text-navidad-600 bg-navidad-50 cursor-pointer'
      : 'flex-1 flex flex-col items-center justify-center py-1.5 gap-1 rounded-2xl text-[11px] font-bold text-slate-400 cursor-pointer';
  });
  refreshIcons();
}

function cambiarTabResto_(id) {
  if (typeof actualizarBarraFotoMovil === 'function') actualizarBarraFotoMovil();
  if (id === 'fotos' && typeof pintarAvisoFotosPendientes === 'function') pintarAvisoFotosPendientes();
  if (id === 'correos' && typeof cargarEstadoCorreo === 'function') {
    cargarEstadoCorreo();
  }
  if (id === 'admin') {
    actualizarUIEntorno();
    if (typeof pintarAvisoBorradoFotos === 'function') pintarAvisoBorradoFotos();
    if (typeof pintarTarjetaOrganizacion === 'function') pintarTarjetaOrganizacion();
    if (typeof actualizarPrevisualizacionMarcoAdmin === 'function') {
      actualizarPrevisualizacionMarcoAdmin(obtenerMarcoDefecto());
    }
    if (tienePermiso('log') && typeof cargarLog === 'function') cargarLog();
    if (esAdmin()) {
      document.getElementById('panel-usuarios-admin')?.classList.remove('hidden');
      document.getElementById('btn-borrar-log')?.classList.remove('hidden');
      if (typeof cargarUsuariosAdmin === 'function') cargarUsuariosAdmin();
    }
  }
  refreshIcons();
}

/* ---------- Sincronización y KPIs ---------- */
async function sincronizarTodo(notificar = false) {
  const icon = document.getElementById('sync-icon');
  if (icon && notificar) icon.classList.add('animate-spin');

  try {
    const [rawFam, est] = await Promise.all([apiCall('cargar'), apiCall('estado')]);
    const parsed = typeof rawFam === 'string' ? JSON.parse(rawFam || '[]') : rawFam;
    APP.familias = Array.isArray(parsed) ? parsed : [];
    APP.estado = {
      sent: {}, cuota: 0, entradas: {}, fotos: {}, nfotos: {},
      ...(est || {})
    };
    if (!APP.estado.entradas) APP.estado.entradas = {};
    if (est?.marco && typeof aplicarMarcoDelServidor === 'function') aplicarMarcoDelServidor(est.marco);
    ULTIMA_SINC_CENSO = Date.now();

    // Las entradas guardadas sin conexión aún no están en el servidor: siguen contando como "dentro".
    if (typeof colaEntradas === 'function') {
      colaEntradas().forEach(it => { if (!APP.estado.entradas[it.id]) APP.estado.entradas[it.id] = it.hora; });
    }
    if (typeof guardarCopiaLocalDatos === 'function') guardarCopiaLocalDatos();

    actualizarKPIs();
    if (typeof renderListaPuerta === 'function') renderListaPuerta();
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
    if (typeof renderListaCorreos === 'function') renderListaCorreos();
    if (typeof pintarRecuento === 'function') pintarRecuento();

    if (notificar) showToast('Datos actualizados correctamente', 'success');
    if (typeof sincronizarColaPendiente === 'function') sincronizarColaPendiente();
    if (typeof subirFotosPendientes === 'function') subirFotosPendientes();
    refrescarMisPermisos();
    if (typeof precargarFirmas === 'function') precargarFirmas();
    if (typeof pintarAvisoBorradoFotos === 'function') pintarAvisoBorradoFotos();
    if (!APP.avisoBorradoMostrado && typeof avisoBorradoAlEntrar === 'function') {
      APP.avisoBorradoMostrado = true;
      avisoBorradoAlEntrar();
    }
  } catch (e) {
    // Sin conexión: usamos la última copia guardada en el móvil para que la puerta siga funcionando.
    if (e.esRed && typeof cargarCopiaLocalDatos === 'function' && cargarCopiaLocalDatos()) {
      actualizarKPIs();
      if (typeof renderListaPuerta === 'function') renderListaPuerta();
      if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
      if (typeof renderListaCorreos === 'function') renderListaCorreos();
      showToast('Sin conexión: usando los últimos datos guardados en este móvil', 'warning');
      return;
    }
    showToast(e.message, 'error');
    throw e;
  } finally {
    if (typeof actualizarIndicadorConexion === 'function') actualizarIndicadorConexion();
    const iconEnd = document.getElementById('sync-icon');
    if (iconEnd) iconEnd.classList.remove('animate-spin');
  }
}

function actualizarKPIs() {
  const total = APP.familias.length;
  const totalNinosInscritos = APP.familias.reduce((acc, f) =>
    acc + (Array.isArray(f.kids) ? f.kids.length : 0) + Number(f.extraNinos || 0), 0);

  const dentroIds = Object.keys(APP.estado.entradas || {});
  const dentro = dentroIds.length;
  let ninosDentro = 0;
  dentroIds.forEach(id => {
    const f = APP.familias.find(x => x.id === id);
    if (f) ninosDentro += (Array.isArray(f.kids) ? f.kids.length : 0) + Number(f.extraNinos || 0);
  });
  const totalFotos = Object.values(APP.estado.nfotos || {}).reduce((acc, n) => acc + Number(n || 0), 0);

  ['kpi-dentro', 'mob-kpi-dentro'].forEach(i => { const el = document.getElementById(i); if (el) el.textContent = dentro; });
  ['kpi-total', 'mob-kpi-total'].forEach(i => { const el = document.getElementById(i); if (el) el.textContent = total; });
  ['kpi-ninos', 'mob-kpi-ninos'].forEach(i => { const el = document.getElementById(i); if (el) el.textContent = `${ninosDentro}/${totalNinosInscritos}`; });
  ['kpi-fotos', 'mob-kpi-fotos'].forEach(i => { const el = document.getElementById(i); if (el) el.textContent = totalFotos; });
}

/* ---------- Modales y Contraseña Propia ---------- */
function cerrarModal(id) { document.getElementById(id)?.classList.add('hidden'); }
function abrirMenuPerfilMovil() { document.getElementById('modal-perfil-movil')?.classList.remove('hidden'); refreshIcons(); }
function abrirModalClave() {
  const v = document.getElementById('clave-vieja');
  const n = document.getElementById('clave-nueva');
  if (v) v.value = '';
  if (n) n.value = '';
  document.getElementById('modal-clave')?.classList.remove('hidden');
}

async function cambiarClaveForm(e) {
  e.preventDefault();
  try {
    const res = await apiCall('cambiarClave', document.getElementById('clave-vieja')?.value || '', document.getElementById('clave-nueva')?.value || '');
    if (res.token) {
      APP.token = res.token;
      localStorage.setItem(STORAGE_KEYS.TOKEN, APP.token);
    }
    cerrarModal('modal-clave');
    showToast('Contraseña actualizada con éxito', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------- Arranque Inicial ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  await cargarVistasHTML();
  aplicarEstadoMascota();
  actualizarUIEntorno();
  refreshIcons();

  if (APP.demoMode && APP.demoEnabled) {
    entrarModoDemo();
  } else if (APP.token && APP.user) {
    APP.demoMode = false;
    iniciarApp();
  }
});
