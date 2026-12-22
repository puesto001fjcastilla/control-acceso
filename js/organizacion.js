/* =====================================================================
 * INICIO ARCHIVO: js/organizacion.js
 * HERRAMIENTAS DE ORGANIZACIÓN DEL EVENTO
 *  1. Revisión del censo antes de enviar (emails mal escritos, repetidos…)
 *  2. «¿Está todo listo?»: comprobación rápida antes de abrir puertas
 *  3. Copia de seguridad en Google Drive con un clic (solo administrador)
 *  4. Puestos y turnos + lista de tareas (pestaña dentro del chat)
 *  5. Asistente de cierre del evento (solo administrador)
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Ventana genérica de este módulo ---------- */
function abrirVentanaOrg_(id, titulo, subtitulo) {
  let modal = document.getElementById(id);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = id;
    modal.className = 'fixed inset-0 z-[70] bg-codegra-900/60 flex items-end md:items-center justify-center md:p-4';
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
    modal.innerHTML = `
      <div class="bg-hielo-50 w-full md:max-w-xl max-h-[92dvh] md:max-h-[85vh] rounded-t-3xl md:rounded-3xl shadow-float flex flex-col overflow-hidden"
           style="padding-bottom: var(--safe-bottom, 0px)">
        <div class="flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-hielo-200">
          <div class="min-w-0">
            <p class="font-festive font-bold text-lg text-codegra-900 leading-tight" data-titulo></p>
            <p class="text-[11px] text-slate-500" data-subtitulo></p>
          </div>
          <button onclick="document.getElementById('${id}').classList.add('hidden')" title="Cerrar"
            class="p-2 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 cursor-pointer shrink-0">
            <i data-lucide="x" class="w-5 h-5"></i>
          </button>
        </div>
        <div data-cuerpo class="flex-1 overflow-y-auto px-4 py-4 space-y-2"></div>
      </div>`;
    document.body.appendChild(modal);
  }
  modal.querySelector('[data-titulo]').textContent = titulo;
  modal.querySelector('[data-subtitulo]').textContent = subtitulo || '';
  modal.classList.remove('hidden');
  return modal.querySelector('[data-cuerpo]');
}

const ESTILO_ESTADO_ = {
  ok:    { icono: 'circle-check',   color: 'text-elfo-600',     fondo: 'bg-white border-hielo-200' },
  aviso: { icono: 'triangle-alert', color: 'text-amber-600',    fondo: 'bg-estrella-100 border-estrella-400/50' },
  mal:   { icono: 'circle-x',       color: 'text-navidad-600',  fondo: 'bg-navidad-50 border-navidad-200' },
  info:  { icono: 'info',           color: 'text-codegra-700',  fondo: 'bg-white border-hielo-200' },
  espera:{ icono: 'loader',         color: 'text-slate-400',    fondo: 'bg-white border-hielo-200' }
};

function filaEstado_(estado, titulo, detalle, botonHtml) {
  const e = ESTILO_ESTADO_[estado] || ESTILO_ESTADO_.info;
  return `
    <div class="flex items-start gap-3 p-3 rounded-2xl border ${e.fondo}">
      <i data-lucide="${e.icono}" class="w-5 h-5 shrink-0 mt-0.5 ${e.color}${estado === 'espera' ? ' animate-spin' : ''}"></i>
      <div class="flex-1 min-w-0">
        <p class="text-sm font-bold text-codegra-900">${titulo}</p>
        ${detalle ? `<p class="text-xs text-slate-600 mt-0.5 break-words">${detalle}</p>` : ''}
      </div>
      ${botonHtml || ''}
    </div>`;
}

function botonOrg_(texto, onclick, oscuro) {
  return `<button type="button" onclick="${onclick}"
    class="shrink-0 self-center px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${oscuro
      ? 'bg-codegra-800 hover:bg-codegra-900 text-white'
      : 'bg-hielo-100 hover:bg-hielo-200 text-codegra-800'}">${texto}</button>`;
}
/* ---------- FIN BLOQUE: Ventana genérica ---------- */

/* ---------- INICIO BLOQUE 1: Revisión del censo ---------- */
const ERRORES_DOMINIO_ = {
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.es': 'gmail.com', 'gmail.cm': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com', 'yahooo.es': 'yahoo.es', 'yahoo.con': 'yahoo.com', 'yaho.es': 'yahoo.es',
  'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outloo.com': 'outlook.com', 'otulook.com': 'outlook.com'
};

/** Devuelve la lista de problemas del censo: [{ tipo, grave, fam, texto }] */
function problemasCenso() {
  const problemas = [];
  const porNum = {}, porEmail = {};
  (APP.familias || []).forEach(f => {
    const email = String(f.email || '').trim();
    if (!email) {
      problemas.push({ tipo: 'sin_email', grave: false, fam: f, texto: 'No tiene email: no recibirá la invitación' });
    } else {
      const limpio = email.toLowerCase();
      if (/\s/.test(email)) {
        problemas.push({ tipo: 'email', grave: true, fam: f, texto: `El email tiene espacios: «${email}»` });
      } else if (!/^[^@]+@[^@]+\.[a-z]{2,}$/i.test(email)) {
        problemas.push({ tipo: 'email', grave: true, fam: f, texto: `El email no parece válido: «${email}»` });
      } else {
        const dominio = limpio.split('@')[1];
        if (ERRORES_DOMINIO_[dominio]) {
          problemas.push({ tipo: 'email', grave: true, fam: f, texto: `¿Error al escribir? «${email}» → ¿quería decir @${ERRORES_DOMINIO_[dominio]}?` });
        } else if (/\.(con|cmo|ocm)$/.test(dominio)) {
          problemas.push({ tipo: 'email', grave: true, fam: f, texto: `El email termina en «.${dominio.split('.').pop()}» (¿.com?): «${email}»` });
        }
      }
      (porEmail[limpio] = porEmail[limpio] || []).push(f);
    }
    const num = String(f.num || '').trim().toUpperCase();
    if (num) (porNum[num] = porNum[num] || []).push(f);
  });
  const porId = {};
  (APP.familias || []).forEach(f => { (porId[f.id] = porId[f.id] || []).push(f); });
  Object.entries(porId).forEach(([id, fams]) => {
    if (fams.length > 1) fams.forEach(f => problemas.push({ tipo: 'codigo', grave: true, fam: f,
      texto: `El código ${id} lo tienen ${fams.length} personas: su QR abriría la ficha de otra. Vuelve a guardar el censo o avisa al administrador.` }));
  });
  const rebotes = APP.correoCfg?.rebotes || {};
  (APP.familias || []).forEach(f => {
    if (rebotes[f.id]) problemas.push({ tipo: 'rebote', grave: true, fam: f,
      texto: `La invitación no le ha llegado (${rebotes[f.id].motivo}) a «${rebotes[f.id].email}». Corrige el email y reenvía.` });
  });
  Object.entries(porNum).forEach(([num, fams]) => {
    if (fams.length > 1) fams.forEach(f => problemas.push({
      tipo: 'repetido', grave: true, fam: f,
      texto: `Nº de colegiado ${num} repetido (${fams.map(x => x.id).join(', ')})`
    }));
  });
  Object.entries(porEmail).forEach(([email, fams]) => {
    if (fams.length > 1) fams.forEach(f => problemas.push({
      tipo: 'repetido', grave: false, fam: f,
      texto: `El email ${email} se repite en ${fams.map(x => x.id).join(', ')} (recibirá varias invitaciones)`
    }));
  });
  return problemas;
}

function abrirRevisionCenso() {
  const cuerpo = abrirVentanaOrg_('modal-revision-censo', 'Revisión del censo', 'Antes de enviar las invitaciones');
  const lista = problemasCenso();
  const graves = lista.filter(p => p.grave);
  const puedeEditar = tienePermiso('familias_editar');
  if (!lista.length) {
    cuerpo.innerHTML = filaEstado_('ok', '¡Todo correcto!', `He revisado ${APP.familias.length} colegiado(s): no hay emails mal escritos ni repetidos.`);
  } else {
    cuerpo.innerHTML =
      `<p class="text-xs text-slate-600 px-1 pb-1">${graves.length} problema(s) a corregir y ${lista.length - graves.length} aviso(s), de ${APP.familias.length} colegiado(s).</p>` +
      [...graves, ...lista.filter(p => !p.grave)].map(p => filaEstado_(p.grave ? 'mal' : 'aviso',
        `${escapeHtml(p.fam.id)} · ${escapeHtml(nombreCompletoFam(p.fam) || 'Sin nombre')}`,
        escapeHtml(p.texto),
        puedeEditar ? botonOrg_('Editar', `editarDesdeRevision_('${escapeHtml(p.fam.id)}')`) : '')).join('');
  }
  refreshIcons();
}

function editarDesdeRevision_(id) {
  document.getElementById('modal-revision-censo')?.classList.add('hidden');
  if (typeof abrirModalFamilia === 'function') abrirModalFamilia(id);
}

/** Lo usa el envío masivo: si hay problemas graves, pregunta si revisar antes. Devuelve true si hay que parar. */
function pararEnvioPorCenso() {
  const graves = problemasCenso().filter(p => p.grave);
  if (!graves.length) return false;
  if (confirm(`He encontrado ${graves.length} problema(s) en el censo (emails mal escritos o números repetidos).\n\n` +
    'Aceptar = revisarlos ahora (recomendado).\nCancelar = enviar igualmente.')) {
    abrirRevisionCenso();
    return true;
  }
  return false;
}
/* ---------- FIN BLOQUE 1 ---------- */

/* ---------- INICIO BLOQUE 2: ¿Está todo listo? ---------- */
function esFuncionAntigua_(e) {
  return /no permitida/i.test(e?.message || '');
}

async function comprobarTodoListo() {
  const cuerpo = abrirVentanaOrg_('modal-todo-listo', '¿Está todo listo?', 'Comprobación de este móvil y del servidor');
  const filas = [];
  const pintar = (pendiente) => {
    cuerpo.innerHTML = filas.join('') + (pendiente ? filaEstado_('espera', 'Comprobando…', '') : '');
    refreshIcons();
  };
  const anadir = (...a) => { filas.push(filaEstado_(...a)); pintar(true); };
  pintar(true);

  // 1. Conexión
  if (navigator.onLine) anadir('ok', 'Hay conexión a internet');
  else anadir('mal', 'Sin conexión a internet', 'Las entradas se guardarán en el móvil y se enviarán al volver la conexión.');

  // 2. Servidor
  let servidorOk = false;
  try {
    await apiCall('yo');
    servidorOk = true;
    anadir('ok', 'El servidor responde', APP.demoMode ? 'Estás en MODO DEMO (datos de prueba).' : '');
  } catch (e) {
    anadir('mal', 'El servidor no responde', escapeHtml(e.message || ''));
  }

  // 3. Servidor actualizado (las funciones nuevas existen)
  if (servidorOk) {
    const faltan = [];
    const probar = async (nombre, fn, ...args) => {
      try { await apiCall(fn, ...args); } catch (e) { if (esFuncionAntigua_(e)) faltan.push(nombre); }
    };
    await probar('chat', 'chatLeer', 0);
    await probar('turnos y tareas', 'turnosLeer', 0);
    if (esAdmin()) await probar('copias de seguridad', 'copiasInfo');
    if (faltan.length) anadir('mal', 'El servidor no está actualizado', `Faltan: ${faltan.join(', ')}. En Apps Script: Implementar → Gestionar implementaciones → ✏️ → Nueva versión.`);
    else anadir('ok', 'El servidor está actualizado');
  }

  // 4. Correo: cuota, permiso y encuesta
  if (servidorOk && tienePermiso('correos')) {
    try {
      const c = await apiCall('estadoCorreo');
      APP.correoCfg = c;
      const pend = invitacionesPendientes(false).length;
      const fotosPend = fotosPendientes(false).length;
      if (c.autorizado === false) anadir('mal', 'Gmail no está autorizado', 'Abre Apps Script y autoriza el envío de correos.');
      const necesita = Math.max(pend, fotosPend);
      if (typeof c.cuota === 'number') {
        anadir(c.cuota >= necesita ? 'ok' : 'aviso', `Cuota de correo hoy: ${c.cuota}`,
          `Invitaciones pendientes: ${pend} · Familias con fotos sin enviar: ${fotosPend}` +
          (c.cuota < necesita ? '. No llega para todo hoy: envía una parte y el resto mañana.' : ''));
      }
      anadir(c.encuesta ? 'ok' : 'info', c.encuesta ? 'La encuesta va en el correo de las fotos' : 'Sin encuesta en el correo de las fotos',
        c.encuesta ? '' : 'Es opcional. Para añadirla, ejecuta «crearEncuesta» en Apps Script.');
    } catch (e) {
      anadir('aviso', 'No he podido ver el estado del correo', escapeHtml(e.message || ''));
    }
  }

  // 5. Cola de entradas guardadas en el móvil
  if (typeof colaEntradas === 'function') {
    const cola = colaEntradas();
    const rechazadas = typeof leerLista === 'function' && typeof CLAVE_RECHAZADAS !== 'undefined' ? leerLista(CLAVE_RECHAZADAS) : [];
    if (cola.length) anadir('aviso', `${cola.length} entrada(s) guardadas en el móvil sin enviar`, 'Se enviarán solas al haber conexión.',
      botonOrg_('Enviar ya', 'sincronizarColaPendiente(true)'));
    else anadir('ok', 'No hay entradas pendientes en este móvil');
    if (rechazadas.length) anadir('aviso', `${rechazadas.length} entrada(s) rechazadas por el servidor`, 'Revísalas una a una.',
      botonOrg_('Ver', 'verEntradasRechazadas()'));
  }

  // 6. Censo
  if (APP.familias.length) {
    const graves = problemasCenso().filter(p => p.grave).length;
    anadir(graves ? 'aviso' : 'ok', graves ? `El censo tiene ${graves} problema(s)` : `Censo cargado: ${APP.familias.length} colegiado(s)`,
      graves ? 'Emails mal escritos o números repetidos.' : '', graves ? botonOrg_('Revisar', 'abrirRevisionCenso()') : '');
  } else {
    anadir('aviso', 'El censo está vacío en este móvil', 'Pulsa el botón de sincronizar arriba.');
  }

  // 7. Cámara
  let camara = 'desconocido';
  try {
    if (navigator.permissions?.query) camara = (await navigator.permissions.query({ name: 'camera' })).state;
  } catch (e) { /* algunos navegadores no lo permiten preguntar */ }
  if (!navigator.mediaDevices?.getUserMedia) anadir('mal', 'Este navegador no puede usar la cámara');
  else if (camara === 'granted') anadir('ok', 'Permiso de cámara concedido');
  else if (camara === 'denied') anadir('mal', 'La cámara está bloqueada', 'Ajustes del móvil → Aplicaciones → (la app) → Permisos → Cámara → Permitir.');
  else anadir('aviso', 'Falta dar permiso a la cámara', 'Pulsa «Probar» y acepta el permiso.', botonOrg_('Probar', 'probarCamaraOrg_(this)'));

  // 8. Lector de QR
  try {
    await cargarLibreria(LIB_LECTOR_QR, 'Html5Qrcode');
    anadir('ok', 'El lector de QR está listo');
  } catch (e) {
    anadir('mal', 'No se ha podido cargar el lector de QR', 'Comprueba la conexión y vuelve a intentarlo.');
  }

  // 9. App instalada y funcionando sin conexión
  const instalada = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
  anadir(instalada ? 'ok' : 'info', instalada ? 'Abierta como app instalada' : 'Abierta en el navegador', instalada ? '' : 'Mejor instalarla: Menú ⋮ → Instalar aplicación.');
  const sw = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;
  anadir(sw ? 'ok' : 'aviso', sw ? 'Preparada para funcionar con mala cobertura' : 'Aún no está preparada para funcionar sin conexión', sw ? '' : 'Cierra y vuelve a abrir la app una vez con conexión.');

  pintar(false);
  const malos = filas.filter(f => f.includes('circle-x')).length;
  const avisos = filas.filter(f => f.includes('triangle-alert')).length;
  cuerpo.insertAdjacentHTML('afterbegin', `<p class="text-sm font-bold px-1 pb-1 ${malos ? 'text-navidad-700' : avisos ? 'text-amber-700' : 'text-elfo-700'}">
    ${malos ? `❌ Hay ${malos} cosa(s) que arreglar` : avisos ? `⚠️ Casi listo: ${avisos} aviso(s)` : '✅ ¡Todo listo!'}</p>`);
}

async function probarCamaraOrg_(btn) {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: true });
    s.getTracks().forEach(t => t.stop());
    showToast('Cámara funcionando', 'success');
    comprobarTodoListo();
  } catch (e) {
    showToast('No se pudo abrir la cámara: ' + (e.message || e.name), 'error');
  }
}
/* ---------- FIN BLOQUE 2 ---------- */

/* ---------- INICIO BLOQUE 3: Copia de seguridad ---------- */
async function pintarInfoCopias() {
  const el = document.getElementById('org-copia-info');
  if (!el || !esAdmin()) return;
  try {
    const i = await apiCall('copiasInfo');
    el.textContent = i?.ultima ? `Última copia: ${i.ultima} (${i.total} en total)` : 'Aún no hay ninguna copia';
  } catch (e) {
    el.textContent = esFuncionAntigua_(e) ? 'Falta actualizar el servidor (Nueva versión)' : 'No se pudo consultar';
  }
}

async function hacerCopiaSeguridad(btn) {
  if (!esAdmin()) return showToast('Solo el administrador puede hacer copias', 'error');
  if (btn) btn.disabled = true;
  try {
    const r = await apiCall('copiaSeguridad');
    showToast(`Copia guardada en Drive (${r.colegiados} colegiados)`, 'success');
    localStorage.setItem('navidad2026_copia_ultima', r.fecha || '');
    const el = document.getElementById('org-copia-info');
    if (el) el.innerHTML = `Última copia: ${escapeHtml(r.fecha || '')} · <a href="${escapeHtml(r.url)}" target="_blank" rel="noopener" class="underline font-bold">Abrir</a>`;
    const cierre = document.getElementById('modal-cierre');
    if (cierre && !cierre.classList.contains('hidden')) abrirCierreEvento();
    return r;
  } catch (e) {
    showToast('No se pudo hacer la copia: ' + (e.message || 'error'), 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}
/* ---------- FIN BLOQUE 3 ---------- */

/* ---------- INICIO BLOQUE 4: Puestos, turnos y tareas (pestaña del chat) ---------- */
const TURNOS = { datos: null, version: 0, timer: null, usuarios: null, editando: false };

function cambiarPestanaChat(cual) {
  const turnos = cual === 'turnos';
  document.getElementById('chat-panel-muro')?.classList.toggle('hidden', turnos);
  document.getElementById('chat-panel-turnos')?.classList.toggle('hidden', !turnos);
  ['muro', 'turnos'].forEach(p => {
    const b = document.getElementById('chat-pestana-' + p);
    if (!b) return;
    const activa = (p === 'turnos') === turnos;
    b.className = 'flex-1 py-2 text-xs font-bold rounded-xl cursor-pointer transition-all ' +
      (activa ? 'bg-codegra-800 text-white' : 'text-codegra-800 hover:bg-hielo-100');
  });
  clearTimeout(TURNOS.timer);
  if (turnos) { TURNOS.editando = false; if (TURNOS.datos) pintarTurnos(); cargarTurnos(); }
}

async function cargarTurnos() {
  clearTimeout(TURNOS.timer);
  const panel = document.getElementById('chat-panel-turnos');
  if (!panel || panel.classList.contains('hidden')) return;
  try {
    const r = await apiCall('turnosLeer', TURNOS.version || 0);
    if (!r.sinCambios) { TURNOS.datos = r; TURNOS.version = r.version; if (!TURNOS.editando) pintarTurnos(); }
  } catch (e) {
    if (!TURNOS.datos) panel.innerHTML = `<div class="p-4">${filaEstado_('mal', 'No se pudieron cargar los turnos',
      escapeHtml(esFuncionAntigua_(e) ? 'Falta actualizar el servidor (Nueva versión).' : e.message || ''))}</div>`;
    refreshIcons();
  }
  if (CHAT.abierto) TURNOS.timer = setTimeout(cargarTurnos, 15000);
}

function esMiPuesto_(p) {
  return !!APP.user && p.u && p.u === APP.user.u;
}

function pintarTurnos() {
  const panel = document.getElementById('chat-panel-turnos');
  if (!panel) return;
  const d = TURNOS.datos || { puestos: [], tareas: [] };
  const admin = esAdmin();
  const mios = d.puestos.filter(esMiPuesto_);
  const horario = p => (p.desde || p.hasta) ? `${p.desde || '…'} – ${p.hasta || '…'}` : '';
  const hechas = d.tareas.filter(t => t.hecha).length;

  panel.innerHTML = `
    <div class="p-4 space-y-4">
      ${mios.length ? `<div class="p-3 rounded-2xl bg-elfo-50 border border-elfo-100">
        <p class="text-[11px] font-bold text-elfo-700 uppercase tracking-wide">Tu puesto</p>
        ${mios.map(p => `<p class="text-sm font-bold text-codegra-900">${escapeHtml(p.puesto)} <span class="font-normal text-slate-600">${escapeHtml(horario(p))}</span></p>`).join('')}
      </div>` : ''}
      <div>
        <div class="flex items-center justify-between mb-2">
          <p class="font-festive font-bold text-codegra-900">Puestos y turnos</p>
          ${admin ? botonOrg_('Editar', 'editarPuestos()') : ''}
        </div>
        <div class="space-y-1.5">
          ${d.puestos.length ? d.puestos.map(p => `
            <div class="flex items-center gap-3 p-2.5 rounded-xl border ${esMiPuesto_(p) ? 'bg-elfo-50 border-elfo-100' : 'bg-white border-hielo-200'}">
              <div class="flex-1 min-w-0">
                <p class="text-sm font-bold text-codegra-900 truncate">${escapeHtml(p.puesto)}</p>
                <p class="text-xs text-slate-600 truncate">${escapeHtml(p.quien || p.u || 'Sin asignar')}</p>
              </div>
              <span class="text-xs font-bold text-codegra-700 shrink-0">${escapeHtml(horario(p))}</span>
            </div>`).join('') : '<p class="text-xs text-slate-500">Todavía no hay puestos.' + (admin ? ' Pulsa «Editar» para crearlos.' : '') + '</p>'}
        </div>
      </div>
      <div>
        <p class="font-festive font-bold text-codegra-900 mb-2">Tareas <span class="text-xs font-sans text-slate-500">${hechas} de ${d.tareas.length} hechas</span></p>
        ${admin ? `<form onsubmit="event.preventDefault(); anadirTarea();" class="flex gap-2 mb-2">
          <input id="tarea-nueva" maxlength="200" placeholder="Nueva tarea (ej.: montar el photocall)"
            class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-hielo-200 bg-white text-sm focus:outline-none focus:border-codegra-500" />
          <button class="px-3 py-2 rounded-xl bg-codegra-800 text-white text-xs font-bold cursor-pointer">Añadir</button>
        </form>` : ''}
        <div class="space-y-1.5">
          ${d.tareas.length ? d.tareas.map(t => `
            <div class="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-hielo-200">
              <input type="checkbox" ${t.hecha ? 'checked' : ''} onchange="marcarTarea(${Number(t.id)}, this.checked)"
                class="w-5 h-5 accent-emerald-600 shrink-0 cursor-pointer" />
              <div class="flex-1 min-w-0">
                <p class="text-sm ${t.hecha ? 'line-through text-slate-400' : 'text-codegra-900 font-semibold'} break-words">${escapeHtml(t.texto)}</p>
                ${t.hecha && t.por ? `<p class="text-[11px] text-slate-500">Hecha por ${escapeHtml(t.por)} · ${escapeHtml(t.cuando || '')}</p>` : ''}
              </div>
              ${admin ? `<button onclick="borrarTarea(${Number(t.id)})" title="Borrar tarea" class="p-1.5 rounded-lg text-slate-400 hover:text-navidad-600 cursor-pointer">
                <i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
            </div>`).join('') : '<p class="text-xs text-slate-500">No hay tareas.</p>'}
        </div>
      </div>
    </div>`;
  refreshIcons();
}

async function editarPuestos() {
  if (!esAdmin()) return;
  TURNOS.editando = true;
  if (!TURNOS.usuarios) {
    try { TURNOS.usuarios = (await apiCall('usuarios')).filter(u => u.activo !== false); }
    catch (e) { TURNOS.usuarios = []; }
  }
  const panel = document.getElementById('chat-panel-turnos');
  const filas = (TURNOS.datos?.puestos || []).slice();
  if (!filas.length) filas.push({ puesto: 'Puerta principal' }, { puesto: 'Fotos con Papá Noel' });
  panel.innerHTML = `
    <div class="p-4 space-y-3">
      <p class="font-festive font-bold text-codegra-900">Editar puestos</p>
      <div id="puestos-edicion" class="space-y-2">${filas.map(filaPuestoEdicion_).join('')}</div>
      <button type="button" onclick="document.getElementById('puestos-edicion').insertAdjacentHTML('beforeend', filaPuestoEdicion_({})); refreshIcons();"
        class="w-full py-2 rounded-xl border-2 border-dashed border-hielo-200 text-xs font-bold text-codegra-700 cursor-pointer">+ Añadir puesto</button>
      <div class="flex gap-2">
        <button type="button" onclick="guardarPuestos()" class="flex-1 py-2.5 rounded-xl bg-codegra-800 text-white text-xs font-bold cursor-pointer">Guardar</button>
        <button type="button" onclick="TURNOS.editando = false; pintarTurnos();" class="flex-1 py-2.5 rounded-xl bg-white border border-hielo-200 text-slate-600 text-xs font-bold cursor-pointer">Cancelar</button>
      </div>
    </div>`;
  refreshIcons();
}

function filaPuestoEdicion_(p) {
  const opciones = (TURNOS.usuarios || []).map(u =>
    `<option value="${escapeHtml(u.u)}" ${u.u === p.u ? 'selected' : ''}>${escapeHtml(u.nombre || u.u)}</option>`).join('');
  const inp = 'px-2.5 py-2 rounded-xl border-2 border-hielo-200 bg-white text-sm focus:outline-none focus:border-codegra-500';
  return `
    <div data-puesto class="p-2.5 rounded-2xl bg-white border border-hielo-200 space-y-2">
      <div class="flex gap-2">
        <input data-campo="puesto" maxlength="60" value="${escapeHtml(p.puesto || '')}" placeholder="Puesto (ej.: Puerta)" class="flex-1 min-w-0 ${inp}" />
        <button type="button" onclick="this.closest('[data-puesto]').remove()" title="Quitar" class="p-2 rounded-xl text-slate-400 hover:text-navidad-600 cursor-pointer">
          <i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <select data-campo="u" class="${inp} min-w-0"><option value="">Usuario de la app…</option>${opciones}</select>
        <input data-campo="quien" maxlength="60" value="${escapeHtml(p.u ? '' : (p.quien || ''))}" placeholder="…o nombre libre" class="${inp} min-w-0" />
        <label class="text-[11px] text-slate-500">Desde <input data-campo="desde" type="time" value="${escapeHtml(p.desde || '')}" class="${inp} w-full" /></label>
        <label class="text-[11px] text-slate-500">Hasta <input data-campo="hasta" type="time" value="${escapeHtml(p.hasta || '')}" class="${inp} w-full" /></label>
      </div>
    </div>`;
}

async function guardarPuestos() {
  const lista = [...document.querySelectorAll('#puestos-edicion [data-puesto]')].map(fila => {
    const v = c => fila.querySelector(`[data-campo="${c}"]`)?.value.trim() || '';
    const u = v('u');
    const usr = (TURNOS.usuarios || []).find(x => x.u === u);
    return { puesto: v('puesto'), u, quien: usr ? (usr.nombre || usr.u) : v('quien'), desde: v('desde'), hasta: v('hasta') };
  }).filter(p => p.puesto);
  try {
    const r = await apiCall('turnosGuardarPuestos', lista);
    TURNOS.datos = r; TURNOS.version = r.version; TURNOS.editando = false;
    pintarTurnos();
    showToast('Puestos guardados', 'success');
  } catch (e) {
    showToast('No se pudieron guardar: ' + (e.message || 'error'), 'error');
  }
}

async function anadirTarea() {
  const inp = document.getElementById('tarea-nueva');
  const texto = (inp?.value || '').trim();
  if (!texto) return;
  try {
    const r = await apiCall('tareaAnadir', texto);
    TURNOS.datos = r; TURNOS.version = r.version;
    pintarTurnos();
    document.getElementById('tarea-nueva')?.focus();
  } catch (e) { showToast(e.message || 'Error', 'error'); }
}

async function marcarTarea(id, hecha) {
  try {
    const r = await apiCall('tareaMarcar', id, hecha);
    TURNOS.datos = r; TURNOS.version = r.version;
    pintarTurnos();
  } catch (e) { showToast(e.message || 'Error', 'error'); pintarTurnos(); }
}

async function borrarTarea(id) {
  if (!confirm('¿Borrar esta tarea?')) return;
  try {
    const r = await apiCall('tareaBorrar', id);
    TURNOS.datos = r; TURNOS.version = r.version;
    pintarTurnos();
  } catch (e) { showToast(e.message || 'Error', 'error'); }
}
/* ---------- FIN BLOQUE 4 ---------- */

/* ---------- INICIO BLOQUE 5: Asistente de cierre del evento ---------- */
const CLAVE_CIERRE = 'navidad2026_cierre';
function pasosCierreHechos_() {
  try { return JSON.parse(localStorage.getItem(CLAVE_CIERRE) || '{}'); } catch (e) { return {}; }
}
function marcarPasoCierre(paso) {
  const h = pasosCierreHechos_();
  h[paso] = new Date().toLocaleString('es-ES');
  localStorage.setItem(CLAVE_CIERRE, JSON.stringify(h));
}

async function abrirCierreEvento() {
  if (!esAdmin()) return showToast('Solo el administrador', 'error');
  const cuerpo = abrirVentanaOrg_('modal-cierre', 'Cierre del evento', 'Pasos para terminar bien la fiesta, en orden');
  cuerpo.innerHTML = filaEstado_('espera', 'Preparando…', '');
  refreshIcons();

  let anios = [], copias = null, correo = APP.correoCfg;
  try { anios = await apiCall('cifrasAnios'); INFORME_ANIOS = anios; } catch (e) { /* se muestra como pendiente */ }
  try { copias = await apiCall('copiasInfo'); } catch (e) { /* servidor sin actualizar */ }
  try { correo = await apiCall('estadoCorreo'); APP.correoCfg = correo; } catch (e) { /* sin permiso o sin conexión */ }

  const h = pasosCierreHechos_();
  const cifrasGuardadas = (anios || []).some(x => x.anio === ANIO_EVENTO);
  const fotosPend = fotosPendientes(false).length;
  const totalFotos = totalFotosEvento();
  const n = (i) => `<span class="text-codegra-500">${i}.</span> `;

  cuerpo.innerHTML = [
    filaEstado_(cifrasGuardadas ? 'ok' : 'aviso', n(1) + `Guardar las cifras de ${ANIO_EVENTO}`,
      'Solo números (sin datos personales), para comparar con otros años.',
      botonOrg_(cifrasGuardadas ? 'Repetir' : 'Guardar', 'guardarCifrasDelAnio().then(abrirCierreEvento)', !cifrasGuardadas)),
    filaEstado_(h.informe ? 'ok' : 'aviso', n(2) + 'Descargar el informe en Excel',
      h.informe ? `Descargado el ${escapeHtml(h.informe)}` : 'Llegadas por hora, asistencia y comparativa.',
      botonOrg_('Descargar', "descargarInformeExcel().then(() => { marcarPasoCierre('informe'); abrirCierreEvento(); })", !h.informe)),
    filaEstado_(fotosPend ? 'aviso' : 'ok', n(3) + 'Enviar las fotos a las familias',
      fotosPend ? `Faltan ${fotosPend} familia(s) por recibir sus fotos.` : 'Todas las familias con fotos las han recibido.',
      fotosPend ? botonOrg_('Enviar', "document.getElementById('modal-cierre').classList.add('hidden'); cambiarTab('correos'); enviarFotosMasivo();", true) : ''),
    filaEstado_(correo?.encuesta ? 'ok' : 'info', n(4) + 'Encuesta de satisfacción',
      correo?.encuesta ? 'Va incluida en el correo de las fotos.' : 'No está activada (es opcional: «crearEncuesta» en Apps Script).',
      botonOrg_('Ver respuestas', "document.getElementById('modal-cierre').classList.add('hidden'); abrirResultadosEncuesta();")),
    filaEstado_(h.copia || copias?.ultima ? 'ok' : 'aviso', n(5) + 'Hacer una copia de seguridad final',
      copias?.ultima ? `Última: ${escapeHtml(copias.ultima)}` : 'Guarda el censo y el estado en tu Google Drive.',
      botonOrg_('Copiar', "hacerCopiaSeguridad(this).then(r => { if (r) marcarPasoCierre('copia'); })")),
    filaEstado_(h.chat ? 'ok' : 'info', n(6) + 'Vaciar el chat del equipo',
      h.chat ? `Hecho el ${escapeHtml(h.chat)}` : 'Borra los mensajes de la fiesta (pide tu contraseña).',
      botonOrg_('Vaciar', "document.getElementById('modal-cierre').classList.add('hidden'); marcarPasoCierre('chat'); abrirChat(); mostrarVaciarChat();")),
    filaEstado_(h.log ? 'ok' : 'info', n(7) + 'Vaciar el registro de actividad',
      h.log ? `Hecho el ${escapeHtml(h.log)}` : 'Contiene nombres y horas de entrada (pide tu contraseña).',
      botonOrg_('Vaciar', "document.getElementById('modal-cierre').classList.add('hidden'); marcarPasoCierre('log'); cambiarTab('admin'); abrirModalBorrarLog();")),
    filaEstado_(totalFotos ? 'aviso' : 'ok', n(8) + 'Borrar las fotos en la fecha prevista',
      totalFotos ? `Quedan ${totalFotos} foto(s). Fecha de borrado: ${escapeHtml(fechaLegible(fechaBorradoFotos()))}.` : 'No quedan fotos guardadas.',
      totalFotos ? botonOrg_('Ir', "document.getElementById('modal-cierre').classList.add('hidden'); cambiarTab('admin');") : ''),
    filaEstado_(copias?.total ? 'aviso' : 'ok', n(9) + 'Borrar las copias de seguridad',
      copias?.total ? `Hay ${copias.total} copia(s) con datos personales en Drive. Bórralas cuando ya no hagan falta.` : 'No hay copias guardadas.',
      copias?.total ? botonOrg_('Borrar', 'pedirBorrarCopias_()') : ''),
    `<div id="cierre-borrar-copias" class="hidden p-3 rounded-2xl bg-navidad-50 border border-navidad-200">
      <p class="text-xs font-bold text-navidad-700 mb-2">Las copias irán a la papelera de Drive (30 días para recuperarlas). Escribe tu contraseña de administrador:</p>
      <div class="flex gap-2">
        <input id="cierre-clave" type="password" autocomplete="current-password" placeholder="Contraseña"
          class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-navidad-100 bg-white text-sm focus:outline-none focus:border-navidad-500" />
        <button type="button" onclick="borrarCopiasSeguridad_()" class="px-3 py-2 rounded-xl bg-navidad-600 text-white text-xs font-bold cursor-pointer">Borrar</button>
      </div>
    </div>`
  ].join('');
  refreshIcons();
}

function pedirBorrarCopias_() {
  document.getElementById('cierre-borrar-copias')?.classList.remove('hidden');
  document.getElementById('cierre-clave')?.focus();
}

async function borrarCopiasSeguridad_() {
  const inp = document.getElementById('cierre-clave');
  const clave = inp?.value || '';
  if (!clave) return showToast('Escribe tu contraseña', 'warning');
  try {
    const r = await apiCall('borrarCopiasSeguridad', clave);
    if (inp) inp.value = '';
    showToast(`${r.borradas} copia(s) enviadas a la papelera de Drive`, 'success');
    abrirCierreEvento();
    pintarInfoCopias();
  } catch (e) {
    showToast(e.message || 'No se pudieron borrar', 'error');
  }
}
/* ---------- FIN BLOQUE 5 ---------- */

/* ---------- INICIO BLOQUE 6: Resultados de la encuesta (se actualizan solos) ---------- */
const ENCUESTA = { timer: null, ultimo: null };
const LIB_PDF = './js/libs/pdf-mini.js?v=1';
const LIB_PDF_ENCUESTA = './js/encuesta-pdf.js?v=2';

async function abrirResultadosEncuesta() {
  if (!tienePermiso('exportar')) return showToast('No tienes permiso para ver la encuesta', 'error');
  const cuerpo = abrirVentanaOrg_('modal-encuesta', 'Encuesta de satisfacción', 'Respuestas anónimas · se actualiza sola cada 30 segundos');
  const modal = document.getElementById('modal-encuesta');
  if (!modal.dataset.vigilado) {
    modal.dataset.vigilado = '1';
    // Al cerrar la ventana se deja de preguntar al servidor
    new MutationObserver(() => {
      if (modal.classList.contains('hidden')) clearTimeout(ENCUESTA.timer);
    }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  }
  if (!cuerpo.dataset.cargado) {
    cuerpo.innerHTML = filaEstado_('espera', 'Cargando respuestas…', '');
    refreshIcons();
  }
  await cargarResultadosEncuesta();
}

async function cargarResultadosEncuesta() {
  clearTimeout(ENCUESTA.timer);
  const modal = document.getElementById('modal-encuesta');
  const cuerpo = modal?.querySelector('[data-cuerpo]');
  if (!cuerpo || modal.classList.contains('hidden')) return;
  try {
    const r = await apiCall('resultadosEncuesta');
    ENCUESTA.ultimo = r;
    pintarResultadosEncuesta(cuerpo, r);
    cuerpo.dataset.cargado = '1';
  } catch (e) {
    if (!cuerpo.dataset.cargado) {
      cuerpo.innerHTML = filaEstado_('mal', 'No se pudieron cargar las respuestas',
        escapeHtml(esFuncionAntigua_(e) ? 'Falta actualizar el servidor (Encuesta.gs, api.gs y Nueva versión).' : e.message || ''));
      refreshIcons();
    }
  }
  if (!modal.classList.contains('hidden')) ENCUESTA.timer = setTimeout(cargarResultadosEncuesta, 30000);
}

function fechaFinLegible_(iso) {
  const [a, m, d] = String(iso || '').split('-').map(Number);
  if (!a) return '';
  return new Date(a, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

function pintarResultadosEncuesta(cuerpo, r) {
  if (!r || !r.existe) {
    cuerpo.innerHTML = filaEstado_('info', 'Todavía no hay encuesta',
      'Se crea ejecutando «crearEncuesta» en Apps Script. Después irá sola en el correo de las fotos.');
    refreshIcons();
    return;
  }
  const abierta = r.aceptando && !r.caducada;
  const estado = abierta
    ? `Abierta hasta el ${escapeHtml(fechaFinLegible_(r.hasta))} (incluido)`
    : 'Cerrada: ya no admite respuestas ni va en los correos';
  const nota = (r.preguntas || []).find(q => q.tipo === 'escala' && q.media);

  const barra = (txt, n, max, total) => {
    const pct = total ? Math.round((n / total) * 100) : 0;
    const ancho = max ? Math.round((n / max) * 100) : 0;
    return `
      <div class="space-y-0.5">
        <div class="flex justify-between gap-2 text-xs"><span class="text-codegra-900 font-semibold break-words">${escapeHtml(txt)}</span>
          <span class="text-slate-500 shrink-0 font-bold">${n} · ${pct}%</span></div>
        <div class="h-2.5 rounded-full bg-hielo-100 overflow-hidden"><div class="h-full rounded-full bg-codegra-500" style="width:${ancho}%"></div></div>
      </div>`;
  };

  const bloques = (r.preguntas || []).map(q => {
    let contenido = '';
    if (q.tipo === 'texto') {
      contenido = q.textos.length
        ? `<div class="space-y-1.5 max-h-72 overflow-y-auto pr-1">${q.textos.map(x => `
            <div class="p-2.5 rounded-xl bg-hielo-50 border border-hielo-200">
              <p class="text-sm text-codegra-900 whitespace-pre-wrap break-words">${escapeHtml(x.t)}</p>
              <p class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(x.f)}</p>
            </div>`).join('')}</div>`
        : '<p class="text-xs text-slate-500">Nadie ha escrito nada todavía.</p>';
    } else {
      const valores = q.opciones.map(o => q.conteo[o] || 0);
      const max = Math.max(1, ...valores);
      const total = q.tipo === 'varias' ? (q.respondidas || 0) : valores.reduce((a, b) => a + b, 0);
      const filas = q.opciones.map(o => {
        let txt = o;
        if (q.tipo === 'escala') {
          if (o === q.opciones[0] && q.etiquetas?.[0]) txt += ` (${q.etiquetas[0]})`;
          if (o === q.opciones[q.opciones.length - 1] && q.etiquetas?.[1]) txt += ` (${q.etiquetas[1]})`;
        }
        return barra(txt, q.conteo[o] || 0, max, total);
      });
      if (q.tipo === 'escala') filas.reverse();
      contenido = `<div class="space-y-2">${filas.join('')}</div>` +
        (q.otros?.length ? `<p class="text-xs text-slate-600 mt-2"><strong>Otras respuestas:</strong> ${q.otros.map(escapeHtml).join(' · ')}</p>` : '');
    }
    return `
      <div class="p-3.5 rounded-2xl bg-white border border-hielo-200 space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-bold text-codegra-900">${escapeHtml(q.titulo)}</p>
          ${q.tipo === 'escala' && q.media ? `<span class="shrink-0 px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-xs font-extrabold">Media ${String(q.media).replace('.', ',')}</span>` : ''}
        </div>
        ${q.tipo === 'varias' ? '<p class="text-[11px] text-slate-500 -mt-1.5">Se podían marcar varias: el % es sobre quien contestó.</p>' : ''}
        ${contenido}
      </div>`;
  }).join('');

  cuerpo.innerHTML = `
    ${r.total ? `<div class="grid grid-cols-2 gap-2">
      <button type="button" onclick="descargarEncuestaExcel()" class="px-3 py-2.5 rounded-xl bg-elfo-50 hover:bg-elfo-100 text-elfo-700 border border-elfo-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
        <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Descargar Excel
      </button>
      <button type="button" onclick="descargarEncuestaPDF(this)" class="px-3 py-2.5 rounded-xl bg-navidad-600 hover:bg-navidad-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60">
        <i data-lucide="file-text" class="w-4 h-4"></i> <span>Descargar PDF</span>
      </button>
    </div>` : ''}
    <div class="grid grid-cols-2 gap-2">
      <div class="p-3 rounded-2xl bg-white border border-hielo-200 text-center">
        <p class="text-2xl font-extrabold text-codegra-800">${r.total}</p>
        <p class="text-[11px] text-slate-500 font-bold">respuesta${r.total === 1 ? '' : 's'}</p>
      </div>
      <div class="p-3 rounded-2xl bg-white border border-hielo-200 text-center">
        <p class="text-2xl font-extrabold text-amber-600">${nota ? String(nota.media).replace('.', ',') + ' / ' + nota.opciones[nota.opciones.length - 1] : '—'}</p>
        <p class="text-[11px] text-slate-500 font-bold">nota media</p>
      </div>
    </div>
    <p class="text-[11px] px-1 ${abierta ? 'text-elfo-700' : 'text-navidad-700'} font-bold">${abierta ? '🟢' : '🔴'} ${estado}</p>
    <p class="text-[11px] px-1 text-slate-500">${r.ultima ? `Última respuesta: ${escapeHtml(r.ultima)} · ` : ''}Actualizado a las ${escapeHtml(r.actualizado || horaActual())}</p>
    ${r.total ? bloques : filaEstado_('info', 'Aún no ha llegado ninguna respuesta', 'La encuesta va en el correo de las fotos. Las respuestas aparecerán aquí solas.')}`;
  refreshIcons();
}

function descargarArchivo_(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

function nombreArchivoEncuesta_(ext) {
  return `encuesta_fiesta_navidad_${ANIO_EVENTO}_${new Date().toISOString().slice(0, 10)}.${ext}`;
}

async function descargarEncuestaExcel() {
  const r = ENCUESTA.ultimo;
  if (!r || !r.total) return showToast('Todavía no hay respuestas que descargar', 'info');
  try { await cargarLibreria(LIB_XLSX, 'crearLibroXLSX'); }
  catch (e) { return showToast('No se pudo preparar el Excel. Revisa la conexión.', 'error'); }

  const resumen = [
    [`Encuesta de satisfacción · Fiesta Infantil Navideña ${ANIO_EVENTO} · Codegra`],
    [`Generado el ${new Date().toLocaleString('es-ES')} · Respuestas anónimas`],
    [],
    ['Respuestas recibidas', r.total],
    ['Última respuesta', r.ultima || ''],
    ['Estado', (r.aceptando && !r.caducada) ? `Abierta hasta el ${fechaFinLegible_(r.hasta)} (incluido)` : 'Cerrada'],
    []
  ];
  const negrita = [0, 3, 4, 5];
  (r.preguntas || []).filter(q => q.tipo !== 'texto').forEach(q => {
    const total = q.tipo === 'varias' ? (q.respondidas || 0) : q.opciones.reduce((a, o) => a + (q.conteo[o] || 0), 0);
    negrita.push(resumen.length);
    resumen.push([q.titulo + (q.tipo === 'escala' && q.media ? `  (media: ${String(q.media).replace('.', ',')})` : ''), 'Respuestas', '%']);
    const ops = q.tipo === 'escala' ? q.opciones.slice().reverse() : q.opciones;
    ops.forEach(o => {
      const n = q.conteo[o] || 0;
      resumen.push([o, n, total ? Math.round((n / total) * 100) + '%' : '0%']);
    });
    if (q.otros?.length) resumen.push(['Otras respuestas: ' + q.otros.join(' · ')]);
    resumen.push([]);
  });

  const hojas = [{ nombre: 'Resumen', filas: resumen, negrita, anchos: [60, 13, 9] }];
  (r.preguntas || []).filter(q => q.tipo === 'texto').forEach((q, i) => {
    const filas = [['Fecha', q.titulo]];
    q.textos.forEach(x => filas.push([x.f, x.t]));
    hojas.push({ nombre: i ? `Comentarios ${i + 1}` : 'Comentarios', filas, negrita: [0], anchos: [14, 100] });
  });

  descargarArchivo_(window.crearLibroXLSX(hojas), nombreArchivoEncuesta_('xlsx'));
  showToast('Encuesta descargada en Excel', 'success');
}

async function descargarEncuestaPDF(btn) {
  const r = ENCUESTA.ultimo;
  if (!r || !r.total) return showToast('Todavía no hay respuestas que descargar', 'info');
  const span = btn?.querySelector('span');
  if (btn) btn.disabled = true;
  if (span) span.textContent = 'Preparando PDF…';
  try {
    await cargarLibreria(LIB_PDF, 'crearPDFDesdeJPEG');
    await cargarLibreria(LIB_PDF_ENCUESTA, 'generarPDFEncuesta');
    const blob = await window.generarPDFEncuesta(r, { anio: ANIO_EVENTO });
    descargarArchivo_(blob, nombreArchivoEncuesta_('pdf'));
    showToast('PDF de la encuesta descargado', 'success');
  } catch (e) {
    showToast('No se pudo crear el PDF: ' + (e.message || 'error'), 'error');
  } finally {
    if (btn) btn.disabled = false;
    if (span) span.textContent = 'Descargar PDF';
  }
}
/* ---------- FIN BLOQUE 6 ---------- */

/* ---------- INICIO BLOQUE: Tarjeta de organización en Admin ---------- */
function pintarTarjetaOrganizacion() {
  const box = document.getElementById('admin-organizacion');
  if (!box) return;
  box.classList.toggle('hidden', !esAdmin());
  if (esAdmin()) pintarInfoCopias();
}
/* ---------- FIN BLOQUE ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/organizacion.js
 * ===================================================================== */
