/* =====================================================================
 * LÓGICA DE INTERFAZ: LOGIN, NAVEGACIÓN, PUERTA, FOTOMATÓN, CENSO Y ADMIN
 * ===================================================================== */

/* ---------- Control de Entorno (Admin) ---------- */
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
  document.getElementById('fotomaton-activo').classList.add('hidden');
  document.getElementById('fotomaton-empty').classList.remove('hidden');
  sincronizarTodo(false);
  showToast('Datos de simulacro reiniciados al estado inicial', 'success');
}

function restaurarApiUrlDefecto() {
  if (!esAdmin()) return;
  localStorage.removeItem(STORAGE_KEYS.API_URL_OVERRIDE);
  APP.apiUrl = DEFAULT_API_URL;
  document.getElementById('admin-api-url').value = DEFAULT_API_URL;
  document.getElementById('admin-api-ping-status').textContent = 'Restaurada URL por defecto';
  showToast('URL del servidor restaurada al valor por defecto', 'info');
}

async function probarYGuardarApiAdmin() {
  if (!esAdmin()) return;
  const input = document.getElementById('admin-api-url');
  const statusEl = document.getElementById('admin-api-ping-status');
  const url = input.value.trim();

  if (!url || !url.startsWith('https://')) {
    return showToast('Introduce una URL HTTPS válida terminada en /exec', 'error');
  }

  statusEl.textContent = 'Probando conexión...';
  try {
    const res = await fetch(url);
    const text = await res.text();
    if (text.includes('API Navidad 2026')) {
      APP.apiUrl = url;
      if (url === DEFAULT_API_URL) localStorage.removeItem(STORAGE_KEYS.API_URL_OVERRIDE);
      else localStorage.setItem(STORAGE_KEYS.API_URL_OVERRIDE, url);
      statusEl.textContent = '✅ Conectado: API Navidad 2026';
      showToast('Servidor verificado y guardado correctamente', 'success');
    } else {
      statusEl.textContent = '⚠️ Respuesta inesperada (revisa permisos de despliegue)';
      showToast('El servidor respondió pero no devolvió la cabecera esperada', 'warning');
    }
  } catch (e) {
    statusEl.textContent = '❌ Error de red o CORS';
    showToast('No se pudo contactar con esa URL', 'error');
  }
}

/* ---------- Autenticación ---------- */
function togglePassVisibility() {
  const inp = document.getElementById('login-pass');
  const icon = document.getElementById('pass-eye-icon');
  const isPass = inp.type === 'password';
  inp.type = isPass ? 'text' : 'password';
  icon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
  refreshIcons();
}

function mostrarErrorLogin(msg) {
  const box = document.getElementById('login-error-box');
  const txt = document.getElementById('login-error-text');
  if (!msg) return box.classList.add('hidden');
  txt.textContent = msg;
  box.classList.remove('hidden');
  refreshIcons();
}

async function manejarLogin(e) {
  e.preventDefault();
  mostrarErrorLogin('');

  const u = document.getElementById('login-user').value.trim();
  const clave = document.getElementById('login-pass').value;
  if (!u || !clave) return mostrarErrorLogin('Introduce tu usuario y contraseña.');

  const btn = document.getElementById('btn-login-submit');
  btn.disabled = true;
  btn.innerHTML = `<i data-lucide="loader-2" class="w-5 h-5 animate-spin"></i><span>Verificando acceso...</span>`;
  refreshIcons();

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
    btn.disabled = false;
    btn.innerHTML = `<span>Entrar al Evento</span><i data-lucide="sparkles" class="w-5 h-5"></i>`;
    refreshIcons();
  }
}

function entrarModoDemo() {
  if (!APP.demoEnabled) return showToast('El modo demo ha sido desactivado por el administrador.', 'error');
  APP.demoMode = true;
  localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, 'true');
  APP.token = 'demo-token';
  APP.user = { u: 'fjcastilla.admin', nombre: 'Administrador (Demo)', rol: 'admin', perm: [], activo: true };
  iniciarApp();
  showToast('Modo Demo activado · Puedes desactivarlo en Actividad y Admin', 'warning');
}

function cerrarSesion() {
  detenerCamaras();
  APP.token = '';
  APP.user = null;
  APP.demoMode = false;
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER);
  localStorage.setItem(STORAGE_KEYS.DEMO_ACTIVE, 'false');
  document.getElementById('view-app').classList.add('hidden');
  document.getElementById('view-login').classList.remove('hidden');
  actualizarUIEntorno();
}

function iniciarApp() {
  document.getElementById('view-login').classList.add('hidden');
  document.getElementById('view-app').classList.remove('hidden');

  const inicial = (APP.user.nombre || APP.user.u || 'U').charAt(0).toUpperCase();
  ['desk-user-avatar', 'mob-user-avatar', 'sheet-user-avatar'].forEach(id => document.getElementById(id).textContent = inicial);
  ['desk-user-name', 'sheet-user-name'].forEach(id => document.getElementById(id).textContent = APP.user.nombre || APP.user.u);

  const rolText = APP.user.rol === 'admin' ? 'Administrador Total' : `Operador (${(APP.user.perm || []).join(', ') || 'Consulta'})`;
  ['desk-user-role', 'sheet-user-role'].forEach(id => document.getElementById(id).textContent = rolText);

  actualizarUIEntorno();
  construirNavegacion();
  sincronizarTodo(false);
}

/* ---------- Navegación ---------- */
function construirNavegacion() {
  const items = [
    { id: 'puerta', label: 'Puerta', fullLabel: 'Control de Puerta', icon: 'scan-line', show: tienePermiso('entrada') },
    { id: 'fotos', label: 'Fotomatón', fullLabel: 'Fotomatón Papá Noel', icon: 'camera', show: tienePermiso('foto') },
    { id: 'familias', label: 'Familias', fullLabel: 'Censo de Familias', icon: 'users', show: true },
    { id: 'correos', label: 'Invitaciones', fullLabel: 'Invitaciones y QR', icon: 'mail', show: tienePermiso('correos') },
    { id: 'admin', label: 'Admin', fullLabel: 'Actividad y Admin', icon: 'shield-check', show: tienePermiso(['log', 'admin']) }
  ].filter(x => x.show);

  const deskNav = document.getElementById('desktop-nav');
  const mobNav = document.getElementById('mobile-tabbar');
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
    document.getElementById('btn-importar-csv').classList.remove('hidden');
    document.getElementById('btn-nueva-familia').classList.remove('hidden');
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
  const panel = document.getElementById(`tab-${id}`);
  if (panel) panel.classList.remove('hidden');

  const titulos = {
    puerta: ['Control de Puerta', 'Acreditación rápida con QR o listado'],
    fotos: ['Fotomatón Papá Noel', 'Marcos navideños con logos oficiales y Drive'],
    familias: ['Censo de Familias', 'Listado de colegiados, niños y galería de fotos'],
    correos: ['Invitaciones y QR', 'Envío oficial desde @codegra.es'],
    admin: ['Actividad y Admin', 'Configuración del sistema, auditoría y usuarios']
  };
  if (titulos[id]) {
    document.getElementById('header-title').textContent = titulos[id][0];
    document.getElementById('header-subtitle').textContent = titulos[id][1];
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

  if (id === 'correos') cargarEstadoCorreo();
  if (id === 'admin') {
    actualizarUIEntorno();
    if (tienePermiso('log')) cargarLog();
    if (esAdmin()) {
      document.getElementById('panel-usuarios-admin').classList.remove('hidden');
      cargarUsuariosAdmin();
    }
  }
  refreshIcons();
}

/* ---------- Sincronización y KPIs ---------- */
async function sincronizarTodo(notificar = false) {
  const icon = document.getElementById('sync-icon');
  if (icon) icon.classList.add('animate-spin');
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
    if (icon) icon.classList.remove('animate-spin');
  }
}

function actualizarKPIs() {
  const total = APP.familias.length;
  const dentroIds = Object.keys(APP.estado.entradas || {});
  const dentro = dentroIds.length;
  let ninosDentro = 0;
  dentroIds.forEach(id => {
    const f = APP.familias.find(x => x.id === id);
    if (f && Array.isArray(f.kids)) ninosDentro += f.kids.length;
  });
  const totalFotos = Object.values(APP.estado.nfotos || {}).reduce((acc, n) => acc + Number(n || 0), 0);

  ['kpi-dentro', 'mob-kpi-dentro'].forEach(i => document.getElementById(i).textContent = dentro);
  ['kpi-total', 'mob-kpi-total'].forEach(i => document.getElementById(i).textContent = total);
  ['kpi-ninos', 'mob-kpi-ninos'].forEach(i => document.getElementById(i).textContent = ninosDentro);
  ['kpi-fotos', 'mob-kpi-fotos'].forEach(i => document.getElementById(i).textContent = totalFotos);
}

/* ---------- 1. Control de Puerta ---------- */
function validarManualPuerta(e) {
  e.preventDefault();
  const val = document.getElementById('input-qr-puerta').value.trim();
  if (!val) return;
  document.getElementById('input-qr-puerta').value = '';
  procesarLecturaPuerta(val);
}

async function procesarLecturaPuerta(raw) {
  const { id, firma } = parsearCodigoQR(raw);
  const resBox = document.getElementById('res-puerta');
  const fam = APP.familias.find(f => f.id === id);

  try {
    const r = await apiCall('pasar', id, horaActual(), firma);
    resBox.classList.remove('hidden');

    if (r.ok) {
      APP.estado.entradas[id] = r.when;
      actualizarKPIs();
      renderListaPuerta();
      renderTablaFamilias();
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-elfo-50 border-elfo-600/30 text-elfo-700';
      resBox.innerHTML = `
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-elfo-600 text-white flex items-center justify-center shrink-0">
            <i data-lucide="check" class="w-6 h-6"></i>
          </div>
          <div>
            <p class="font-festive text-sm font-bold">¡ACCESO AUTORIZADO! (${escapeHtml(r.when)})</p>
            <p class="text-sm font-bold text-codegra-800 mt-0.5">${escapeHtml(fam ? fam.nombre : id)}</p>
            <p class="text-xs text-slate-600 mt-1">
              ${fam && fam.kids?.length ? `Niños: <strong>${escapeHtml(fam.kids.join(', '))}</strong>` : 'Sin niños detallados'} · Pases: ${fam?.n || 1}
            </p>
          </div>
        </div>`;
      showToast(`Entrada registrada: ${fam ? fam.nombre : id}`, 'success');
    } else if (r.motivo === 'qr_invalido') {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-navidad-50 border-navidad-200 text-navidad-700';
      resBox.innerHTML = `<p class="font-bold text-sm">⛔ QR NO VÁLIDO O MANIPULADO</p><p class="text-xs mt-1">La firma criptográfica no coincide con el código ${escapeHtml(id)}.</p>`;
      showToast('QR inválido detectado', 'error');
    } else {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-estrella-100/70 border-estrella-400 text-amber-900';
      resBox.innerHTML = `
        <p class="font-festive text-sm font-bold">⚠️ ESTA FAMILIA YA ENTRÓ (${escapeHtml(r.when)})</p>
        <p class="text-xs font-semibold mt-0.5">${escapeHtml(fam ? fam.nombre : id)}</p>`;
      showToast(`Ya había entrado a las ${r.when}`, 'warning');
    }
    refreshIcons();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function setFiltroPuerta(f) {
  APP.filtroPuerta = f;
  ['todos', 'pendientes', 'dentro'].forEach(k => {
    const btn = document.getElementById(`fp-${k}`);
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
    return `${f.id} ${f.num} ${f.nombre} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  if (filtradas.length === 0) {
    cont.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">No hay familias que coincidan con el filtro actual.</div>`;
    return;
  }

  cont.innerHTML = filtradas.map(f => {
    const hora = APP.estado.entradas[f.id];
    const dentro = !!hora;
    return `
      <div class="p-3.5 rounded-2xl border ${dentro ? 'bg-elfo-50/70 border-elfo-200' : 'bg-white border-hielo-200'} flex items-center justify-between gap-3 transition-all">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            ${f.num ? `<span class="text-[11px] font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
            ${dentro ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">✓ Entró ${escapeHtml(hora)}</span>` : ''}
          </div>
          <p class="text-sm font-bold text-codegra-900 truncate mt-1">${escapeHtml(f.nombre)}</p>
          <p class="text-xs text-slate-500 truncate">
            ${f.kids?.length ? `🎄 ${escapeHtml(f.kids.join(', '))}` : 'Sin niños'} · ${f.n || 1} adultos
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
  ['bastones', 'navidad', 'polaroid', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`marco-btn-${m}`);
    if (!btn) return;
    btn.className = m === marco
      ? 'p-2.5 rounded-2xl border-2 border-navidad-600 bg-navidad-50 text-left transition-all cursor-pointer shadow-xs'
      : 'p-2.5 rounded-2xl border-2 border-hielo-200 bg-white hover:bg-hielo-50 text-left transition-all cursor-pointer';
  });
}

function validarManualFoto(e) {
  e.preventDefault();
  const val = document.getElementById('input-qr-fotos').value.trim();
  if (!val) return;
  document.getElementById('input-qr-fotos').value = '';
  procesarLecturaFoto(val);
}

async function procesarLecturaFoto(raw) {
  const { id, firma } = parsearCodigoQR(raw);
  const resBox = document.getElementById('res-foto-turno');
  const fam = APP.familias.find(f => f.id === id);

  try {
    const r = await apiCall('pasarFoto', id, horaActual(), firma);
    resBox.classList.remove('hidden');

    if (r.ok) {
      APP.estado.fotos[id] = r.when;
      APP.estado.nfotos[id] = r.n || 0;
      APP.familiaFotoActiva = fam || { id, nombre: id, num: '', kids: [] };

      resBox.className = 'rounded-2xl p-3.5 border bg-elfo-50 border-elfo-200 text-elfo-700 text-xs font-bold';
      resBox.textContent = r.reanuda
        ? `✓ Sesión reanudada para ${APP.familiaFotoActiva.nombre} (${r.n} fotos previas)`
        : `✓ Turno de fotos activado para ${APP.familiaFotoActiva.nombre}`;

      activarPanelDisparoFoto();
      showToast('Familia lista en el set de fotos', 'success');
    } else {
      resBox.className = 'rounded-2xl p-3.5 border bg-navidad-50 border-navidad-200 text-navidad-700 text-xs';
      if (r.motivo === 'sin_entrada') resBox.innerHTML = `<strong>⛔ No ha pasado por puerta:</strong> Esta familia aún no ha registrado su entrada.`;
      else if (r.motivo === 'ya_foto') resBox.innerHTML = `<strong>⚠️ Turno ocupado:</strong> Sesión iniciada por <strong>${escapeHtml(r.por)}</strong> a las ${escapeHtml(r.when)}.`;
      else resBox.innerHTML = `<strong>⛔ QR no válido.</strong>`;
      showToast('No se pudo activar el turno de fotos', 'error');
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function activarPanelDisparoFoto() {
  const f = APP.familiaFotoActiva;
  if (!f) return;
  document.getElementById('fotomaton-empty').classList.add('hidden');
  document.getElementById('fotomaton-activo').classList.remove('hidden');
  document.getElementById('fm-fam-id').textContent = f.id;
  document.getElementById('fm-fam-num').textContent = f.num ? `Col. ${f.num}` : 'Sin nº colegiado';
  document.getElementById('fm-fam-nombre').textContent = f.nombre;
  document.getElementById('fm-fam-kids').textContent = f.kids?.length ? `Niños: ${f.kids.join(', ')}` : '';

  const n = APP.estado.nfotos[f.id] || 0;
  const badge = document.getElementById('badge-fotos-subidas');
  badge.classList.remove('hidden');
  badge.textContent = `${n} ${n === 1 ? 'foto subida' : 'fotos subidas'}`;
}

function cerrarTurnoFoto() {
  APP.familiaFotoActiva = null;
  document.getElementById('fotomaton-activo').classList.add('hidden');
  document.getElementById('fotomaton-empty').classList.remove('hidden');
  document.getElementById('badge-fotos-subidas').classList.add('hidden');
  document.getElementById('fm-upload-status').classList.add('hidden');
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

  statusBox.classList.remove('hidden');
  dlLink.classList.add('hidden');
  statusTitle.textContent = 'Aplicando plantilla navideña y logos...';
  statusSub.textContent = 'Preparando envío seguro a Google Drive';

  try {
    const f = APP.familiaFotoActiva;
    const { dataUrl, base64 } = await componerFotoConPlantilla(file, APP.marcoSeleccionado, f);
    previewImg.src = dataUrl;
    dlLink.href = dataUrl;
    dlLink.download = `navidad2026_${f.id}_${Date.now()}.jpg`;
    dlLink.classList.remove('hidden');

    statusTitle.textContent = 'Subiendo retrato a carpeta del colegiado...';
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

    statusTitle.textContent = `✅ Guardada en Drive y en Perfil Familiar (Foto #${r.n})`;
    statusSub.textContent = `Carpeta: ${f.num || f.id} - ${f.nombre}`;
    showToast(`Foto #${r.n} enmarcada y subida correctamente`, 'success');
  } catch (err) {
    statusTitle.textContent = '❌ Error al procesar o subir la foto';
    statusSub.textContent = err.message;
    showToast(err.message, 'error');
  }
  refreshIcons();
}

/* ---------- 3. Censo y Galería de Familias ---------- */
function renderTablaFamilias() {
  const q = (document.getElementById('search-familias')?.value || '').toLowerCase().trim();
  const canEdit = tienePermiso('familias_editar');
  const lista = APP.familias.filter(f => {
    if (!q) return true;
    return `${f.id} ${f.num} ${f.nombre} ${f.email || ''} ${f.movil || ''} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  const tbody = document.getElementById('familias-table-body');
  const mobCards = document.getElementById('familias-cards-mobile');
  if (!tbody || !mobCards) return;

  tbody.innerHTML = lista.map(f => {
    const entro = APP.estado.entradas[f.id];
    const nf = APP.estado.nfotos[f.id] || 0;
    return `
      <tr onclick="abrirPerfilFamilia('${f.id}')" class="hover:bg-hielo-100/70 transition-colors cursor-pointer">
        <td class="py-3.5 px-4">
          <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
          <div class="text-xs text-slate-500 font-semibold mt-0.5">${f.num ? 'Col. ' + escapeHtml(f.num) : '—'}</div>
        </td>
        <td class="py-3.5 px-4">
          <p class="font-bold text-codegra-900 hover:text-navidad-600 transition-colors">${escapeHtml(f.nombre)}</p>
          ${f.obs ? `<p class="text-[11px] text-estrella-600 font-semibold mt-0.5">📝 ${escapeHtml(f.obs)}</p>` : ''}
        </td>
        <td class="py-3.5 px-4">
          <span class="text-xs font-semibold text-slate-700">${f.kids?.length ? escapeHtml(f.kids.join(', ')) : '—'}</span>
          <div class="text-[11px] text-slate-400">${f.n || 1} adultos</div>
        </td>
        <td class="py-3.5 px-4 text-xs text-slate-600">
          ${f.email ? `<div>${escapeHtml(f.email)}</div>` : '<span class="text-slate-300">Oculto</span>'}
          ${f.movil ? `<div class="text-slate-400">${escapeHtml(f.movil)}</div>` : ''}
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
          <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver QR">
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
    return `
      <div onclick="abrirPerfilFamilia('${f.id}')" class="p-4 rounded-2xl border border-hielo-200 bg-white space-y-2.5 cursor-pointer active:scale-[0.99] transition-all">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
              ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
              ${entro ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">✓ ${escapeHtml(entro)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-full ${nf > 0 ? 'bg-navidad-100 text-navidad-700 font-bold' : 'bg-slate-100 text-slate-400'} text-[11px]">📸 ${nf}</span>
            </div>
            <p class="font-bold text-codegra-900 mt-1">${escapeHtml(f.nombre)}</p>
          </div>
          <div class="flex gap-1" onclick="event.stopPropagation()">
            <button onclick="abrirPerfilFamilia('${f.id}')" class="p-2 rounded-xl bg-navidad-50 text-navidad-600"><i data-lucide="images" class="w-4 h-4"></i></button>
            <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="qr-code" class="w-4 h-4"></i></button>
            ${canEdit ? `<button onclick="abrirModalFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
          </div>
        </div>
        <p class="text-xs text-slate-600">${f.kids?.length ? `🎄 ${escapeHtml(f.kids.join(', '))}` : 'Sin niños'} · ${f.n || 1} adultos</p>
      </div>`;
  }).join('');

  refreshIcons();
}

async function abrirPerfilFamilia(id) {
  const f = APP.familias.find(x => x.id === id);
  if (!f) return;
  APP.perfilFamiliaId = id;

  document.getElementById('pf-id').textContent = f.id;
  document.getElementById('pf-nombre').textContent = f.nombre;
  document.getElementById('pf-sub').textContent = `${f.num ? 'Colegiado Nº ' + f.num : 'Sin nº colegiado'} · ${f.n || 1} adultos`;
  document.getElementById('pf-kids').textContent = f.kids?.length ? f.kids.join(', ') : 'Sin niños detallados';

  const horaEnt = APP.estado.entradas[f.id];
  const entEl = document.getElementById('pf-entrada');
  if (horaEnt) {
    entEl.textContent = `✓ Dentro desde las ${horaEnt}`;
    entEl.className = 'text-xs font-bold text-elfo-700 mt-1';
  } else {
    entEl.textContent = 'Aún no ha entrado';
    entEl.className = 'text-xs font-semibold text-slate-400 mt-1';
  }

  document.getElementById('pf-contacto').textContent = [f.email, f.movil].filter(Boolean).join(' · ') || 'No visible';

  const btnFoto = document.getElementById('pf-btn-ir-fotomaton');
  if (tienePermiso('foto') && horaEnt) btnFoto.classList.remove('hidden');
  else btnFoto.classList.add('hidden');

  const grid = document.getElementById('pf-galeria-grid');
  const countEl = document.getElementById('pf-fotos-count');
  countEl.textContent = APP.estado.nfotos[f.id] || 0;

  grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
    <i data-lucide="loader-2" class="w-5 h-5 animate-spin text-codegra-700"></i>
    <span>Cargando galería del colegiado desde Drive...</span>
  </div>`;

  document.getElementById('modal-perfil-familia').classList.remove('hidden');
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
  const grid = document.getElementById('pf-galeria-grid');
  document.getElementById('pf-fotos-count').textContent = fotos.length;

  if (fotos.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full py-8 px-4 text-center rounded-2xl border-2 border-dashed border-hielo-200 bg-hielo-50/70">
        <p class="text-xs font-bold text-codegra-800">Esta familia aún no tiene retratos en su carpeta</p>
        <p class="text-[11px] text-slate-500 mt-1">${errorMsg ? escapeHtml(errorMsg) : 'Cuando pasen por el fotomatón aparecerán aquí automáticamente.'}</p>
      </div>`;
    return;
  }

  grid.innerHTML = fotos.map((ft, idx) => `
    <div class="group relative rounded-2xl overflow-hidden border-2 border-hielo-200 bg-hielo-50 aspect-[3/4] shadow-xs">
      <img src="${ft.dataUrl}" alt="Retrato ${idx + 1}" onclick="ampliarImagenModal('${ft.dataUrl}')"
        class="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300" />
      <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2.5 flex items-center justify-between text-white">
        <span class="text-[11px] font-bold">#${idx + 1} · ${escapeHtml(ft.fecha || '')}</span>
        <a href="${ft.dataUrl}" download="${escapeHtml(ft.nombre || 'foto_navidad.jpg')}" onclick="event.stopPropagation()"
          class="p-1.5 rounded-lg bg-white/20 hover:bg-white/40 text-white" title="Descargar">
          <i data-lucide="download" class="w-3.5 h-3.5"></i>
        </a>
      </div>
    </div>`).join('');
  refreshIcons();
}

function ampliarImagenModal(src) {
  if (!src) return;
  document.getElementById('zoom-img-src').src = src;
  document.getElementById('zoom-img-dl').href = src;
  document.getElementById('modal-foto-zoom').classList.remove('hidden');
  refreshIcons();
}

async function irAFotomatonDesdePerfil() {
  const id = APP.perfilFamiliaId;
  cerrarModal('modal-perfil-familia');
  cambiarTab('fotos');
  if (id) await procesarLecturaFoto(id);
}

function abrirModalFamilia(id) {
  const isNew = !id;
  document.getElementById('fam-is-new').value = isNew ? '1' : '0';
  document.getElementById('modal-fam-title').textContent = isNew ? 'Alta Manual de Familia' : `Editar Familia ${id}`;

  if (isNew) {
    let maxM = 0;
    APP.familias.forEach(x => { if (x.id.startsWith('M')) maxM = Math.max(maxM, parseInt(x.id.slice(1), 10) || 0); });
    document.getElementById('fam-id').value = 'M' + String(maxM + 1).padStart(3, '0');
    document.getElementById('fam-id').readOnly = false;
    document.getElementById('fam-num').value = '';
    document.getElementById('fam-nombre').value = '';
    document.getElementById('fam-email').value = '';
    document.getElementById('fam-movil').value = '';
    document.getElementById('fam-kids').value = '';
    document.getElementById('fam-n').value = 2;
    document.getElementById('fam-verified').checked = true;
    document.getElementById('fam-obs').value = '';
  } else {
    const f = APP.familias.find(x => x.id === id);
    if (!f) return;
    document.getElementById('fam-id').value = f.id;
    document.getElementById('fam-id').readOnly = true;
    document.getElementById('fam-num').value = f.num || '';
    document.getElementById('fam-nombre').value = f.nombre || '';
    document.getElementById('fam-email').value = f.email || '';
    document.getElementById('fam-movil').value = f.movil || '';
    document.getElementById('fam-kids').value = (f.kids || []).join(', ');
    document.getElementById('fam-n').value = f.n || 1;
    document.getElementById('fam-verified').checked = !!f.verified;
    document.getElementById('fam-obs').value = f.obs || '';
  }

  document.getElementById('modal-familia').classList.remove('hidden');
  refreshIcons();
}

async function guardarFamiliaForm(e) {
  e.preventDefault();
  const nueva = document.getElementById('fam-is-new').value === '1';
  const kidsRaw = document.getElementById('fam-kids').value;
  const payload = {
    id: document.getElementById('fam-id').value.trim().toUpperCase(),
    num: document.getElementById('fam-num').value.trim(),
    nombre: document.getElementById('fam-nombre').value.trim(),
    email: document.getElementById('fam-email').value.trim(),
    movil: document.getElementById('fam-movil').value.trim(),
    kids: kidsRaw ? kidsRaw.split(',').map(s => s.trim()).filter(Boolean) : [],
    n: Number(document.getElementById('fam-n').value) || 1,
    verified: document.getElementById('fam-verified').checked,
    obs: document.getElementById('fam-obs').value.trim()
  };

  try {
    const res = await apiCall('familiaGuardar', payload, nueva);
    cerrarModal('modal-familia');
    await sincronizarTodo(false);
    showToast(`Familia ${res.id} guardada correctamente`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function eliminarFamilia(id) {
  if (!confirm(`¿Seguro que quieres borrar la familia ${id}?`)) return;
  try {
    await apiCall('familiaBorrar', id);
    await sincronizarTodo(false);
    showToast(`Familia ${id} eliminada`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function abrirModalImportar() {
  document.getElementById('import-json-text').value = '';
  document.getElementById('modal-importar').classList.remove('hidden');
}

function leerArchivoImportacion(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const txt = ev.target.result;
    if (file.name.endsWith('.json')) {
      document.getElementById('import-json-text').value = txt;
    } else {
      const lines = txt.split(/\r?\n/).filter(Boolean);
      const arr = lines.slice(1).map((line, i) => {
        const cols = line.split(/[;,]/).map(c => c.trim().replace(/^"|"$/g, ''));
        return {
          id: cols[0] || 'F' + String(i + 1).padStart(3, '0'),
          num: cols[1] || '',
          nombre: cols[2] || 'Sin nombre',
          email: cols[3] || '',
          movil: cols[4] || '',
          kids: cols[5] ? cols[5].split('|').map(s => s.trim()) : [],
          n: Number(cols[6]) || 2,
          verified: true,
          obs: cols[7] || ''
        };
      });
      document.getElementById('import-json-text').value = JSON.stringify(arr, null, 2);
    }
  };
  reader.readAsText(file);
}

async function ejecutarImportacion() {
  const raw = document.getElementById('import-json-text').value.trim();
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('Debe ser un array JSON');
    await apiCall('guardar', JSON.stringify(parsed));
    cerrarModal('modal-importar');
    await sincronizarTodo(false);
    showToast(`${parsed.length} familias importadas con éxito`, 'success');
  } catch (e) {
    showToast('Error al importar: ' + e.message, 'error');
  }
}

/* ---------- 4. Invitaciones y Correos ---------- */
async function verTarjetaQR(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam) return;
  try {
    const { dataUrl } = await generarTarjetaInvitacionBase64(fam);
    document.getElementById('qr-card-img').src = dataUrl;
    const dl = document.getElementById('qr-card-download');
    dl.href = dataUrl;
    dl.download = `invitacion_${fam.id}_${fam.num || 'codegra'}.png`;
    document.getElementById('modal-qr-preview').classList.remove('hidden');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function cargarEstadoCorreo() {
  try {
    const c = await apiCall('estadoCorreo');
    APP.correoCfg = c;
    document.getElementById('cfg-remitente').value = c.remitente || '';
    document.getElementById('cfg-nombre').value = c.nombre || '';
    document.getElementById('cfg-responder').value = c.responder || '';
    document.getElementById('correo-cuota-badge').textContent = `Cuota: ${c.cuota} hoy`;
    if (c.sent) Object.assign(APP.estado.sent, c.sent);
    renderListaCorreos();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function guardarConfigCorreo() {
  try {
    const payload = {
      remitente: document.getElementById('cfg-remitente').value.trim(),
      nombre: document.getElementById('cfg-nombre').value.trim(),
      responder: document.getElementById('cfg-responder').value.trim()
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
    return `${f.id} ${f.num} ${f.nombre} ${f.email || ''}`.toLowerCase().includes(q);
  });

  cont.innerHTML = filtradas.map(f => {
    const enviado = APP.estado.sent?.[f.id];
    return `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            <span class="text-sm font-bold text-codegra-900 truncate">${escapeHtml(f.nombre)}</span>
          </div>
          <p class="text-xs text-slate-500 truncate mt-0.5">${f.email ? escapeHtml(f.email) : '<span class="text-navidad-600 font-semibold">Sin email registrado</span>'}</p>
          ${enviado ? `<p class="text-[11px] text-elfo-600 font-bold mt-1">✓ Enviado el ${escapeHtml(enviado)}</p>` : ''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="verTarjetaQR('${f.id}')" class="p-2.5 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Previsualizar QR">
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

  showToast(`Generando QR y enviando a ${fam.email}...`, 'info');
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(fam);
    const asunto = document.getElementById('mail-asunto').value.trim();
    const cuerpo = document.getElementById('mail-cuerpo').value;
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
  const famEjemplo = APP.familias[0] || { id: 'F001', num: '12345', nombre: 'Familia de Prueba', kids: ['Leo (5)'], n: 2 };
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(famEjemplo);
    const asunto = '[PRUEBA] ' + document.getElementById('mail-asunto').value.trim();
    const cuerpo = document.getElementById('mail-cuerpo').value;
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
    if (data.url) {
      link.href = data.url;
      link.classList.remove('hidden');
      link.classList.add('inline-flex');
    }
    const tbody = document.getElementById('log-table-body');
    tbody.innerHTML = (data.filas || []).map(row => `
      <tr class="hover:bg-hielo-50">
        <td class="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">${escapeHtml(row[0])}</td>
        <td class="py-2.5 px-3 font-bold text-codegra-800">${escapeHtml(row[1])}</td>
        <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-md bg-hielo-100 text-codegra-800 font-mono text-[11px] font-bold">${escapeHtml(row[2])}</span></td>
        <td class="py-2.5 px-3 text-slate-600">${escapeHtml([row[3], row[5], row[6]].filter(Boolean).join(' · '))}</td>
      </tr>`).join('') || `<tr><td colspan="4" class="py-8 text-center text-slate-400">Sin registros todavía</td></tr>`;
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function cargarUsuariosAdmin() {
  try {
    const lista = await apiCall('usuarios');
    const cont = document.getElementById('lista-usuarios');
    cont.innerHTML = lista.map(u => `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-bold text-codegra-900">${escapeHtml(u.u)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${u.rol === 'admin' ? 'bg-navidad-100 text-navidad-700' : 'bg-codegra-100 text-codegra-800'}">${escapeHtml(u.rol)}</span>
            ${u.activo === false ? '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">Inactivo</span>' : ''}
          </div>
          <p class="text-xs text-slate-500 truncate mt-0.5">${escapeHtml(u.nombre)} ${u.perm?.length ? '· ' + escapeHtml(u.perm.join(', ')) : ''}</p>
        </div>
        <div class="flex gap-1 shrink-0">
          <button onclick='abrirModalUsuario(${JSON.stringify(u)})' class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          ${u.u !== APP.user.u ? `<button onclick="eliminarUsuarioAdmin('${u.u}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
        </div>
      </div>`).join('');
    refreshIcons();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function abrirModalUsuario(u) {
  const isNew = !u;
  document.getElementById('modal-usr-title').textContent = isNew ? 'Nuevo Usuario del Equipo' : `Editar ${u.u}`;
  document.getElementById('usr-u').value = isNew ? '' : u.u;
  document.getElementById('usr-u').readOnly = !isNew;
  document.getElementById('usr-rol').value = isNew ? 'user' : u.rol;
  document.getElementById('usr-nombre').value = isNew ? '' : (u.nombre || '');
  document.getElementById('usr-clave').value = '';
  document.getElementById('usr-clave').required = isNew;
  document.getElementById('usr-activo').checked = isNew ? true : u.activo !== false;

  const perms = isNew ? ['entrada'] : (u.perm || []);
  document.querySelectorAll('input[name="usr-perm"]').forEach(cb => cb.checked = perms.includes(cb.value));
  togglePermisosBox();
  document.getElementById('modal-usuario').classList.remove('hidden');
}

function togglePermisosBox() {
  const isAdmin = document.getElementById('usr-rol').value === 'admin';
  document.getElementById('usr-permisos-box').classList.toggle('opacity-40', isAdmin);
}

async function guardarUsuarioForm(e) {
  e.preventDefault();
  const perm = [];
  document.querySelectorAll('input[name="usr-perm"]:checked').forEach(cb => perm.push(cb.value));
  const payload = {
    u: document.getElementById('usr-u').value.trim().toLowerCase(),
    rol: document.getElementById('usr-rol').value,
    nombre: document.getElementById('usr-nombre').value.trim(),
    clave: document.getElementById('usr-clave').value,
    perm,
    activo: document.getElementById('usr-activo').checked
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

/* ---------- Modales y Contraseña Propia ---------- */
function cerrarModal(id) { document.getElementById(id).classList.add('hidden'); }
function abrirMenuPerfilMovil() { document.getElementById('modal-perfil-movil').classList.remove('hidden'); refreshIcons(); }
function abrirModalClave() {
  document.getElementById('clave-vieja').value = '';
  document.getElementById('clave-nueva').value = '';
  document.getElementById('modal-clave').classList.remove('hidden');
}

async function cambiarClaveForm(e) {
  e.preventDefault();
  try {
    const res = await apiCall('cambiarClave', document.getElementById('clave-vieja').value, document.getElementById('clave-nueva').value);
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
document.addEventListener('DOMContentLoaded', () => {
  actualizarUIEntorno();
  refreshIcons();

  if (APP.demoMode && APP.demoEnabled) {
    entrarModoDemo();
  } else if (APP.token && APP.user) {
    APP.demoMode = false;
    iniciarApp();
  }
});
