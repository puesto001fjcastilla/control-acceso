/* =====================================================================
 * LÓGICA DE INTERFAZ: LOGIN, NAVEGACIÓN, PUERTA, FOTOMATÓN, CENSO Y ADMIN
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
  document.getElementById('view-app')?.classList.add('hidden');
  document.getElementById('view-login')?.classList.remove('hidden');
  document.getElementById('desk-usuarios-activos-box')?.classList.add('hidden');
  document.getElementById('mob-usuarios-activos-box')?.classList.add('hidden');
  actualizarUIEntorno();
}

function iniciarApp() {
  document.getElementById('view-login')?.classList.add('hidden');
  document.getElementById('view-app')?.classList.remove('hidden');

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

  actualizarUIEntorno();
  construirNavegacion();
  sincronizarTodo(false);
  if (typeof esSuperAdmin === 'function' && esSuperAdmin()) {
    cargarUsuariosActivosSidebar();
  }
}

/* ---------- Superadmin: Usuarios Activos + Filtro rápido de Log ---------- */
async function cargarUsuariosActivosSidebar() {
  if (typeof esSuperAdmin !== 'function' || !esSuperAdmin()) {
    document.getElementById('desk-usuarios-activos-box')?.classList.add('hidden');
    document.getElementById('mob-usuarios-activos-box')?.classList.add('hidden');
    return;
  }
  try {
    const lista = (await apiCall('usuarios')) || [];
    const activos = lista.filter(u => u.activo !== false);

    const deskBox = document.getElementById('desk-usuarios-activos-box');
    const deskList = document.getElementById('desk-usuarios-activos-list');
    const mobBox = document.getElementById('mob-usuarios-activos-box');
    const mobList = document.getElementById('mob-usuarios-activos-list');

    if (deskBox && deskList) {
      deskBox.classList.remove('hidden');
      deskList.innerHTML = activos.map(u => `
        <button onclick="filtrarLogPorUsuario('${escapeHtml(u.u)}')"
          class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-left transition-colors cursor-pointer">
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-1.5 h-1.5 rounded-full bg-elfo-600 shrink-0"></span>
            <span class="text-xs font-semibold text-white truncate">${escapeHtml(u.nombre || u.u)}</span>
          </span>
          <span class="text-[10px] font-mono text-codegra-200 shrink-0">${escapeHtml(u.u)}</span>
        </button>`).join('');
    }

    if (mobBox && mobList) {
      mobBox.classList.remove('hidden');
      mobList.innerHTML = activos.map(u => `
        <button onclick="cerrarModal('modal-perfil-movil'); filtrarLogPorUsuario('${escapeHtml(u.u)}')"
          class="px-3 py-1.5 rounded-full bg-hielo-50 hover:bg-navidad-50 border border-hielo-200 text-xs font-bold text-codegra-800 flex items-center gap-1.5">
          <span class="w-1.5 h-1.5 rounded-full bg-elfo-600"></span>
          ${escapeHtml(u.nombre || u.u)}
        </button>`).join('');
    }
  } catch (e) {}
}

async function filtrarLogPorUsuario(usuario) {
  LOG_FILTRO_USUARIO = usuario || '';
  if (APP.tabActual !== 'admin') cambiarTab('admin');
  await cargarLog();
}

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
    `¡Llevamos ${fotos} fotos mágicas guardadas en el fotomatón!`,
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
function construirNavegacion() {
  const items = [
    { id: 'puerta', label: 'Puerta', fullLabel: 'Control de Puerta', icon: 'scan-line', show: tienePermiso('entrada') },
    { id: 'fotos', label: 'Fotomatón', fullLabel: 'Fotomatón Papá Noel', icon: 'camera', show: tienePermiso('foto') },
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

  if (tienePermiso('familias_editar')) {
    document.getElementById('btn-importar-csv')?.classList.remove('hidden');
    document.getElementById('btn-nueva-familia')?.classList.remove('hidden');
  }
  if (esAdmin()) {
    document.getElementById('btn-vaciar-censo')?.classList.remove('hidden');
    document.getElementById('btn-borrar-log')?.classList.remove('hidden');
  }

  if (items.length > 0) {
    const target = items.some(i => i.id === APP.tabActual) ? APP.tabActual : items[0].id;
    cambiarTab(target);
  }
  refreshIcons();
}

function cambiarTab(id) {
  detenerCamaras();
  APP.tabActual = id;

  document.querySelectorAll('.tab-panel').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${id}`)?.classList.remove('hidden');

  const titulos = {
    puerta: ['Control de Puerta', 'Acreditación por colegiado/a con QR único o listado'],
    fotos: ['Fotomatón Papá Noel', 'Marcos navideños con logos oficiales y Drive'],
    familias: ['Censo de Colegiados', '1 fila por colegiado/a · Menores inscritos y galería'],
    correos: ['Tarjetas QR y Correos', 'Pase único por colegiado con nombres de sus menores'],
    admin: ['Actividad y Admin', 'Configuración del sistema, auditoría y usuarios']
  };
  if (titulos[id]) {
    const t = document.getElementById('header-title');
    const s = document.getElementById('header-subtitle');
    if (t) t.textContent = titulos[id][0];
    if (s) s.textContent = titulos[id][1];
  }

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

  if (id === 'fotos') seleccionarMarcoFoto(obtenerMarcoDefecto());
  if (id === 'correos') cargarEstadoCorreo();
  if (id === 'admin') {
    actualizarUIEntorno();
    actualizarPrevisualizacionMarcoAdmin(obtenerMarcoDefecto());
    if (tienePermiso('log')) cargarLog();
    if (esAdmin()) {
      document.getElementById('panel-usuarios-admin')?.classList.remove('hidden');
      document.getElementById('btn-borrar-log')?.classList.remove('hidden');
      cargarUsuariosAdmin();
    }
  }
  refreshIcons();
}

/* ---------- Sincronización y KPIs Derivados ---------- */
async function sincronizarTodo(notificar = false) {
  const icon = document.getElementById('sync-icon');
  if (icon && notificar) {
    icon.classList.add('animate-spin');
    icon.style.animation = 'spin 1s linear infinite';
  }
  try {
    const [rawFam, est] = await Promise.all([apiCall('cargar'), apiCall('estado')]);
    APP.familias = typeof rawFam === 'string' ? JSON.parse(rawFam) : rawFam;
    APP.estado = est || { sent: {}, cuota: 0, entradas: {}, fotos: {}, nfotos: {} };

    actualizarKPIs();
    renderListaPuerta();
    renderTablaFamilias();
    renderListaCorreos();

    if (notificar) showToast('Datos actualizados correctamente', 'success');
  } catch (e) {
    showToast(e.message, 'error');
    throw e;
  } finally {
    const iconEnd = document.getElementById('sync-icon');
    if (iconEnd) {
      iconEnd.classList.remove('animate-spin');
      iconEnd.style.animation = '';
    }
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

/* ---------- 1. Control de Puerta ---------- */
function validarManualPuerta(e) {
  e.preventDefault();
  const inp = document.getElementById('input-qr-puerta');
  const val = (inp?.value || '').trim();
  if (!val) return;
  if (inp) inp.value = '';
  procesarLecturaPuerta(val);
}

async function procesarLecturaPuerta(raw) {
  const { id, firma } = parsearCodigoQR(raw);
  const resBox = document.getElementById('res-puerta');
  const fam = APP.familias.find(f => f.id === id);
  const nomCompleto = fam ? nombreCompletoFam(fam) : id;

  try {
    const r = await apiCall('pasar', id, horaActual(), firma);
    if (!resBox) return;
    resBox.classList.remove('hidden');

    if (r.ok) {
      APP.estado.entradas[id] = r.when;
      actualizarKPIs();
      renderListaPuerta();
      renderTablaFamilias();
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-elfo-50 border-elfo-600/30 text-elfo-700 space-y-3';
      resBox.innerHTML = `
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-elfo-600 text-white flex items-center justify-center shrink-0">
            <i data-lucide="check" class="w-6 h-6"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-festive text-sm font-bold">¡ACCESO AUTORIZADO! (${escapeHtml(r.when)})</p>
            <p class="text-sm font-bold text-codegra-800 mt-0.5 leading-snug">${escapeHtml(nomCompleto)} ${fam?.num ? `(Col. ${escapeHtml(fam.num)})` : ''}</p>
            <p class="text-xs text-slate-600 mt-1">
              ${fam && fam.kids?.length ? `Menores (${fam.kids.length}): <strong>${escapeHtml(fam.kids.join(', '))}</strong>` : 'Sin menores inscritos'}
            </p>
          </div>
        </div>

        <div class="pt-3 border-t border-elfo-200/80 space-y-2.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div class="bg-white rounded-xl border border-elfo-200 px-3 py-2 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-codegra-800 whitespace-nowrap">Adultos extra</span>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="ajustarExtraRapido('${id}', 'adultos', -1)" class="w-9 h-9 rounded-lg bg-hielo-100 hover:bg-hielo-200 active:scale-95 text-codegra-900 font-extrabold text-base flex items-center justify-center cursor-pointer shrink-0">−</button>
                <span id="extra-adultos-${id}" class="w-6 text-center font-mono text-base font-bold text-codegra-900">${Number(fam?.extraAdultos || 0)}</span>
                <button type="button" onclick="ajustarExtraRapido('${id}', 'adultos', 1)" class="w-9 h-9 rounded-lg bg-codegra-800 hover:bg-codegra-900 active:scale-95 text-white font-extrabold text-base flex items-center justify-center cursor-pointer shrink-0">+</button>
              </div>
            </div>
            <div class="bg-white rounded-xl border border-elfo-200 px-3 py-2 flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-codegra-800 whitespace-nowrap">Niños extra</span>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="ajustarExtraRapido('${id}', 'ninos', -1)" class="w-9 h-9 rounded-lg bg-hielo-100 hover:bg-hielo-200 active:scale-95 text-codegra-900 font-extrabold text-base flex items-center justify-center cursor-pointer shrink-0">−</button>
                <span id="extra-ninos-${id}" class="w-6 text-center font-mono text-base font-bold text-codegra-900">${Number(fam?.extraNinos || 0)}</span>
                <button type="button" onclick="ajustarExtraRapido('${id}', 'ninos', 1)" class="w-9 h-9 rounded-lg bg-navidad-600 hover:bg-navidad-700 active:scale-95 text-white font-extrabold text-base flex items-center justify-center cursor-pointer shrink-0">+</button>
              </div>
            </div>
          </div>
          <button type="button" id="btn-guardar-extras-${id}" onclick="guardarExtrasDesdePuerta('${id}')"
            class="w-full py-2.5 px-4 rounded-xl bg-elfo-600 hover:bg-elfo-700 active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5">
            <span>Guardar extras en su ficha</span>
          </button>
        </div>`;
      showToast(`Entrada registrada: ${nomCompleto}`, 'success');
    } else if (r.motivo === 'qr_invalido') {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-navidad-50 border-navidad-200 text-navidad-700';
      resBox.innerHTML = `<p class="font-bold text-sm">⛔ QR NO VÁLIDO O MANIPULADO</p><p class="text-xs mt-1">La firma criptográfica no coincide con el código ${escapeHtml(id)}.</p>`;
      showToast('QR inválido detectado', 'error');
    } else {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-estrella-100/70 border-estrella-400 text-amber-900';
      resBox.innerHTML = `
        <p class="font-festive text-sm font-bold">⚠️ ESTE COLEGIADO YA ENTRÓ (${escapeHtml(r.when)})</p>
        <p class="text-xs font-semibold mt-0.5">${escapeHtml(nomCompleto)}</p>`;
      showToast(`Ya había entrado a las ${r.when}`, 'warning');
    }
    refreshIcons();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function ajustarExtraRapido(id, tipo, delta) {
  const f = APP.familias.find(x => x.id === id);
  if (!f) return;

  const actual = tipo === 'adultos' ? Number(f.extraAdultos || 0) : Number(f.extraNinos || 0);
  const nuevo = Math.max(0, actual + delta);

  if (tipo === 'adultos') f.extraAdultos = nuevo;
  else f.extraNinos = nuevo;

  const span = document.getElementById(`extra-${tipo}-${id}`);
  if (span) span.textContent = nuevo;

  const btn = document.getElementById(`btn-guardar-extras-${id}`);
  if (btn) {
    btn.className = 'w-full py-2.5 px-4 rounded-xl bg-navidad-600 hover:bg-navidad-700 active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5';
    btn.innerHTML = '<span>Guardar cambios en su ficha</span>';
  }
}

async function guardarExtrasDesdePuerta(id) {
  const f = APP.familias.find(x => x.id === id);
  const btn = document.getElementById(`btn-guardar-extras-${id}`);
  if (!f) return;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>Guardando...</span>';
  }
  try {
    await apiCall('familiaGuardar', { ...f }, false);
    actualizarKPIs();
    renderListaPuerta();
    renderTablaFamilias();
    if (btn) {
      btn.className = 'w-full py-2.5 px-4 rounded-xl bg-elfo-600 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5';
      btn.innerHTML = '<span>✓ Guardado en su ficha</span>';
    }
    showToast(`Extras guardados para ${nombreCompletoFam(f)}`, 'success');
  } catch (e) {
    if (btn) btn.innerHTML = '<span>Reintentar guardado</span>';
    showToast(e.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function setFiltroPuerta(f) {
  APP.filtroPuerta = f;
  ['todos', 'pendientes', 'dentro'].forEach(k => {
    const btn = document.getElementById(`fp-${k}`);
    if (!btn) return;
    btn.className = k === f
      ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-codegra-800 shadow-xs cursor-pointer'
      : 'px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 cursor-pointer';
  });
  renderListaPuerta();
}

function renderListaPuerta() {
  const q = (document.getElementById('search-puerta')?.value || '').toLowerCase().trim();
  const cont = document.getElementById('lista-puerta');
  if (!cont) return;

  const filtradas = APP.familias.filter(f => {
    const dentro = !!APP.estado.entradas[f.id];
    if (APP.filtroPuerta === 'pendientes' && dentro) return false;
    if (APP.filtroPuerta === 'dentro' && !dentro) return false;
    if (!q) return true;
    return `${f.id} ${f.num} ${nombreCompletoFam(f)} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  if (filtradas.length === 0) {
    cont.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">No hay colegiados que coincidan con el filtro actual.</div>`;
    return;
  }

  cont.innerHTML = filtradas.map(f => {
    const hora = APP.estado.entradas[f.id];
    const dentro = !!hora;
    const kids = f.kids || [];
    const extA = Number(f.extraAdultos || 0);
    const extN = Number(f.extraNinos || 0);
    return `
      <div class="p-3.5 rounded-2xl border ${dentro ? 'bg-elfo-50/70 border-elfo-200' : 'bg-white border-hielo-200'} flex items-center justify-between gap-3 transition-all">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            ${f.num ? `<span class="text-[11px] font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
            <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-[10px] font-extrabold">${kids.length + extN} ${kids.length + extN === 1 ? 'niño' : 'niños'}</span>
            ${extA > 0 ? `<span class="px-2 py-0.5 rounded-full bg-codegra-100 text-codegra-800 text-[10px] font-extrabold">+${extA} ad.</span>` : ''}
            ${dentro ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">✓ Entró ${escapeHtml(hora)}</span>` : ''}
          </div>
          <p class="text-sm font-bold text-codegra-900 truncate mt-1">${escapeHtml(nombreCompletoFam(f))}</p>
          <p class="text-xs text-slate-500 truncate">
            ${kids.length ? `🎄 ${escapeHtml(kids.join(', '))}` : 'Sin menores registrados'}
          </p>
        </div>
        <div class="shrink-0">
          ${dentro
            ? `<button onclick="alternarEntradaManual('${f.id}', false)" class="px-3 py-2 rounded-xl bg-white hover:bg-navidad-50 text-slate-500 hover:text-navidad-600 border border-hielo-200 text-xs font-bold transition-colors cursor-pointer">Anular</button>`
            : `<button onclick="procesarLecturaPuerta('${f.id}')" class="px-4 py-2.5 rounded-xl bg-navidad-600 hover:bg-navidad-700 active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer">Dar Paso</button>`
          }
        </div>
      </div>`;
  }).join('');
}

async function alternarEntradaManual(id, marcar) {
  try {
    await apiCall('entrada', id, marcar, marcar ? horaActual() : '');
    if (marcar) APP.estado.entradas[id] = horaActual();
    else delete APP.estado.entradas[id];
    actualizarKPIs();
    renderListaPuerta();
    renderTablaFamilias();
    showToast(marcar ? 'Entrada marcada manualmente' : 'Entrada anulada', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

/* ---------- 2. Fotomatón ---------- */
function seleccionarMarcoFoto(marco) {
  APP.marcoSeleccionado = marco;
  ['belen', 'bastones', 'acebo', 'postal', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`marco-btn-${m}`);
    if (!btn) return;
    btn.className = m === marco
      ? 'p-2.5 rounded-2xl border-2 border-navidad-600 bg-navidad-50 text-left transition-all cursor-pointer shadow-xs'
      : 'p-2.5 rounded-2xl border-2 border-hielo-200 bg-white hover:bg-hielo-50 text-left transition-all cursor-pointer';
  });
}

function validarManualFoto(e) {
  e.preventDefault();
  const inp = document.getElementById('input-qr-fotos');
  const val = (inp?.value || '').trim();
  if (!val) return;
  if (inp) inp.value = '';
  procesarLecturaFoto(val);
}

async function procesarLecturaFoto(raw) {
  const { id, firma } = parsearCodigoQR(raw);
  const resBox = document.getElementById('res-foto-turno');
  const fam = APP.familias.find(f => f.id === id);

  try {
    const r = await apiCall('pasarFoto', id, horaActual(), firma);
    if (!resBox) return;
    resBox.classList.remove('hidden');

    if (r.ok) {
      APP.estado.fotos[id] = r.when;
      APP.estado.nfotos[id] = r.n || 0;
      APP.familiaFotoActiva = fam || { id, nombre: id, apellidos: '', num: '', kids: [] };
      const nomCompleto = nombreCompletoFam(APP.familiaFotoActiva);

      resBox.className = 'rounded-2xl p-3.5 border bg-elfo-50 border-elfo-200 text-elfo-700 text-xs font-bold';
      resBox.textContent = r.reanuda
        ? `✓ Sesión reanudada para ${nomCompleto} (${r.n} fotos previas)`
        : `✓ Turno de fotos activado para ${nomCompleto}`;

      activarPanelDisparoFoto();
      showToast('Colegiado listo en el set de fotos', 'success');
    } else {
      resBox.className = 'rounded-2xl p-3.5 border bg-navidad-50 border-navidad-200 text-navidad-700 text-xs';
      if (r.motivo === 'sin_entrada') {
        resBox.innerHTML = `
          <div class="space-y-2.5">
            <p><strong>⛔ No ha pasado por puerta:</strong> ${escapeHtml(fam ? nombreCompletoFam(fam) : id)} aún no tiene registrada su entrada.</p>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="registrarEntradaDesdeFotomaton('${id}')" class="px-3 py-2 rounded-xl bg-elfo-600 hover:bg-elfo-700 text-white text-xs font-bold cursor-pointer">
                ✓ Marcar entrada y activar foto
              </button>
              <button type="button" onclick="cambiarTab('puerta'); toggleCamara('puerta');" class="px-3 py-2 rounded-xl bg-codegra-800 hover:bg-codegra-900 text-white text-xs font-bold cursor-pointer">
                Ir a Escanear Entrada
              </button>
            </div>
          </div>`;
      } else if (r.motivo === 'ya_foto') {
        resBox.innerHTML = `<strong>⚠️ Turno ocupado:</strong> Sesión iniciada por <strong>${escapeHtml(r.por)}</strong> a las ${escapeHtml(r.when)}.`;
      } else {
        resBox.innerHTML = `<strong>⛔ QR no válido.</strong>`;
      }
      showToast('No se pudo activar el turno de fotos', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function registrarEntradaDesdeFotomaton(id) {
  try {
    await apiCall('pasar', id, horaActual(), '');
    APP.estado.entradas[id] = horaActual();
    actualizarKPIs();
    renderListaPuerta();
    renderTablaFamilias();
    await procesarLecturaFoto(id);
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function activarPanelDisparoFoto() {
  const f = APP.familiaFotoActiva;
  if (!f) return;
  document.getElementById('fotomaton-empty')?.classList.add('hidden');
  document.getElementById('fotomaton-activo')?.classList.remove('hidden');
  const elId = document.getElementById('fm-fam-id');
  const elNum = document.getElementById('fm-fam-num');
  const elNom = document.getElementById('fm-fam-nombre');
  const elKids = document.getElementById('fm-fam-kids');
  if (elId) elId.textContent = f.id;
  if (elNum) elNum.textContent = f.num ? `Col. ${f.num}` : 'Sin nº colegiado';
  if (elNom) elNom.textContent = nombreCompletoFam(f);
  if (elKids) elKids.textContent = f.kids?.length ? `Menores (${f.kids.length}): ${f.kids.join(', ')}` : '';

  const n = APP.estado.nfotos[f.id] || 0;
  const badge = document.getElementById('badge-fotos-subidas');
  if (badge) {
    badge.classList.remove('hidden');
    badge.textContent = `${n} ${n === 1 ? 'foto subida' : 'fotos subidas'}`;
  }
}

function cerrarTurnoFoto() {
  APP.familiaFotoActiva = null;
  document.getElementById('fotomaton-activo')?.classList.add('hidden');
  document.getElementById('fotomaton-empty')?.classList.remove('hidden');
  document.getElementById('badge-fotos-subidas')?.classList.add('hidden');
  document.getElementById('fm-upload-status')?.classList.add('hidden');
}

async function procesarFotoCapturada(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !APP.familiaFotoActiva) return;

  const statusBox = document.getElementById('fm-upload-status');
  const statusTitle = document.getElementById('fm-status-title');
  const statusSub = document.getElementById('fm-status-sub');
  const previewImg = document.getElementById('fm-preview-img');
  const dlLink = document.getElementById('fm-download-framed');

  statusBox?.classList.remove('hidden');
  dlLink?.classList.add('hidden');
  if (statusTitle) statusTitle.textContent = 'Aplicando plantilla navideña y logos...';
  if (statusSub) statusSub.textContent = 'Preparando envío seguro a Google Drive';

  try {
    const f = APP.familiaFotoActiva;
    const nomCompleto = nombreCompletoFam(f);
    const { dataUrl, base64 } = await componerFotoConPlantilla(file, APP.marcoSeleccionado, f);
    if (previewImg) previewImg.src = dataUrl;
    if (dlLink) {
      dlLink.href = dataUrl;
      dlLink.download = `navidad2026_${f.id}_${Date.now()}.jpg`;
      dlLink.classList.remove('hidden');
    }

    if (statusTitle) statusTitle.textContent = 'Subiendo retrato a carpeta del colegiado...';
    const r = await apiCall('subirFoto', { id: f.id, b64: base64, ts: Date.now() });

    APP.estado.nfotos[f.id] = r.n;
    if (!APP.fotosPorFamiliaCache[f.id]) APP.fotosPorFamiliaCache[f.id] = [];
    APP.fotosPorFamiliaCache[f.id].push({
      id: 'local_' + Date.now(),
      nombre: `${f.num || f.id}_${r.n}.jpg`,
      fecha: horaActual(),
      dataUrl
    });

    actualizarKPIs();
    activarPanelDisparoFoto();
    renderTablaFamilias();

    if (statusTitle) statusTitle.textContent = `✅ Guardada en Drive y en Perfil del Colegiado (Foto #${r.n})`;
    if (statusSub) statusSub.textContent = `Carpeta: ${f.num || f.id} - ${nomCompleto}`;
    showToast(`Foto #${r.n} enmarcada y subida correctamente`, 'success');
  } catch (err) {
    if (statusTitle) statusTitle.textContent = '❌ Error al procesar o subir la foto';
    if (statusSub) statusSub.textContent = err.message;
    showToast(err.message, 'error');
  }
  refreshIcons();
}

/* ---------- 3. Censo y Galería (1 fila por colegiado/a) ---------- */
function limpiarFiltrosCenso() {
  const s = document.getElementById('search-familias');
  const e = document.getElementById('filtro-censo-entrada');
  const f = document.getElementById('filtro-censo-fotos');
  const o = document.getElementById('filtro-censo-obs');
  if (s) s.value = '';
  if (e) e.value = 'todos';
  if (f) f.value = 'todos';
  if (o) o.value = 'todos';
  renderTablaFamilias();
}

function renderTablaFamilias() {
  const q = (document.getElementById('search-familias')?.value || '').toLowerCase().trim();
  const fEntrada = document.getElementById('filtro-censo-entrada')?.value || 'todos';
  const fFotos = document.getElementById('filtro-censo-fotos')?.value || 'todos';
  const fObs = document.getElementById('filtro-censo-obs')?.value || 'todos';
  const canEdit = tienePermiso('familias_editar');

  const hayFiltro = Boolean(q || fEntrada !== 'todos' || fFotos !== 'todos' || fObs !== 'todos');
  document.getElementById('btn-limpiar-filtros-censo')?.classList.toggle('hidden', !hayFiltro);

  const lista = APP.familias.filter(f => {
    const entro = Boolean(APP.estado.entradas[f.id]);
    const nf = Number(APP.estado.nfotos[f.id] || 0);
    const tieneObs = Boolean(String(f.obs || '').trim());

    if (fEntrada === 'si' && !entro) return false;
    if (fEntrada === 'no' && entro) return false;

    if (fFotos === 'si' && nf === 0) return false;
    if (fFotos === 'no' && nf > 0) return false;

    if (fObs === 'si' && !tieneObs) return false;
    if (fObs === 'no' && tieneObs) return false;

    if (!q) return true;
    return `${f.id} ${f.num} ${nombreCompletoFam(f)} ${f.email || ''} ${f.movil || ''} ${f.obs || ''} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  const badgeCount = document.getElementById('censo-count-badge');
  if (badgeCount) {
    badgeCount.textContent = `Mostrando ${lista.length} de ${APP.familias.length}`;
  }

  const tbody = document.getElementById('familias-table-body');
  const mobCards = document.getElementById('familias-cards-mobile');
  if (!tbody || !mobCards) return;

  tbody.innerHTML = lista.map(f => {
    const entro = APP.estado.entradas[f.id];
    const nf = APP.estado.nfotos[f.id] || 0;
    const kids = f.kids || [];
    const extA = Number(f.extraAdultos || 0);
    const extN = Number(f.extraNinos || 0);
    return `
      <tr onclick="abrirPerfilFamilia('${f.id}')" class="hover:bg-hielo-100/70 transition-colors cursor-pointer">
        <td class="py-3.5 px-4">
          <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
          <div class="text-xs text-slate-600 font-bold mt-0.5">${f.num ? 'Col. ' + escapeHtml(f.num) : '—'}</div>
        </td>
        <td class="py-3.5 px-4">
          <p class="font-bold text-codegra-900 hover:text-navidad-600 transition-colors">${escapeHtml(nombreCompletoFam(f))}</p>
          ${extA > 0 ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-codegra-50 text-codegra-800 text-[10px] font-bold">+${extA} adultos extra</span>` : ''}
          ${f.obs ? `<p class="text-[11px] text-estrella-600 font-semibold mt-0.5">📝 ${escapeHtml(f.obs)}</p>` : ''}
        </td>
        <td class="py-3.5 px-4">
          <div class="flex items-center gap-1.5 mb-0.5">
            <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-[10px] font-extrabold">Total niños: ${kids.length + extN}</span>
            ${extN > 0 ? `<span class="text-[10px] font-bold text-navidad-600">(+${extN} extra)</span>` : ''}
          </div>
          <span class="text-xs font-semibold text-slate-700">${kids.length ? escapeHtml(kids.join(', ')) : '—'}</span>
        </td>
        <td class="py-3.5 px-4 text-xs text-slate-600">
          ${f.movil ? `<div class="font-semibold text-codegra-800">📱 ${escapeHtml(f.movil)}</div>` : ''}
          ${f.email ? `<div class="truncate max-w-[200px]">${escapeHtml(f.email)}</div>` : (!f.movil ? '<span class="text-slate-300">Oculto</span>' : '')}
        </td>
        <td class="py-3.5 px-4">
          <div class="flex flex-col gap-1 items-start">
            ${entro
              ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">Entró ${escapeHtml(entro)}</span>`
              : `<span class="px-2 py-0.5 rounded-full bg-hielo-100 text-slate-500 text-[11px] font-semibold">Pendiente</span>`}
            <span class="px-2 py-0.5 rounded-full ${nf > 0 ? 'bg-navidad-100 text-navidad-700 font-bold' : 'bg-slate-100 text-slate-400'} text-[11px]">
              📸 ${nf} ${nf === 1 ? 'foto' : 'fotos'}
            </span>
          </div>
        </td>
        <td class="py-3.5 px-4 text-right space-x-1" onclick="event.stopPropagation()">
          <button onclick="abrirPerfilFamilia('${f.id}')" class="p-2 rounded-xl bg-navidad-50 hover:bg-navidad-100 text-navidad-600 cursor-pointer" title="Ver Perfil y Fotos">
            <i data-lucide="images" class="w-4 h-4"></i>
          </button>
          <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver Tarjeta QR">
            <i data-lucide="qr-code" class="w-4 h-4"></i>
          </button>
          ${canEdit ? `
            <button onclick="abrirModalFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-estrella-100 text-codegra-800 cursor-pointer" title="Editar">
              <i data-lucide="pencil" class="w-4 h-4"></i>
            </button>
            <button onclick="eliminarFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer" title="Borrar">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>` : ''}
        </td>
      </tr>`;
  }).join('');

  mobCards.innerHTML = lista.map(f => {
    const entro = APP.estado.entradas[f.id];
    const nf = APP.estado.nfotos[f.id] || 0;
    const kids = f.kids || [];
    const extA = Number(f.extraAdultos || 0);
    const extN = Number(f.extraNinos || 0);
    return `
      <div onclick="abrirPerfilFamilia('${f.id}')" class="p-4 rounded-2xl border border-hielo-200 bg-white space-y-2.5 cursor-pointer active:scale-[0.99] transition-all">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
              ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-[10px] font-extrabold">${kids.length + extN} ${kids.length + extN === 1 ? 'niño' : 'niños'}</span>
              ${extA > 0 ? `<span class="px-2 py-0.5 rounded-full bg-codegra-100 text-codegra-800 text-[10px] font-extrabold">+${extA} ad.</span>` : ''}
              ${entro ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">✓ ${escapeHtml(entro)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-full ${nf > 0 ? 'bg-navidad-100 text-navidad-700 font-bold' : 'bg-slate-100 text-slate-400'} text-[11px]">📸 ${nf}</span>
            </div>
            <p class="font-bold text-codegra-900 mt-1">${escapeHtml(nombreCompletoFam(f))}</p>
            ${f.obs ? `<p class="text-[11px] text-estrella-600 font-semibold mt-0.5">📝 ${escapeHtml(f.obs)}</p>` : ''}
          </div>
          <div class="flex gap-1" onclick="event.stopPropagation()">
            <button onclick="abrirPerfilFamilia('${f.id}')" class="p-2 rounded-xl bg-navidad-50 text-navidad-600"><i data-lucide="images" class="w-4 h-4"></i></button>
            <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="qr-code" class="w-4 h-4"></i></button>
            ${canEdit ? `<button onclick="abrirModalFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
          </div>
        </div>
        <p class="text-xs text-slate-600">${kids.length ? `🎄 ${escapeHtml(kids.join(', '))}` : 'Sin menores registrados'}</p>
      </div>`;
  }).join('');

  refreshIcons();
}

async function abrirPerfilFamilia(id) {
  const f = APP.familias.find(x => x.id === id);
  if (!f) return;
  APP.perfilFamiliaId = id;
  const kids = f.kids || [];

  const pfId = document.getElementById('pf-id');
  const pfNom = document.getElementById('pf-nombre');
  const pfSub = document.getElementById('pf-sub');
  const pfKids = document.getElementById('pf-kids');
  if (pfId) pfId.textContent = f.id;
  if (pfNom) pfNom.textContent = nombreCompletoFam(f);
  if (pfSub) pfSub.textContent = `${f.num ? 'Colegiado/a Nº ' + f.num : 'Sin nº colegiado'} · Total niños: ${kids.length + Number(f.extraNinos || 0)}`;
  if (pfKids) pfKids.textContent = kids.length ? `${kids.join(', ')} (${kids.length})` : 'Sin menores inscritos';

  const horaEnt = APP.estado.entradas[f.id];
  const entEl = document.getElementById('pf-entrada');
  if (entEl) {
    if (horaEnt) {
      entEl.textContent = `✓ Dentro desde las ${horaEnt}`;
      entEl.className = 'text-xs font-bold text-elfo-700 mt-1';
    } else {
      entEl.textContent = 'Aún no ha entrado';
      entEl.className = 'text-xs font-semibold text-slate-400 mt-1';
    }
  }

  const pfContacto = document.getElementById('pf-contacto');
  if (pfContacto) pfContacto.textContent = [f.movil, f.email].filter(Boolean).join(' · ') || 'No visible';

  const btnFoto = document.getElementById('pf-btn-ir-fotomaton');
  if (btnFoto) {
    if (tienePermiso('foto') && horaEnt) btnFoto.classList.remove('hidden');
    else btnFoto.classList.add('hidden');
  }

  const grid = document.getElementById('pf-galeria-grid');
  const countEl = document.getElementById('pf-fotos-count');
  if (countEl) countEl.textContent = APP.estado.nfotos[f.id] || 0;

  if (grid) {
    grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
      <i data-lucide="loader-2" class="w-5 h-5 animate-spin text-codegra-700"></i>
      <span>Cargando galería del colegiado desde Drive...</span>
    </div>`;
  }

  document.getElementById('modal-perfil-familia')?.classList.remove('hidden');
  refreshIcons();

  try {
    let fotos = await apiCall('fotosFamilia', id);
    if ((!fotos || fotos.length === 0) && APP.fotosPorFamiliaCache[id]) {
      fotos = APP.fotosPorFamiliaCache[id];
    }
    renderGaleriaPerfil(fotos || []);
  } catch (e) {
    renderGaleriaPerfil(APP.fotosPorFamiliaCache[id] || [], e.message);
  }
}

function renderGaleriaPerfil(fotos, errorMsg = '') {
  GALERIA_ACTUAL = fotos || [];
  const grid = document.getElementById('pf-galeria-grid');
  const btnTodas = document.getElementById('pf-btn-borrar-todas');
  const countEl = document.getElementById('pf-fotos-count');
  if (countEl) countEl.textContent = GALERIA_ACTUAL.length;

  if (btnTodas) {
    if (GALERIA_ACTUAL.length > 0 && tienePermiso(['foto', 'familias_editar'])) btnTodas.classList.remove('hidden');
    else btnTodas.classList.add('hidden');
  }

  if (!grid) return;
  if (GALERIA_ACTUAL.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full py-8 px-4 text-center rounded-2xl border-2 border-dashed border-hielo-200 bg-hielo-50/70">
        <p class="text-xs font-bold text-codegra-800">Este colegiado aún no tiene retratos en su carpeta</p>
        <p class="text-[11px] text-slate-500 mt-1">${errorMsg ? escapeHtml(errorMsg) : 'Cuando pasen por el fotomatón aparecerán aquí automáticamente.'}</p>
      </div>`;
    return;
  }

  grid.innerHTML = GALERIA_ACTUAL.map((ft, idx) => `
    <div class="group relative rounded-2xl overflow-hidden border-2 border-hielo-200 bg-hielo-50 aspect-[3/4] shadow-xs">
      <img src="${ft.dataUrl}" alt="Retrato ${idx + 1}" onclick="abrirZoomIndex(${idx})"
        class="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300" />
      <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2 flex items-center justify-between text-white">
        <span class="text-[11px] font-bold">#${idx + 1} · ${escapeHtml(ft.fecha || '')}</span>
        <div class="flex items-center gap-1">
          <a href="${ft.dataUrl}" download="${escapeHtml(ft.nombre || 'foto_navidad.jpg')}" onclick="event.stopPropagation()"
            class="p-1.5 rounded-lg bg-white/20 hover:bg-white/40 text-white" title="Descargar">
            <i data-lucide="download" class="w-3.5 h-3.5"></i>
          </a>
          <button onclick="event.stopPropagation(); confirmarBorrarFoto('${APP.perfilFamiliaId}', '${escapeHtml(ft.id || '')}')"
            class="p-1.5 rounded-lg bg-navidad-600/85 hover:bg-navidad-600 text-white cursor-pointer" title="Borrar foto">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </div>`).join('');
  refreshIcons();
}

function abrirZoomIndex(idx) {
  if (!GALERIA_ACTUAL.length) return;
  ZOOM_IDX = Math.max(0, Math.min(idx, GALERIA_ACTUAL.length - 1));
  const ft = GALERIA_ACTUAL[ZOOM_IDX];
  const img = document.getElementById('zoom-img-src');
  const dl = document.getElementById('zoom-img-dl');
  const cnt = document.getElementById('zoom-counter');
  if (img) img.src = ft.dataUrl;
  if (dl) { dl.href = ft.dataUrl; dl.download = ft.nombre || 'foto_navidad.jpg'; }
  if (cnt) cnt.textContent = `${ZOOM_IDX + 1} / ${GALERIA_ACTUAL.length}`;
  document.getElementById('zoom-prev')?.classList.toggle('hidden', GALERIA_ACTUAL.length <= 1);
  document.getElementById('zoom-next')?.classList.toggle('hidden', GALERIA_ACTUAL.length <= 1);
  document.getElementById('modal-foto-zoom')?.classList.remove('hidden');
  refreshIcons();
}

function navegarFotoZoom(dir) {
  if (GALERIA_ACTUAL.length <= 1) return;
  ZOOM_IDX = (ZOOM_IDX + dir + GALERIA_ACTUAL.length) % GALERIA_ACTUAL.length;
  abrirZoomIndex(ZOOM_IDX);
}

function ampliarImagenModal(src) {
  if (!src) return;
  GALERIA_ACTUAL = [{ id: '', dataUrl: src, nombre: 'foto_navidad.jpg' }];
  abrirZoomIndex(0);
}

async function confirmarBorrarFoto(famId, fileId) {
  if (!confirm('¿Seguro que quieres borrar esta foto?')) return;
  try {
    const r = await apiCall('borrarFoto', famId, fileId);
    APP.estado.nfotos[famId] = r.n;
    if (APP.fotosPorFamiliaCache[famId]) {
      APP.fotosPorFamiliaCache[famId] = APP.fotosPorFamiliaCache[famId].filter(ft => ft.id !== fileId);
    }
    const nuevas = GALERIA_ACTUAL.filter(ft => ft.id !== fileId);
    cerrarModal('modal-foto-zoom');
    renderGaleriaPerfil(nuevas);
    actualizarKPIs();
    renderTablaFamilias();
    showToast('Foto eliminada correctamente', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function confirmarBorrarFotoActualZoom() {
  const ft = GALERIA_ACTUAL[ZOOM_IDX];
  if (!ft || !APP.perfilFamiliaId) return;
  await confirmarBorrarFoto(APP.perfilFamiliaId, ft.id);
}

async function confirmarBorrarTodasFotos() {
  const famId = APP.perfilFamiliaId;
  if (!famId) return;
  if (!confirm(`¿Seguro que quieres borrar TODAS las fotos (${GALERIA_ACTUAL.length}) de este colegiado?`)) return;
  try {
    await apiCall('borrarTodasFotos', famId);
    APP.estado.nfotos[famId] = 0;
    APP.fotosPorFamiliaCache[famId] = [];
    renderGaleriaPerfil([]);
    actualizarKPIs();
    renderTablaFamilias();
    showToast('Todas las fotos han sido eliminadas', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function irAFotomatonDesdePerfil() {
  const id = APP.perfilFamiliaId;
  cerrarModal('modal-perfil-familia');
  cambiarTab('fotos');
  if (id) await procesarLecturaFoto(id);
}

function abrirModalFamilia(id) {
  const isNew = !id;
  const elNew = document.getElementById('fam-is-new');
  const elTitle = document.getElementById('modal-fam-title');
  if (elNew) elNew.value = isNew ? '1' : '0';
  if (elTitle) elTitle.textContent = isNew ? 'Alta Manual de Colegiado/a' : `Editar Colegiado/a ${id}`;

  if (isNew) {
    let maxM = 0;
    APP.familias.forEach(x => { if (x.id.startsWith('M')) maxM = Math.max(maxM, parseInt(x.id.slice(1), 10) || 0); });
    const elId = document.getElementById('fam-id');
    if (elId) { elId.value = 'M' + String(maxM + 1).padStart(3, '0'); elId.readOnly = false; }
    ['fam-num', 'fam-nombre', 'fam-apellidos', 'fam-email', 'fam-movil', 'fam-menor1', 'fam-menor2', 'fam-menor3', 'fam-menor4', 'fam-obs']
      .forEach(elId2 => { const el = document.getElementById(elId2); if (el) el.value = ''; });
    const ea = document.getElementById('fam-extra-adultos');
    const en = document.getElementById('fam-extra-ninos');
    if (ea) ea.value = '0';
    if (en) en.value = '0';
  } else {
    const f = APP.familias.find(x => x.id === id);
    if (!f) return;
    const setVal = (elId2, v) => { const el = document.getElementById(elId2); if (el) el.value = v; };
    const elId = document.getElementById('fam-id');
    if (elId) { elId.value = f.id; elId.readOnly = true; }
    setVal('fam-num', f.num || '');
    setVal('fam-nombre', f.nombre || '');
    setVal('fam-apellidos', f.apellidos || '');
    setVal('fam-email', f.email || '');
    setVal('fam-movil', f.movil || '');
    const k = f.kids || [];
    setVal('fam-menor1', k[0] || '');
    setVal('fam-menor2', k[1] || '');
    setVal('fam-menor3', k[2] || '');
    setVal('fam-menor4', k[3] || '');
    setVal('fam-extra-adultos', Number(f.extraAdultos || 0));
    setVal('fam-extra-ninos', Number(f.extraNinos || 0));
    setVal('fam-obs', f.obs || '');
  }

  document.getElementById('modal-familia')?.classList.remove('hidden');
  refreshIcons();
}

async function guardarFamiliaForm(e) {
  e.preventDefault();
  const nueva = document.getElementById('fam-is-new')?.value === '1';
  const getVal = elId => (document.getElementById(elId)?.value || '').trim();
  const kids = ['fam-menor1', 'fam-menor2', 'fam-menor3', 'fam-menor4'].map(getVal).filter(Boolean);

  const payload = {
    id: getVal('fam-id').toUpperCase(),
    num: getVal('fam-num').toUpperCase(),
    nombre: getVal('fam-nombre'),
    apellidos: getVal('fam-apellidos'),
    email: getVal('fam-email'),
    movil: getVal('fam-movil'),
    kids,
    extraAdultos: Math.max(0, Number(getVal('fam-extra-adultos') || 0)),
    extraNinos: Math.max(0, Number(getVal('fam-extra-ninos') || 0)),
    obs: getVal('fam-obs')
  };

  try {
    const res = await apiCall('familiaGuardar', payload, nueva);
    cerrarModal('modal-familia');
    await sincronizarTodo(false);
    showToast(`Colegiado/a ${res.id} guardado (${kids.length + payload.extraNinos} niños)`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function eliminarFamilia(id) {
  if (!confirm(`¿Seguro que quieres borrar el registro ${id}?`)) return;
  try {
    await apiCall('familiaBorrar', id);
    await sincronizarTodo(false);
    showToast(`Registro ${id} eliminado`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------- Vaciar Censo Completo (Solo Admin + Contraseña) ---------- */
function abrirModalVaciarCenso() {
  if (!esAdmin()) return showToast('Solo el administrador puede vaciar el censo', 'error');
  const lbl = document.getElementById('vaciar-count-label');
  const pass = document.getElementById('vaciar-censo-pass');
  if (lbl) lbl.textContent = APP.familias.length;
  if (pass) pass.value = '';
  document.getElementById('modal-vaciar-censo')?.classList.remove('hidden');
  refreshIcons();
}

async function ejecutarVaciarCenso(e) {
  e.preventDefault();
  if (!esAdmin()) return;

  const clave = document.getElementById('vaciar-censo-pass')?.value || '';
  if (!clave) return;

  const btn = document.getElementById('btn-confirm-vaciar');
  if (btn) { btn.disabled = true; btn.textContent = 'Vaciando censo...'; }

  try {
    await apiCall('vaciarCenso', clave);
    APP.firmasCache = {};
    APP.fotosPorFamiliaCache = {};
    cerrarModal('modal-vaciar-censo');
    await sincronizarTodo(false);
    showToast('Censo vaciado correctamente (0 colegiados)', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Eliminar Todo (Dejar a 0)'; }
  }
}

/* =====================================================================
 * IMPORTADOR CSV / JSON (1 FILA = 1 COLEGIADO, AGRUPADO POR Nº)
 * ===================================================================== */
const IMPORT_STATE = {
  rawText: '',
  isJson: false,
  headers: [],
  rows: [],
  mapping: [],
  mappedRecords: []
};

const CAMPOS_DESTINO_IMPORT = [
  { value: '', label: '— Ignorar columna —' },
  { value: 'num', label: 'Nº Colegiado/a' },
  { value: 'movil', label: 'Móvil' },
  { value: 'nombre', label: 'Nombre colegiada/o *' },
  { value: 'apellidos', label: 'Apellidos colegiada/o' },
  { value: 'email', label: 'Email colegiada/o' },
  { value: 'menor1', label: 'Nombre menor 1' },
  { value: 'menor2', label: 'Nombre menor 2' },
  { value: 'menor3', label: 'Nombre menor 3' },
  { value: 'menor4', label: 'Nombre menor 4' },
  { value: 'kids', label: 'Otro menor (añadir a lista)' },
  { value: 'obs', label: 'Observaciones' }
];

function abrirModalImportar() {
  IMPORT_STATE.rawText = '';
  IMPORT_STATE.isJson = false;
  IMPORT_STATE.headers = [];
  IMPORT_STATE.rows = [];
  IMPORT_STATE.mapping = [];
  IMPORT_STATE.mappedRecords = [];

  const fi = document.getElementById('import-file-input');
  const jt = document.getElementById('import-json-text');
  if (fi) fi.value = '';
  if (jt) jt.value = '';
  document.getElementById('import-mapper-box')?.classList.add('hidden');
  document.getElementById('import-preview-box')?.classList.add('hidden');
  document.getElementById('modal-importar')?.classList.remove('hidden');
  refreshIcons();
}

function leerArchivoImportacion(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    IMPORT_STATE.rawText = String(ev.target.result || '').replace(/^\uFEFF/, '');
    const jt = document.getElementById('import-json-text');
    if (jt) jt.value = IMPORT_STATE.rawText;
    reprocesarImportacionRaw();
  };
  reader.readAsText(file, 'UTF-8');
}

function onManualTextImportInput() {
  IMPORT_STATE.rawText = document.getElementById('import-json-text')?.value || '';
  reprocesarImportacionRaw();
}

function detectarDelimitadorCSV(texto) {
  const firstLines = texto.split(/\r?\n/).slice(0, 5).join('\n');
  const candidatos = [';', ',', '\t'];
  let mejor = ';', maxCols = 0;
  candidatos.forEach(sep => {
    const cols = parsearCSV(firstLines, sep)[0]?.length || 0;
    if (cols > maxCols) { maxCols = cols; mejor = sep; }
  });
  return mejor;
}

function parsearCSV(texto, sep) {
  const filas = [];
  let fila = [], campo = '', enComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    const sig = texto[i + 1];

    if (enComillas) {
      if (c === '"' && sig === '"') { campo += '"'; i++; }
      else if (c === '"') { enComillas = false; }
      else { campo += c; }
    } else {
      if (c === '"') { enComillas = true; }
      else if (c === sep) { fila.push(campo.trim()); campo = ''; }
      else if (c === '\r' && sig === '\n') { fila.push(campo.trim()); filas.push(fila); fila = []; campo = ''; i++; }
      else if (c === '\n' || c === '\r') { fila.push(campo.trim()); filas.push(fila); fila = []; campo = ''; }
      else { campo += c; }
    }
  }
  if (campo.length > 0 || fila.length > 0) {
    fila.push(campo.trim());
    filas.push(fila);
  }
  return filas.filter(r => r.some(cell => cell !== ''));
}

function adivinarCampoPorCabecera(header) {
  const h = String(header || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!h) return '';
  if (/menor\s*1/.test(h)) return 'menor1';
  if (/menor\s*2/.test(h)) return 'menor2';
  if (/menor\s*3/.test(h)) return 'menor3';
  if (/menor\s*4/.test(h)) return 'menor4';
  if (/(nino|niña|hijo|hija|menor|peque|infantil|kid)/.test(h)) return 'kids';
  if (/^(nº|no|num|numero|colegiado|colegiada)$/.test(h)) return 'num';
  if (/(movil|telefono|tfno|tel)/.test(h)) return 'movil';
  if (/(apellido)/.test(h)) return 'apellidos';
  if (/(email|correo|mail)/.test(h)) return 'email';
  if (/(nombre)/.test(h)) return 'nombre';
  if (/(obs|nota|comentario)/.test(h)) return 'obs';
  return '';
}

function reprocesarImportacionRaw() {
  const raw = (IMPORT_STATE.rawText || '').trim();
  if (!raw) {
    document.getElementById('import-mapper-box')?.classList.add('hidden');
    document.getElementById('import-preview-box')?.classList.add('hidden');
    return;
  }

  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      IMPORT_STATE.isJson = true;
      IMPORT_STATE.mappedRecords = arr;
      document.getElementById('import-mapper-box')?.classList.add('hidden');
      renderPreviewImportacion();
      return;
    } catch (e) {}
  }

  IMPORT_STATE.isJson = false;
  const selSep = document.getElementById('import-delimiter')?.value || 'auto';
  const sep = selSep === 'auto' ? detectarDelimitadorCSV(raw) : (selSep === '\\t' ? '\t' : selSep);
  const hasHeader = document.getElementById('import-has-header')?.checked !== false;

  const matrix = parsearCSV(raw, sep);
  if (matrix.length === 0) return;

  const maxCols = Math.max(...matrix.map(r => r.length));
  if (hasHeader) {
    IMPORT_STATE.headers = Array.from({ length: maxCols }, (_, i) => matrix[0][i] || `Columna ${i + 1}`);
    IMPORT_STATE.rows = matrix.slice(1);
  } else {
    IMPORT_STATE.headers = Array.from({ length: maxCols }, (_, i) => `Columna ${i + 1}`);
    IMPORT_STATE.rows = matrix;
  }

  IMPORT_STATE.mapping = IMPORT_STATE.headers.map(h => adivinarCampoPorCabecera(h));

  renderControlesMapeo();
  construirRegistrosMapeados();
  renderPreviewImportacion();
}

function renderControlesMapeo() {
  const box = document.getElementById('import-mapper-box');
  const grid = document.getElementById('import-mapping-grid');
  const cnt = document.getElementById('import-rows-count');
  if (cnt) cnt.textContent = IMPORT_STATE.rows.length;
  if (!grid || !box) return;

  grid.innerHTML = IMPORT_STATE.headers.map((h, idx) => {
    const sample = IMPORT_STATE.rows[0]?.[idx] || '';
    const currentVal = IMPORT_STATE.mapping[idx] || '';
    const optionsHtml = CAMPOS_DESTINO_IMPORT.map(op =>
      `<option value="${op.value}" ${op.value === currentVal ? 'selected' : ''}>${op.label}</option>`
    ).join('');

    return `
      <div class="p-2.5 rounded-xl bg-white border ${currentVal ? 'border-codegra-400' : 'border-hielo-200'} space-y-1">
        <div class="flex items-center justify-between gap-1">
          <span class="text-[11px] font-extrabold text-codegra-900 truncate" title="${escapeHtml(h)}">${escapeHtml(h)}</span>
          <span class="text-[10px] font-mono text-slate-400">Col ${idx + 1}</span>
        </div>
        <p class="text-[10px] text-slate-500 truncate" title="${escapeHtml(sample)}">Ej: ${sample ? escapeHtml(sample) : '<em>vacío</em>'}</p>
        <select onchange="cambiarMapeoColumna(${idx}, this.value)"
          class="w-full mt-1 px-2 py-1.5 rounded-lg bg-hielo-50 border border-hielo-200 text-xs font-bold text-codegra-800 focus:outline-none focus:border-codegra-700">
          ${optionsHtml}
        </select>
      </div>`;
  }).join('');

  box.classList.remove('hidden');
  refreshIcons();
}

function cambiarMapeoColumna(colIdx, targetField) {
  IMPORT_STATE.mapping[colIdx] = targetField;
  renderControlesMapeo();
  construirRegistrosMapeados();
  renderPreviewImportacion();
}

function construirRegistrosMapeados() {
  const porColegiado = new Map();
  const registros = [];

  IMPORT_STATE.rows.forEach((row, rIdx) => {
    const obj = {
      num: '',
      movil: '',
      nombre: '',
      apellidos: '',
      email: '',
      menor1: '',
      menor2: '',
      menor3: '',
      menor4: '',
      extraKids: [],
      obs: ''
    };

    IMPORT_STATE.mapping.forEach((field, cIdx) => {
      const val = (row[cIdx] || '').trim();
      if (!field || !val) return;
      if (field === 'kids') {
        val.split(/[|;\/]/).map(s => s.trim()).filter(Boolean).forEach(k => obj.extraKids.push(k));
      } else if (field === 'obs') {
        obj.obs = obj.obs ? `${obj.obs} · ${val}` : val;
      } else {
        obj[field] = val;
      }
    });

    const kidsFila = [obj.menor1, obj.menor2, obj.menor3, obj.menor4, ...obj.extraKids]
      .map(s => String(s || '').trim())
      .filter(Boolean);

    const numClean = obj.num.toUpperCase().trim();
    const claveAgrupacion = numClean || `${obj.nombre}_${obj.apellidos}_${rIdx}`.toLowerCase();

    if (numClean && porColegiado.has(claveAgrupacion)) {
      const existente = porColegiado.get(claveAgrupacion);
      kidsFila.forEach(k => {
        if (!existente.kids.some(ex => ex.toLowerCase() === k.toLowerCase())) {
          existente.kids.push(k);
        }
      });
      if (obj.obs && !existente.obs.includes(obj.obs)) {
        existente.obs = existente.obs ? `${existente.obs} · ${obj.obs}` : obj.obs;
      }
      return;
    }

    const registroColegiado = {
      id: 'F' + String(registros.length + 1).padStart(3, '0'),
      num: numClean,
      movil: obj.movil.replace(/\s+/g, ''),
      nombre: obj.nombre || `Colegiado ${registros.length + 1}`,
      apellidos: obj.apellidos,
      email: obj.email,
      kids: kidsFila,
      extraAdultos: 0,
      extraNinos: 0,
      obs: obj.obs
    };

    if (numClean) porColegiado.set(claveAgrupacion, registroColegiado);
    registros.push(registroColegiado);
  });

  IMPORT_STATE.mappedRecords = registros;
  const jt = document.getElementById('import-json-text');
  if (jt) jt.value = JSON.stringify(IMPORT_STATE.mappedRecords, null, 2);
}

function renderPreviewImportacion() {
  const box = document.getElementById('import-preview-box');
  const tbody = document.getElementById('import-preview-body');
  const sample = IMPORT_STATE.mappedRecords.slice(0, 5);
  if (!box || !tbody) return;

  if (sample.length === 0) {
    box.classList.add('hidden');
    return;
  }

  tbody.innerHTML = sample.map(f => `
    <tr>
      <td class="py-2 px-3 font-mono font-bold text-codegra-800">${escapeHtml(f.id)}</td>
      <td class="py-2 px-3 font-mono text-slate-600">${escapeHtml(f.num || '—')}</td>
      <td class="py-2 px-3 font-bold text-codegra-900">${escapeHtml(nombreCompletoFam(f))}</td>
      <td class="py-2 px-3 text-center">
        <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 font-extrabold">${f.kids.length}</span>
      </td>
      <td class="py-2 px-3 text-elfo-700 font-semibold">${f.kids.length ? escapeHtml(f.kids.join(', ')) : '—'}</td>
      <td class="py-2 px-3 text-slate-500">${escapeHtml([f.movil, f.email].filter(Boolean).join(' · ') || '—')}</td>
    </tr>`).join('');

  box.classList.remove('hidden');
}

async function ejecutarImportacion() {
  const registrosNuevos = IMPORT_STATE.mappedRecords;
  if (!Array.isArray(registrosNuevos) || registrosNuevos.length === 0) {
    return showToast('Carga primero un archivo CSV o JSON válido', 'warning');
  }

  const btn = document.getElementById('btn-ejecutar-import');
  if (btn) { btn.disabled = true; btn.textContent = 'Añadiendo nuevos...'; }

  try {
    // 1. Copia intacta de todo lo que ya existe actualmente
    const fusionados = [...APP.familias];

    // 2. Índices de los colegiados existentes (por Nº Colegiado y por Nombre+Apellidos)
    const numsExistentes = new Set(
      fusionados
        .map(f => String(f.num || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const nombresExistentes = new Set(
      fusionados.map(f =>
        `${f.nombre || ''} ${f.apellidos || ''}`.toLowerCase().replace(/\s+/g, ' ').trim()
      )
    );

    // 3. Calcular el siguiente ID disponible (F001, F002...) sin pisar los existentes
    let maxF = 0;
    fusionados.forEach(f => {
      if (String(f.id || '').startsWith('F')) {
        maxF = Math.max(maxF, parseInt(f.id.slice(1), 10) || 0);
      }
    });

    let anadidos = 0;
    let omitidos = 0;

    registrosNuevos.forEach(nuevo => {
      const numClean = String(nuevo.num || '').trim().toUpperCase();
      const nomClean = `${nuevo.nombre || ''} ${nuevo.apellidos || ''}`.toLowerCase().replace(/\s+/g, ' ').trim();

      const yaExistePorNum = numClean && numsExistentes.has(numClean);
      const yaExistePorNombre = !numClean && nomClean && nombresExistentes.has(nomClean);

      if (yaExistePorNum || yaExistePorNombre) {
        omitidos++;
        return; // No se toca ni se sobrescribe el registro existente
      }

      maxF++;
      const registroFinal = {
        ...nuevo,
        id: 'F' + String(maxF).padStart(3, '0'),
        num: numClean,
        extraAdultos: Number(nuevo.extraAdultos || 0),
        extraNinos: Number(nuevo.extraNinos || 0)
      };

      fusionados.push(registroFinal);
      if (numClean) numsExistentes.add(numClean);
      if (nomClean) nombresExistentes.add(nomClean);
      anadidos++;
    });

    if (anadidos === 0) {
      cerrarModal('modal-importar');
      showToast(`Sin cambios: los ${omitidos} registros del archivo ya existían en el censo`, 'info');
      return;
    }

    // 4. Guardar la lista fusionada (todos los anteriores intactos + solo los nuevos)
    await apiCall('guardar', JSON.stringify(fusionados));
    cerrarModal('modal-importar');
    await sincronizarTodo(false);
    showToast(`✓ ${anadidos} nuevos añadidos (${omitidos} ya existentes conservados sin cambios)`, 'success');
  } catch (e) {
    showToast('Error al importar: ' + e.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Importar Colegiados'; }
  }
}

/* ---------- 4. Invitaciones y Correos ---------- */
async function verTarjetaQR(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam) return;
  try {
    const { dataUrl } = await generarTarjetaInvitacionBase64(fam);
    const img = document.getElementById('qr-card-img');
    const dl = document.getElementById('qr-card-download');
    if (img) img.src = dataUrl;
    if (dl) { dl.href = dataUrl; dl.download = `tarjeta_qr_${fam.id}_${fam.num || 'codegra'}.png`; }
    document.getElementById('modal-qr-preview')?.classList.remove('hidden');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function cargarEstadoCorreo() {
  try {
    const c = await apiCall('estadoCorreo');
    APP.correoCfg = c;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('cfg-remitente', c.remitente || '');
    setVal('cfg-nombre', c.nombre || '');
    setVal('cfg-responder', c.responder || '');
    const badge = document.getElementById('correo-cuota-badge');
    if (badge) badge.textContent = `Cuota: ${c.cuota} hoy`;
    if (c.sent) Object.assign(APP.estado.sent, c.sent);
    renderListaCorreos();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function guardarConfigCorreo() {
  try {
    const payload = {
      remitente: (document.getElementById('cfg-remitente')?.value || '').trim(),
      nombre: (document.getElementById('cfg-nombre')?.value || '').trim(),
      responder: (document.getElementById('cfg-responder')?.value || '').trim()
    };
    const c = await apiCall('guardarRemitente', payload);
    APP.correoCfg = c;
    showToast('Remitente @codegra.es guardado', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function renderListaCorreos() {
  const q = (document.getElementById('search-correos')?.value || '').toLowerCase().trim();
  const cont = document.getElementById('lista-correos');
  if (!cont) return;

  const filtradas = APP.familias.filter(f => {
    if (!q) return true;
    return `${f.id} ${f.num} ${nombreCompletoFam(f)} ${f.email || ''} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  cont.innerHTML = filtradas.map(f => {
    const enviado = APP.estado.sent?.[f.id];
    const kids = f.kids || [];
    return `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
            <span class="text-sm font-bold text-codegra-900 truncate">${escapeHtml(nombreCompletoFam(f))}</span>
          </div>
          <p class="text-xs text-slate-600 truncate mt-0.5">
            ${f.email ? escapeHtml(f.email) : '<span class="text-navidad-600 font-semibold">Sin email</span>'}
            ${kids.length ? ` · 🎄 ${escapeHtml(kids.join(', '))}` : ''}
          </p>
          ${enviado ? `<p class="text-[11px] text-elfo-600 font-bold mt-1">✓ Enviado el ${escapeHtml(enviado)}</p>` : ''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="verTarjetaQR('${f.id}')" class="p-2.5 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver Tarjeta QR">
            <i data-lucide="eye" class="w-4 h-4"></i>
          </button>
          <button ${!f.email ? 'disabled' : ''} onclick="enviarInvitacionFamilia('${f.id}')"
            class="px-3.5 py-2.5 rounded-xl ${f.email ? 'bg-navidad-600 hover:bg-navidad-700 text-white cursor-pointer' : 'bg-hielo-100 text-slate-400 cursor-not-allowed'} text-xs font-bold flex items-center gap-1.5 transition-all">
            <i data-lucide="send" class="w-3.5 h-3.5"></i> ${enviado ? 'Reenviar' : 'Enviar'}
          </button>
        </div>
      </div>`;
  }).join('');
  refreshIcons();
}

async function enviarInvitacionFamilia(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam || !fam.email) return;

  showToast(`Generando tarjeta QR y enviando a ${fam.email}...`, 'info');
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(fam);
    const asunto = (document.getElementById('mail-asunto')?.value || '').trim();
    const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
    const r = await apiCall('enviarCodegra', { id: fam.id, to: fam.email, asunto, cuerpo, png: base64, prueba: false });
    APP.estado.sent[fam.id] = r.fecha;
    renderListaCorreos();
    showToast(`Invitación enviada a ${fam.email}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function enviarCorreoPrueba() {
  const destino = prompt('Introduce el email donde quieres recibir la invitación de prueba:');
  if (!destino || !destino.includes('@')) return;
  const famEjemplo = APP.familias[0] || { id: 'F001', num: 'C03577', nombre: 'Maravillas', apellidos: 'García Perez', kids: ['Joel', 'Enzo'] };
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(famEjemplo);
    const asunto = '[PRUEBA] ' + (document.getElementById('mail-asunto')?.value || '').trim();
    const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
    await apiCall('enviarCodegra', { id: famEjemplo.id, to: destino.trim(), asunto, cuerpo, png: base64, prueba: true });
    showToast(`Correo de prueba enviado a ${destino}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

/* ---------- 5. Log y Administración ---------- */
async function cargarLog() {
  try {
    const data = await apiCall('verLog', 200);
    const link = document.getElementById('link-log-sheet');
    if (link && data.url) {
      link.href = data.url;
      link.classList.remove('hidden');
      link.classList.add('inline-flex');
    }

    const banner = document.getElementById('log-filter-banner');
    const lblUser = document.getElementById('log-filter-user');
    if (banner && lblUser) {
      banner.classList.toggle('hidden', !LOG_FILTRO_USUARIO);
      lblUser.textContent = LOG_FILTRO_USUARIO;
    }

    const filas = (data.filas || []).filter(row =>
      !LOG_FILTRO_USUARIO || String(row[1] || '').toLowerCase() === LOG_FILTRO_USUARIO.toLowerCase()
    );

    const tbody = document.getElementById('log-table-body');
    if (!tbody) return;
    tbody.innerHTML = filas.map(row => `
      <tr class="hover:bg-hielo-50">
        <td class="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">${escapeHtml(row[0])}</td>
        <td class="py-2.5 px-3 font-bold text-codegra-800">${escapeHtml(row[1])}</td>
        <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-md bg-hielo-100 text-codegra-800 font-mono text-[11px] font-bold">${escapeHtml(row[2])}</span></td>
        <td class="py-2.5 px-3 text-slate-600">${escapeHtml([row[3], row[5], row[6]].filter(Boolean).join(' · '))}</td>
      </tr>`).join('') || `<tr><td colspan="4" class="py-8 text-center text-slate-400">Sin registros ${LOG_FILTRO_USUARIO ? 'para ' + escapeHtml(LOG_FILTRO_USUARIO) : 'todavía'}</td></tr>`;
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function abrirModalBorrarLog() {
  if (!esAdmin()) return showToast('Solo el administrador puede vaciar el registro', 'error');
  const pass = document.getElementById('borrar-log-pass');
  if (pass) pass.value = '';
  document.getElementById('modal-borrar-log')?.classList.remove('hidden');
  refreshIcons();
}

async function ejecutarBorrarLog(e) {
  e.preventDefault();
  if (!esAdmin()) return;
  const clave = document.getElementById('borrar-log-pass')?.value || '';
  if (!clave) return;

  const btn = document.getElementById('btn-confirm-borrar-log');
  if (btn) { btn.disabled = true; btn.textContent = 'Vaciando...'; }

  try {
    await apiCall('borrarLog', clave);
    cerrarModal('modal-borrar-log');

    const tbody = document.getElementById('log-table-body');
    if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="py-8 text-center text-slate-400">Sin registros todavía</td></tr>';

    await cargarLog();
    showToast('Registro de actividad vaciado correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Vaciar Registro'; }
  }
}

async function cargarUsuariosAdmin() {
  try {
    const lista = await apiCall('usuarios');
    const cont = document.getElementById('lista-usuarios');
    if (!cont) return;
    cont.innerHTML = lista.map(u => `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-bold text-codegra-900">${escapeHtml(u.u)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${u.rol === 'superadmin' ? 'bg-estrella-100 text-amber-900' : (u.rol === 'admin' ? 'bg-navidad-100 text-navidad-700' : 'bg-codegra-100 text-codegra-800')}">${escapeHtml(u.rol)}</span>
            ${u.activo === false ? '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">Inactivo</span>' : ''}
          </div>
          <p class="text-xs text-slate-500 truncate mt-0.5">${escapeHtml(u.nombre)} ${u.perm?.length ? '· ' + escapeHtml(u.perm.join(', ')) : ''}</p>
        </div>
        <div class="flex gap-1 shrink-0">
          <button onclick='abrirModalUsuario(${JSON.stringify(u)})' class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          ${u.u !== APP.user?.u ? `<button onclick="eliminarUsuarioAdmin('${u.u}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
        </div>
      </div>`).join('');
    refreshIcons();
    if (typeof esSuperAdmin === 'function' && esSuperAdmin()) {
      cargarUsuariosActivosSidebar();
    }
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function abrirModalUsuario(u) {
  const isNew = !u;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const elTitle = document.getElementById('modal-usr-title');
  const elU = document.getElementById('usr-u');
  const elClave = document.getElementById('usr-clave');
  const elAct = document.getElementById('usr-activo');

  if (elTitle) elTitle.textContent = isNew ? 'Nuevo Usuario del Equipo' : `Editar ${u.u}`;
  if (elU) { elU.value = isNew ? '' : u.u; elU.readOnly = !isNew; }
  setVal('usr-rol', isNew ? 'user' : u.rol);
  setVal('usr-nombre', isNew ? '' : (u.nombre || ''));
  if (elClave) { elClave.value = ''; elClave.required = isNew; }
  if (elAct) elAct.checked = isNew ? true : u.activo !== false;

  const perms = isNew ? ['entrada'] : (u.perm || []);
  document.querySelectorAll('input[name="usr-perm"]').forEach(cb => cb.checked = perms.includes(cb.value));
  togglePermisosBox();
  document.getElementById('modal-usuario')?.classList.remove('hidden');
}

function togglePermisosBox() {
  const rol = document.getElementById('usr-rol')?.value;
  const esAdm = rol === 'admin' || rol === 'superadmin';
  document.getElementById('usr-permisos-box')?.classList.toggle('opacity-40', esAdm);
}

async function guardarUsuarioForm(e) {
  e.preventDefault();
  const perm = [];
  document.querySelectorAll('input[name="usr-perm"]:checked').forEach(cb => perm.push(cb.value));
  const payload = {
    u: (document.getElementById('usr-u')?.value || '').trim().toLowerCase(),
    rol: document.getElementById('usr-rol')?.value || 'user',
    nombre: (document.getElementById('usr-nombre')?.value || '').trim(),
    clave: document.getElementById('usr-clave')?.value || '',
    perm,
    activo: document.getElementById('usr-activo')?.checked !== false
  };
  try {
    await apiCall('guardarUsuario', payload);
    cerrarModal('modal-usuario');
    cargarUsuariosAdmin();
    showToast('Usuario guardado correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function eliminarUsuarioAdmin(u) {
  if (!confirm(`¿Eliminar definitivamente al usuario ${u}?`)) return;
  try {
    await apiCall('borrarUsuario', u);
    cargarUsuariosAdmin();
    showToast(`Usuario ${u} eliminado`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------- Selector de Marco por Defecto (Admin) ---------- */
const NOMBRES_MARCOS = {
  belen: 'Belén',
  bastones: 'Bastones',
  acebo: 'Acebo',
  postal: 'Postal',
  ninguno: 'Sin marco'
};

const RUTAS_MARCOS = {
     belen: './assets/photoframes/belen.png',
     bastones: './assets/photoframes/bastones y bolardos.png',
     acebo: './assets/photoframes/acebo y bolas.png',
     postal: './assets/photoframes/postal y recuerdo.png'
   };

if (marco === 'ninguno' || !RUTAS_MARCOS[marco]) {
     img.classList.add('hidden');
     empty.classList.remove('hidden');
   } else {
     img.src = encodeURI(RUTAS_MARCOS[marco]);
     img.classList.remove('hidden');
     empty.classList.add('hidden');
   }

function actualizarPrevisualizacionMarcoAdmin(marco = obtenerMarcoDefecto()) {
  const badge = document.getElementById('admin-marco-badge');
  if (badge) badge.textContent = NOMBRES_MARCOS[marco] || marco;

  ['belen', 'bastones', 'acebo', 'postal', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`admin-marco-btn-${m}`);
    if (!btn) return;
    btn.className = (m === 'ninguno' ? 'col-span-2 ' : '') + (m === marco
      ? 'p-2.5 rounded-2xl border-2 border-navidad-600 bg-navidad-50 text-xs font-bold text-codegra-900 cursor-pointer transition-all shadow-xs'
      : 'p-2.5 rounded-2xl border-2 border-hielo-200 bg-white hover:bg-hielo-50 text-xs font-bold text-codegra-900 cursor-pointer transition-all');
  });

  const img = document.getElementById('admin-marco-preview-img');
  const empty = document.getElementById('admin-marco-preview-empty');
  if (!img || !empty) return;

  if (marco === 'ninguno' || !RUTAS_MARCOS[marco]) {
    img.classList.add('hidden');
    empty.classList.remove('hidden');
  } else {
    img.src = encodeURI(RUTAS_MARCOS[marco]);
    img.classList.remove('hidden');
    empty.classList.add('hidden');
  }
}

function obtenerMarcoDefecto() {
  return localStorage.getItem('navidad_marco_defecto') || 'belen';
}

function seleccionarMarcoPorDefectoAdmin(marco) {
  if (!esAdmin()) return showToast('Solo el administrador puede cambiar el marco por defecto', 'error');
  localStorage.setItem('navidad_marco_defecto', marco);
  seleccionarMarcoFoto(marco);
  actualizarPrevisualizacionMarcoAdmin(marco);
  showToast(`Marco por defecto fijado en: ${NOMBRES_MARCOS[marco] || marco}`, 'success');
}

function actualizarPrevisualizacionMarcoAdmin(marco = obtenerMarcoDefecto()) {
  const badge = document.getElementById('admin-marco-badge');
  if (badge) badge.textContent = NOMBRES_MARCOS[marco] || marco;

  ['belen', 'bastones', 'acebo', 'postal', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`admin-marco-btn-${m}`);
    if (!btn) return;
    btn.className = (m === 'ninguno' ? 'col-span-2 ' : '') + (m === marco
      ? 'p-2.5 rounded-2xl border-2 border-navidad-600 bg-navidad-50 text-xs font-bold text-codegra-900 cursor-pointer transition-all shadow-xs'
      : 'p-2.5 rounded-2xl border-2 border-hielo-200 bg-white hover:bg-hielo-50 text-xs font-bold text-codegra-900 cursor-pointer transition-all');
  });

  const img = document.getElementById('admin-marco-preview-img');
  const empty = document.getElementById('admin-marco-preview-empty');
  if (!img || !empty) return;

  if (marco === 'ninguno') {
    img.classList.add('hidden');
    empty.classList.remove('hidden');
  } else {
    img.src = `./assets/marco-${marco}.png`;
    img.classList.remove('hidden');
    empty.classList.add('hidden');
  }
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

/* ---------- Arranque Inicial (espera a que carguen los parciales /views) ---------- */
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
