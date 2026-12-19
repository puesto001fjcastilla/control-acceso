/* =====================================================================
 * INICIO ARCHIVO: js/chat.js
 * CHAT INTERNO: MURO COMÚN ENTRE LOS USUARIOS DE LA APP
 *  - Todos los usuarios con sesión ven y escriben en el mismo muro.
 *  - Cada uno puede borrar sus mensajes; el administrador, cualquiera,
 *    y además puede vaciar el chat entero (con su contraseña).
 *  - Con el chat abierto se buscan mensajes nuevos cada 5 segundos;
 *    cerrado, cada 25 segundos (solo para el aviso con el número rojo).
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Estado del chat ---------- */
const CHAT_MAX_TEXTO = 500;
const CHAT = {
  mensajes: [],
  ultimo: null,     // id del último mensaje recibido (para preguntar solo si hay cambios)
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
function puedeBorrarMensaje_(m) {
  return !!APP.user && (m.u === APP.user.u || APP.user.rol === 'admin' || APP.user.rol === 'superadmin');
}
/* ---------- FIN BLOQUE: Estado del chat ---------- */

/* ---------- INICIO BLOQUE: Arranque, parada y consulta periódica ---------- */
function iniciarChat() {
  if (!APP.user) return;
  CHAT.activo = true;
  CHAT.mensajes = [];
  CHAT.ultimo = null;
  CHAT.avisado = ultimoLeidoChat_();
  actualizarBadgeChat();
  programarChat_(1500);
}

function detenerChat() {
  CHAT.activo = false;
  clearTimeout(CHAT.timer);
  CHAT.timer = null;
  CHAT.mensajes = [];
  CHAT.ultimo = null;
  cerrarChat();
  actualizarBadgeChat();
}

function programarChat_(ms) {
  clearTimeout(CHAT.timer);
  if (!CHAT.activo) return;
  CHAT.timer = setTimeout(async () => {
    await comprobarChat();
    programarChat_(CHAT.abierto ? 5000 : 25000);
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
    CHAT.ultimo = r.ultimo || 0;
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
  const nuevos = mensajesSinLeer_().filter(m => m.id > CHAT.avisado);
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
        <div id="chat-vaciar-box" class="hidden px-5 py-3 bg-navidad-50 border-b border-navidad-100">
          <p class="text-xs font-bold text-navidad-700 mb-2">Se borrarán todos los mensajes para todos. Escribe tu contraseña de administrador:</p>
          <div class="flex gap-2">
            <input id="chat-vaciar-clave" type="password" autocomplete="current-password" placeholder="Contraseña"
              class="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-navidad-100 bg-white text-sm focus:outline-none focus:border-navidad-500" />
            <button onclick="confirmarVaciarChat()" class="px-3 py-2 rounded-xl bg-navidad-600 text-white text-xs font-bold cursor-pointer">Vaciar</button>
            <button onclick="ocultarVaciarChat()" class="px-3 py-2 rounded-xl bg-white text-slate-600 text-xs font-bold border border-hielo-200 cursor-pointer">Cancelar</button>
          </div>
        </div>
        <div id="chat-lista" class="flex-1 overflow-y-auto px-4 py-4 space-y-2"></div>
        <form id="chat-form" onsubmit="event.preventDefault(); enviarMensajeChat();" class="flex items-end gap-2 px-3 py-3 bg-white border-t border-hielo-200">
          <textarea id="chat-texto" rows="1" maxlength="${CHAT_MAX_TEXTO}" placeholder="Escribe un mensaje…"
            class="flex-1 min-w-0 resize-none px-4 py-2.5 rounded-2xl border-2 border-hielo-200 bg-hielo-50 text-sm text-codegra-900 focus:outline-none focus:border-codegra-500 max-h-32"></textarea>
          <button id="chat-btn-enviar" type="submit" title="Enviar"
            class="p-3 rounded-2xl bg-navidad-600 hover:bg-navidad-700 text-white shadow-soft active:scale-95 transition-all cursor-pointer disabled:opacity-50">
            <i data-lucide="send" class="w-5 h-5"></i>
          </button>
        </form>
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
  const esAdminChat = APP.user.rol === 'admin' || APP.user.rol === 'superadmin';
  document.getElementById('chat-btn-vaciar')?.classList.toggle('hidden', !esAdminChat);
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
  if (!CHAT.abierto) return;
  CHAT.abierto = false;
  marcarChatLeido_();
  actualizarBadgeChat();
  if (CHAT.activo) programarChat_(25000);
}

function textoFechaChat_(d) {
  const hoy = new Date();
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();
  if (mismoDia(d, hoy)) return 'Hoy';
  if (mismoDia(d, ayer)) return 'Ayer';
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
}

function pintarMensajesChat(alFinal) {
  const lista = document.getElementById('chat-lista');
  if (!lista || !CHAT.abierto) return;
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
    const borrar = puedeBorrarMensaje_(m)
      ? `<button onclick="borrarMensajeChat(${Number(m.id)})" title="Borrar mensaje" class="p-1 rounded-lg text-slate-400 hover:text-navidad-600 cursor-pointer"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>`
      : '';
    html += `
      <div class="flex ${mio ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[82%] flex items-end gap-1 ${mio ? 'flex-row-reverse' : ''}">
          <div class="px-3.5 py-2 rounded-2xl shadow-soft ${mio ? 'bg-codegra-800 text-white rounded-br-md' : 'bg-white text-codegra-900 rounded-bl-md'} ${m.pendiente ? 'opacity-60' : ''}">
            ${mostrarNombre ? `<p class="text-[11px] font-bold text-navidad-600 mb-0.5">${escapeHtml(m.nombre)}</p>` : ''}
            <p class="text-sm whitespace-pre-wrap break-words">${escapeHtml(m.texto)}</p>
            <p class="text-[10px] mt-1 text-right ${mio ? 'text-codegra-200' : 'text-slate-400'}">${m.pendiente ? 'Enviando…' : hora}</p>
          </div>
          ${m.pendiente ? '' : borrar}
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
  const provisional = { id: Date.now(), u: APP.user.u, nombre: APP.user.nombre || APP.user.u, texto, pendiente: true };
  CHAT.mensajes.push(provisional);
  pintarMensajesChat(true);
  try {
    const m = await apiCall('chatEnviar', texto);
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
