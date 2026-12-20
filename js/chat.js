/* =====================================================================
 * INICIO ARCHIVO: js/chat.js
 * CHAT INTERNO: MURO COMÚN ENTRE LOS USUARIOS DE LA APP
 *  - Todos los usuarios con sesión ven y escriben en el mismo muro.
 *  - Cada uno puede borrar sus mensajes; el administrador, cualquiera,
 *    y además puede vaciar el chat entero (con su contraseña).
 *  - El administrador puede FIJAR avisos arriba del todo y enviar avisos
 *    URGENTES: en todos los móviles salta una alerta con vibración y sonido.
 *  - Con el chat abierto se buscan mensajes nuevos cada 5 segundos;
 *    cerrado, cada 15 segundos (para el número rojo y los avisos urgentes).
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Estado del chat ---------- */
const CHAT_MAX_TEXTO = 500;
const CHAT_ESPERA_CERRADO = 15000;
const CHAT = {
  mensajes: [],
  fijados: [],
  ultimo: null,     // versión del chat recibida (para preguntar solo si hay cambios)
  urgente: false,   // el administrador ha marcado el próximo mensaje como urgente
  abierto: false,
  timer: null,
  activo: false,
  enviando: false,
  avisado: 0        // último mensaje del que ya se mostró aviso
};

function claveLeidoChat_() {
  return 'navidad2026_chat_leido_' + (APP.user?.u || '');
}
function ultimoLeidoChat_() {
  return Number(localStorage.getItem(claveLeidoChat_()) || 0);
}
function marcarChatLeido_() {
  if (!APP.user || !CHAT.mensajes.length) return;
  localStorage.setItem(claveLeidoChat_(), String(CHAT.mensajes[CHAT.mensajes.length - 1].id));
}
function esAdminChat_() {
  return !!APP.user && (APP.user.rol === 'admin' || APP.user.rol === 'superadmin');
}
function puedeBorrarMensaje_(m) {
  return !!APP.user && (m.u === APP.user.u || esAdminChat_());
}
/* ---------- FIN BLOQUE: Estado del chat ---------- */

/* ---------- INICIO BLOQUE: Arranque, parada y consulta periódica ---------- */
function iniciarChat() {
  if (!APP.user) return;
  CHAT.activo = true;
  CHAT.mensajes = [];
  CHAT.fijados = [];
  CHAT.ultimo = null;
  CHAT.urgente = false;
  CHAT.avisado = ultimoLeidoChat_();
  actualizarBadgeChat();
  programarChat_(1500);
}

function detenerChat() {
  CHAT.activo = false;
  if (typeof TURNOS !== 'undefined') {
    clearTimeout(TURNOS.timer);
    Object.assign(TURNOS, { datos: null, version: 0, usuarios: null, editando: false });
  }
  clearTimeout(CHAT.timer);
  CHAT.timer = null;
  CHAT.mensajes = [];
  CHAT.fijados = [];
  CHAT.ultimo = null;
  cerrarChat();
  document.getElementById('alerta-urgente')?.remove();
  actualizarBadgeChat();
}

function programarChat_(ms) {
  clearTimeout(CHAT.timer);
  if (!CHAT.activo) return;
  CHAT.timer = setTimeout(async () => {
    await comprobarChat();
    programarChat_(CHAT.abierto ? 5000 : CHAT_ESPERA_CERRADO);
  }, ms);
}

async function comprobarChat() {
  if (!CHAT.activo || !APP.user) return;
  if (document.hidden || navigator.onLine === false) return;
  try {
    const r = await apiCall('chatLeer', CHAT.ultimo);
    if (!r || r.sinCambios) return;
    const antes = CHAT.ultimo;
    CHAT.mensajes = Array.isArray(r.mensajes) ? r.mensajes : [];
    CHAT.fijados = Array.isArray(r.fijados) ? r.fijados : [];
    CHAT.ultimo = r.version ?? r.ultimo ?? 0;
    comprobarUrgentes_(antes === null);
    if (CHAT.abierto) {
      marcarChatLeido_();
      pintarMensajesChat();
    } else if (antes !== null) {
      avisarMensajesNuevos_();
    }
    actualizarBadgeChat();
  } catch (e) {
    // Sin conexión o error puntual: se vuelve a intentar en la siguiente vuelta
  }
}

// Al volver a la app (desde otra app o con la pantalla apagada) se mira al momento
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && CHAT.activo) programarChat_(300);
});
/* ---------- FIN BLOQUE: Arranque, parada y consulta periódica ---------- */

/* ---------- INICIO BLOQUE: Avisos urgentes ---------- */
function claveUrgenteChat_() {
  return 'navidad2026_chat_urgente_' + (APP.user?.u || '');
}

/** Si hay un aviso urgente nuevo de otra persona, salta la alerta a pantalla completa.
 *  Al entrar en la app solo se avisan los urgentes de las últimas 2 horas. */
function comprobarUrgentes_(primeraCarga) {
  const visto = Number(localStorage.getItem(claveUrgenteChat_()) || 0);
  const limite = primeraCarga ? Date.now() - 2 * 3600000 : 0;
  const nuevos = CHAT.mensajes.filter(m => m.urgente && m.u !== APP.user?.u && m.id > visto && m.id > limite);
  if (!nuevos.length) return;
  mostrarAlertaUrgente_(nuevos[nuevos.length - 1]);
}

function mostrarAlertaUrgente_(m) {
  document.getElementById('alerta-urgente')?.remove();
  const el = document.createElement('div');
  el.id = 'alerta-urgente';
  el.className = 'fixed inset-0 z-[200] bg-navidad-700/95 text-white flex flex-col items-center justify-center p-6 text-center';
  el.innerHTML = `
    <div class="text-6xl mb-4 animate-pulse">🚨</div>
    <p class="text-xs font-bold uppercase tracking-widest text-navidad-100">Aviso urgente de ${escapeHtml(m.nombre)}</p>
    <p class="font-festive font-bold text-2xl mt-3 max-w-md whitespace-pre-wrap break-words">${escapeHtml(m.texto)}</p>
    <p class="text-xs text-navidad-100 mt-2">${new Date(m.id).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</p>
    <button type="button" class="mt-8 px-8 py-4 rounded-2xl bg-white text-navidad-700 font-bold text-base shadow-float cursor-pointer active:scale-95">Entendido</button>`;
  el.querySelector('button').addEventListener('click', () => {
    localStorage.setItem(claveUrgenteChat_(), String(m.id));
    el.remove();
  });
  document.body.appendChild(el);
  try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 600]); } catch (e) {}
  sonidoUrgente_();
}

function sonidoUrgente_() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'square';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.25);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + t);
      o.stop(ac.currentTime + t + 0.3);
    });
    setTimeout(() => ac.close(), 1500);
  } catch (e) {}
}
/* ---------- FIN BLOQUE: Avisos urgentes ---------- */

/* ---------- INICIO BLOQUE: Aviso de mensajes nuevos ---------- */
function mensajesSinLeer_() {
  const leido = ultimoLeidoChat_();
  return CHAT.mensajes.filter(m => m.id > leido && m.u !== APP.user?.u);
}

function actualizarBadgeChat() {
  const badge = document.getElementById('chat-badge');
  if (!badge) return;
  const n = CHAT.activo && !CHAT.abierto ? mensajesSinLeer_().length : 0;
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.classList.toggle('hidden', n === 0);
}

function avisarMensajesNuevos_() {
  const nuevos = mensajesSinLeer_().filter(m => m.id > CHAT.avisado && !m.urgente);
  if (!nuevos.length) return;
  CHAT.avisado = nuevos[nuevos.length - 1].id;
  const m = nuevos[nuevos.length - 1];
  const extra = nuevos.length > 1 ? ` (+${nuevos.length - 1})` : '';
  const texto = m.texto.length > 70 ? m.texto.slice(0, 70) + '…' : m.texto;
  showToast(`💬 ${m.nombre}: ${texto}${extra}`, 'info');
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
}
/* ---------- FIN BLOQUE: Aviso de mensajes nuevos ---------- */

/* ---------- INICIO BLOQUE: Ventana del chat ---------- */
function abrirChat() {
  if (!APP.user) return;
  let modal = document.getElementById('modal-chat');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-chat';
    modal.className = 'fixed inset-0 z-[65] bg-codegra-900/60 flex items-end md:items-center justify-center md:p-4';
    modal.addEventListener('click', (e) => { if (e.target === modal) cerrarChat(); });
    modal.innerHTML = `
      <div class="bg-hielo-50 w-full md:max-w-lg h-[92dvh] md:h-[80vh] rounded-t-3xl md:rounded-3xl shadow-float flex flex-col overflow-hidden"
           style="padding-bottom: var(--safe-bottom, 0px)">
        <div class="flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-hielo-200">
          <div class="min-w-0">
            <p class="font-festive font-bold text-lg text-codegra-900 leading-tight">Chat del equipo</p>
            <p class="text-[11px] text-slate-500">Muro común · lo ven todos los usuarios de la app</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button id="chat-btn-vaciar" onclick="mostrarVaciarChat()" title="Vaciar el chat"
              class="hidden p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
            <button onclick="cerrarChat()" title="Cerrar" class="p-2 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 cursor-pointer">
              <i data-lucide="x" class="w-5 h-5"></i>
            </button>
          </div>
        </div>
        <div class="flex gap-1 px-3 py-2 bg-white border-b border-hielo-200">
          <button id="chat-pestana-muro" type="button" onclick="cambiarPestanaChat('muro')" class="flex-1 py-2 text-xs font-bold rounded-xl cursor-pointer bg-codegra-800 text-white">Chat</button>
          <button id="chat-pestana-turnos" type="button" onclick="cambiarPestanaChat('turnos')" class="flex-1 py-2 text-xs font-bold rounded-xl cursor-pointer text-codegra-800 hover:bg-hielo-100">Turnos y tareas</button>
        </div>
        <div id="chat-panel-turnos" class="hidden flex-1 overflow-y-auto"></div>
        <div id="chat-panel-muro" class="flex-1 flex flex-col min-h-0">
        <div id="chat-vaciar-box" class="hidden px-5 py-3 bg-navidad-50 border-b border-navidad-100">
          <p class="text-xs font-bold text-navidad-700 mb-2">Se borrarán todos los mensajes para todos. Escribe tu contraseña de administrador:</p>
          <div class="flex gap-2">
            <input id="chat-vaciar-clave" type="password" autocomplete="current-password" placeholder="Contraseña"
              class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-navidad-100 bg-white text-sm focus:outline-none focus:border-navidad-500" />
            <button onclick="confirmarVaciarChat()" class="px-3 py-2 rounded-xl bg-navidad-600 text-white text-xs font-bold cursor-pointer">Vaciar</button>
            <button onclick="ocultarVaciarChat()" class="px-3 py-2 rounded-xl bg-white text-slate-600 text-xs font-bold border border-hielo-200 cursor-pointer">Cancelar</button>
          </div>
        </div>
        <div id="chat-fijados" class="hidden px-4 py-3 bg-estrella-100 border-b border-estrella-400/40 space-y-2 max-h-40 overflow-y-auto"></div>
        <div id="chat-lista" class="flex-1 overflow-y-auto px-4 py-4 space-y-2"></div>
        <form id="chat-form" onsubmit="event.preventDefault(); enviarMensajeChat();" class="flex items-end gap-2 px-3 py-3 bg-white border-t border-hielo-200">
          <button id="chat-btn-urgente" type="button" onclick="alternarUrgenteChat()" title="Marcar como aviso urgente (suena y vibra en todos los móviles)"
            class="hidden p-3 rounded-2xl border-2 border-hielo-200 bg-white text-slate-400 cursor-pointer transition-all">
            <i data-lucide="siren" class="w-5 h-5"></i>
          </button>
          <textarea id="chat-texto" rows="1" maxlength="${CHAT_MAX_TEXTO}" placeholder="Escribe un mensaje…"
            class="flex-1 min-w-0 resize-none px-4 py-2.5 rounded-2xl border-2 border-hielo-200 bg-hielo-50 text-sm text-codegra-900 focus:outline-none focus:border-codegra-500 max-h-32"></textarea>
          <button id="chat-btn-enviar" type="submit" title="Enviar"
            class="p-3 rounded-2xl bg-navidad-600 hover:bg-navidad-700 text-white shadow-soft active:scale-95 transition-all cursor-pointer disabled:opacity-50">
            <i data-lucide="send" class="w-5 h-5"></i>
          </button>
        </form>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const ta = modal.querySelector('#chat-texto');
    ta.addEventListener('input', () => {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 128) + 'px';
    });
    // En el ordenador, Intro envía y Mayúsculas+Intro hace salto de línea
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 768px)').matches) {
        e.preventDefault();
        enviarMensajeChat();
      }
    });
    refreshIcons();
  }
  document.getElementById('chat-btn-vaciar')?.classList.toggle('hidden', !esAdminChat_());
  document.getElementById('chat-btn-urgente')?.classList.toggle('hidden', !esAdminChat_());
  CHAT.urgente = false;
  pintarBotonUrgente_();
  ocultarVaciarChat();
  modal.classList.remove('hidden');
  CHAT.abierto = true;
  marcarChatLeido_();
  actualizarBadgeChat();
  pintarMensajesChat(true);
  programarChat_(0);
}

function cerrarChat() {
  const modal = document.getElementById('modal-chat');
  if (modal) modal.classList.add('hidden');
  if (typeof TURNOS !== 'undefined') clearTimeout(TURNOS.timer);
  if (!CHAT.abierto) return;
  CHAT.abierto = false;
  marcarChatLeido_();
  actualizarBadgeChat();
  if (CHAT.activo) programarChat_(CHAT_ESPERA_CERRADO);
}

function textoFechaChat_(d) {
  const hoy = new Date();
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();
  if (mismoDia(d, hoy)) return 'Hoy';
  if (mismoDia(d, ayer)) return 'Ayer';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

function alternarUrgenteChat() {
  CHAT.urgente = !CHAT.urgente;
  pintarBotonUrgente_();
  if (CHAT.urgente) showToast('El próximo mensaje será URGENTE: sonará y vibrará en todos los móviles', 'warning');
}

function pintarBotonUrgente_() {
  const b = document.getElementById('chat-btn-urgente');
  if (!b) return;
  b.className = 'p-3 rounded-2xl border-2 cursor-pointer transition-all ' +
    (CHAT.urgente ? 'border-navidad-600 bg-navidad-600 text-white' : 'border-hielo-200 bg-white text-slate-400') +
    (esAdminChat_() ? '' : ' hidden');
  const ta = document.getElementById('chat-texto');
  if (ta) ta.placeholder = CHAT.urgente ? '🚨 Aviso URGENTE para todos…' : 'Escribe un mensaje…';
}

function pintarFijadosChat_() {
  const box = document.getElementById('chat-fijados');
  if (!box) return;
  box.classList.toggle('hidden', !CHAT.fijados.length);
  box.innerHTML = CHAT.fijados.map(m => `
    <div class="flex items-start gap-2">
      <span class="text-base leading-5">${m.urgente ? '🚨' : '📌'}</span>
      <div class="flex-1 min-w-0">
        <p class="text-sm font-bold text-codegra-900 whitespace-pre-wrap break-words">${escapeHtml(m.texto)}</p>
        <p class="text-[10px] text-slate-600">${escapeHtml(m.nombre)} · ${new Date(m.id).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
      </div>
      ${esAdminChat_() ? `<button onclick="fijarMensajeChat(${Number(m.id)}, false)" title="Quitar aviso fijado" class="p-1 rounded-lg text-slate-500 hover:text-navidad-600 cursor-pointer"><i data-lucide="pin-off" class="w-4 h-4"></i></button>` : ''}
    </div>`).join('');
}

function pintarMensajesChat(alFinal) {
  const lista = document.getElementById('chat-lista');
  if (!lista || !CHAT.abierto) return;
  pintarFijadosChat_();
  const pegadoAbajo = alFinal || (lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80);

  if (!CHAT.mensajes.length) {
    lista.innerHTML = `
      <div class="h-full flex flex-col items-center justify-center text-center text-slate-500 px-6">
        <i data-lucide="${CHAT.ultimo === null ? 'loader-2' : 'message-circle'}" class="w-10 h-10 mb-3 text-codegra-400 ${CHAT.ultimo === null ? 'animate-spin' : ''}"></i>
        <p class="text-sm font-bold text-codegra-900">${CHAT.ultimo === null ? 'Cargando mensajes…' : 'Todavía no hay mensajes'}</p>
        ${CHAT.ultimo === null ? '' : '<p class="text-xs mt-1">Escribe el primero: lo verá todo el equipo.</p>'}
      </div>`;
    refreshIcons();
    return;
  }

  let html = '';
  let diaPrevio = '';
  let autorPrevio = '';
  CHAT.mensajes.forEach((m) => {
    const d = new Date(m.id);
    const dia = d.toDateString();
    if (dia !== diaPrevio) {
      html += `<div class="flex justify-center py-2"><span class="px-3 py-1 rounded-full bg-white border border-hielo-200 text-[11px] font-bold text-slate-500 capitalize">${escapeHtml(textoFechaChat_(d))}</span></div>`;
      diaPrevio = dia;
      autorPrevio = '';
    }
    const mio = m.u === APP.user?.u;
    const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const mostrarNombre = !mio && m.u !== autorPrevio;
    autorPrevio = m.u;
    const yaFijado = CHAT.fijados.some(x => x.id === m.id);
    const fijar = esAdminChat_() && !yaFijado
      ? `<button onclick="fijarMensajeChat(${Number(m.id)}, true)" title="Fijar arriba como aviso" class="p-1 rounded-lg text-slate-400 hover:text-estrella-600 cursor-pointer"><i data-lucide="pin" class="w-3.5 h-3.5"></i></button>`
      : '';
    const borrar = puedeBorrarMensaje_(m)
      ? `<button onclick="borrarMensajeChat(${Number(m.id)})" title="Borrar mensaje" class="p-1 rounded-lg text-slate-400 hover:text-navidad-600 cursor-pointer"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>`
      : '';
    const acciones = m.pendiente ? '' : `<div class="flex flex-col">${fijar}${borrar}</div>`;
    const colorBurbuja = m.urgente
      ? 'bg-navidad-600 text-white ' + (mio ? 'rounded-br-md' : 'rounded-bl-md')
      : (mio ? 'bg-codegra-800 text-white rounded-br-md' : 'bg-white text-codegra-900 rounded-bl-md');
    html += `
      <div class="flex ${mio ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[82%] flex items-end gap-1 ${mio ? 'flex-row-reverse' : ''}">
          <div class="px-3.5 py-2 rounded-2xl shadow-soft ${colorBurbuja} ${m.pendiente ? 'opacity-60' : ''}">
            ${m.urgente ? `<p class="text-[11px] font-bold uppercase tracking-wider text-navidad-100 mb-0.5">🚨 Urgente${mio ? '' : ' · ' + escapeHtml(m.nombre)}</p>` : ''}
            ${mostrarNombre && !m.urgente ? `<p class="text-[11px] font-bold text-navidad-600 mb-0.5">${escapeHtml(m.nombre)}</p>` : ''}
            <p class="text-sm whitespace-pre-wrap break-words">${escapeHtml(m.texto)}</p>
            <p class="text-[10px] mt-1 text-right ${mio || m.urgente ? 'text-codegra-200' : 'text-slate-400'}">${m.pendiente ? 'Enviando…' : hora}</p>
          </div>
          ${acciones}
        </div>
      </div>`;
  });
  lista.innerHTML = html;
  refreshIcons();
  if (pegadoAbajo) lista.scrollTop = lista.scrollHeight;
}
/* ---------- FIN BLOQUE: Ventana del chat ---------- */

/* ---------- INICIO BLOQUE: Enviar, borrar y vaciar ---------- */
async function enviarMensajeChat() {
  const ta = document.getElementById('chat-texto');
  const btn = document.getElementById('chat-btn-enviar');
  if (!ta || CHAT.enviando) return;
  const texto = ta.value.trim().slice(0, CHAT_MAX_TEXTO);
  if (!texto) return;
  if (navigator.onLine === false) {
    showToast('Sin conexión: el mensaje no se ha enviado. Inténtalo cuando vuelva la red.', 'error');
    return;
  }
  CHAT.enviando = true;
  if (btn) btn.disabled = true;
  ta.value = '';
  ta.style.height = 'auto';
  const urgente = CHAT.urgente && esAdminChat_();
  if (urgente && !confirm('¿Enviar como AVISO URGENTE? Sonará y vibrará en los móviles de todo el equipo.')) {
    ta.value = texto;
    CHAT.enviando = false;
    if (btn) btn.disabled = false;
    return;
  }
  const provisional = { id: Date.now(), u: APP.user.u, nombre: APP.user.nombre || APP.user.u, texto, urgente, pendiente: true };
  CHAT.mensajes.push(provisional);
  pintarMensajesChat(true);
  try {
    const m = await apiCall('chatEnviar', texto, urgente);
    CHAT.urgente = false;
    pintarBotonUrgente_();
    CHAT.mensajes = CHAT.mensajes.filter(x => x !== provisional);
    if (m && m.id && !CHAT.mensajes.some(x => x.id === m.id)) CHAT.mensajes.push(m);
    CHAT.ultimo = null; // la próxima consulta trae la lista completa y ordenada
    marcarChatLeido_();
    pintarMensajesChat(true);
    programarChat_(800);
  } catch (e) {
    CHAT.mensajes = CHAT.mensajes.filter(x => x !== provisional);
    pintarMensajesChat();
    if (!ta.value) ta.value = texto; // se devuelve el texto para no perderlo
    showToast('No se pudo enviar el mensaje: ' + (e.message || 'error de conexión'), 'error');
  } finally {
    CHAT.enviando = false;
    if (btn) btn.disabled = false;
  }
}

async function fijarMensajeChat(id, fijar) {
  if (!esAdminChat_()) return;
  try {
    const r = await apiCall('chatFijar', id, fijar);
    CHAT.fijados = r?.fijados || CHAT.fijados;
    CHAT.ultimo = null;
    pintarMensajesChat();
    programarChat_(500);
    showToast(fijar ? 'Aviso fijado arriba del chat para todos' : 'Aviso quitado', 'success');
  } catch (e) {
    showToast('No se pudo cambiar el aviso: ' + (e.message || 'error de conexión'), 'error');
  }
}

async function borrarMensajeChat(id) {
  const m = CHAT.mensajes.find(x => x.id === id);
  if (!m || !puedeBorrarMensaje_(m)) return;
  if (!confirm('¿Borrar este mensaje para todos?')) return;
  try {
    await apiCall('chatBorrar', id);
    CHAT.mensajes = CHAT.mensajes.filter(x => x.id !== id);
    CHAT.ultimo = null;
    pintarMensajesChat();
    programarChat_(500);
  } catch (e) {
    showToast('No se pudo borrar: ' + (e.message || 'error de conexión'), 'error');
  }
}

function mostrarVaciarChat() {
  if (typeof cambiarPestanaChat === 'function') cambiarPestanaChat('muro');
  document.getElementById('chat-vaciar-box')?.classList.remove('hidden');
  document.getElementById('chat-vaciar-clave')?.focus();
}
function ocultarVaciarChat() {
  const box = document.getElementById('chat-vaciar-box');
  if (box) box.classList.add('hidden');
  const c = document.getElementById('chat-vaciar-clave');
  if (c) c.value = '';
}

async function confirmarVaciarChat() {
  const c = document.getElementById('chat-vaciar-clave');
  const clave = c ? c.value : '';
  if (!clave) return showToast('Escribe tu contraseña de administrador', 'error');
  try {
    const r = await apiCall('chatVaciar', clave);
    ocultarVaciarChat();
    CHAT.mensajes = [];
    CHAT.ultimo = null;
    pintarMensajesChat();
    programarChat_(500);
    showToast(`Chat vaciado (${r?.borrados || 0} mensajes borrados)`, 'success');
  } catch (e) {
    if (c) c.value = '';
    showToast(e.message || 'No se pudo vaciar el chat', 'error');
  }
}
/* ---------- FIN BLOQUE: Enviar, borrar y vaciar ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/chat.js
 * ===================================================================== */
