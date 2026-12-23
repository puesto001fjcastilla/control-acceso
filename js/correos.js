/* =====================================================================
 * INICIO MÓDULO: js/correos.js
 * INVITACIONES, TARJETAS QR, 1er CORREO (QR) Y 2º CORREO (FOTOS)
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Vista Previa de Tarjeta QR ---------- */
let QR_TARJETA_PEDIDA = null; // evita que una tarjeta lenta tape a la última pulsada

async function verTarjetaQR(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam) return;
  const img = document.getElementById('qr-card-img');
  const dl = document.getElementById('qr-card-download');
  const cargando = document.getElementById('qr-card-loading');

  // 1) Abrimos la ventana AL INSTANTE con "Generando..."
  QR_TARJETA_PEDIDA = id;
  if (img) { img.classList.add('hidden'); img.removeAttribute('src'); }
  if (dl) dl.classList.add('pointer-events-none', 'opacity-50');
  cargando?.classList.remove('hidden');
  document.getElementById('modal-qr-preview')?.classList.remove('hidden');
  refreshIcons();

  // 2) Generamos la tarjeta (al instante si ya estaba hecha)
  try {
    const { dataUrl } = await generarTarjetaInvitacionBase64(fam);
    if (QR_TARJETA_PEDIDA !== id) return;
    if (img) { img.src = dataUrl; img.classList.remove('hidden'); }
    if (dl) {
      dl.href = dataUrl;
      dl.download = `tarjeta_qr_${fam.id}_${fam.num || 'codegra'}.png`;
      dl.classList.remove('pointer-events-none', 'opacity-50');
    }
  } catch (e) {
    cerrarModal('modal-qr-preview');
    showToast(e.message, 'error');
  } finally {
    if (QR_TARJETA_PEDIDA === id) cargando?.classList.add('hidden');
  }
}
/* ---------- FIN BLOQUE: Vista Previa de Tarjeta QR ---------- */

/* ---------- INICIO BLOQUE: Configuración de Remitente y Cuota ---------- */
async function cargarEstadoCorreo() {
  try {
    const c = await apiCall('estadoCorreo');
    APP.correoCfg = c;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('cfg-remitente', c.remitente || '');
    setVal('cfg-nombre', c.nombre || '');
    setVal('cfg-responder', c.responder || '');
    pintarInterruptorConfirmar();
    const badge = document.getElementById('correo-cuota-badge');
    if (badge) badge.textContent = `Cuota: ${c.cuota} hoy`;
    if (c.sent) Object.assign(APP.estado.sent, c.sent);
    if (!APP.estado.sentFotos) APP.estado.sentFotos = {};
    if (c.sentFotos) Object.assign(APP.estado.sentFotos, c.sentFotos);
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
      responder: (document.getElementById('cfg-responder')?.value || '').trim(),
      confirmar: APP.correoCfg?.confirmar !== false
    };
    const c = await apiCall('guardarRemitente', payload);
    APP.correoCfg = c;
    showToast('Remitente @codegra.es guardado', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

/* Interruptor: botón «He recibido mi invitación» en el correo (se guarda al momento) */
function pintarInterruptorConfirmar() {
  const chk = document.getElementById('cfg-confirmar');
  if (!chk) return;
  const activo = APP.correoCfg?.confirmar !== false;
  chk.checked = activo;
  const txt = document.getElementById('cfg-confirmar-estado');
  if (txt) {
    txt.textContent = activo ? 'Activado: el correo lleva el botón' : 'Desactivado: el correo sale sin el botón';
    txt.className = 'block text-[11px] font-bold ' + (activo ? 'text-elfo-700' : 'text-slate-500');
  }
}

async function cambiarConfirmacion(chk) {
  const antes = APP.correoCfg?.confirmar !== false;
  chk.disabled = true;
  try {
    const c = await apiCall('guardarRemitente', {
      remitente: APP.correoCfg?.remitente || (document.getElementById('cfg-remitente')?.value || '').trim(),
      nombre: APP.correoCfg?.nombre ?? (document.getElementById('cfg-nombre')?.value || '').trim(),
      responder: APP.correoCfg?.responder ?? (document.getElementById('cfg-responder')?.value || '').trim(),
      confirmar: chk.checked
    });
    if (c.confirmar === undefined) throw new Error('Falta actualizar Correo.gs en el servidor (Nueva versión)');
    APP.correoCfg = Object.assign(APP.correoCfg || {}, c);
    showToast(chk.checked ? 'Los próximos correos llevarán el botón «He recibido mi invitación»' : 'Los próximos correos saldrán sin el botón de confirmación', 'success');
  } catch (e) {
    if (APP.correoCfg) APP.correoCfg.confirmar = antes;
    showToast(e.message, 'error');
  } finally {
    chk.disabled = false;
    pintarInterruptorConfirmar();
    renderListaCorreos();
  }
}
/* ---------- FIN BLOQUE: Configuración de Remitente y Cuota ---------- */

/* ---------- INICIO BLOQUE: Listado y Filtrado de Familias ---------- */
function renderListaCorreos() {
  const q = (document.getElementById('search-correos')?.value || '').trim();
  const cont = document.getElementById('lista-correos');
  if (!cont) return;

  const rebotes = APP.correoCfg?.rebotes || {};
  const confirmados = APP.correoCfg?.confirmados || {};
  pintarResumenSeguimiento();
  const filtradas = APP.familias.filter(f => {
    if (FILTRO_SEGUIMIENTO === 'rebotes' && !rebotes[f.id]) return false;
    if (FILTRO_SEGUIMIENTO === 'confirmados' && !confirmados[f.id]) return false;
    if (FILTRO_SEGUIMIENTO === 'sin_confirmar' && (confirmados[f.id] || !APP.estado.sent?.[f.id] || rebotes[f.id])) return false;
    if (!q) return true;
    return familiaCoincide(f, q, [f.email, f.movil]);
  });

  APP.listaCorreosIds = filtradas.map(f => f.id);
  if (!APP.sentGracias && !APP._cargandoGracias && tienePermiso('correos') && typeof cargarGraciasEnviados === 'function') {
    APP._cargandoGracias = true;
    cargarGraciasEnviados().then(() => renderListaCorreos()).catch(() => {}).finally(() => { APP._cargandoGracias = false; });
  }
  cont.innerHTML = filtradas.map(f => {
    const enviado = APP.estado.sent?.[f.id];
    const enviadoFotos = APP.estado.sentFotos?.[f.id];
    const numFotos = Number(APP.estado.nfotos?.[f.id] || 0);
    const kids = f.kids || [];
    const puedeFotos = !!f.email && numFotos > 0;
    const vinoSinFoto = !!APP.estado.entradas?.[f.id] && numFotos === 0;
    const enviadoGracias = APP.sentGracias?.[f.id];

    return `
      <div onclick="abrirPerfilFamilia('${f.id}')" title="Ver datos completos" class="p-3.5 rounded-2xl border ${rebotes[f.id] ? 'border-navidad-200 bg-navidad-50 hover:border-navidad-500' : 'border-hielo-200 bg-white hover:border-codegra-400 hover:bg-hielo-50'} flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer active:scale-[0.995] transition-all">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
            <span class="text-sm font-bold text-codegra-900 truncate">${escapeHtml(nombreCompletoFam(f))}</span>
            ${numFotos > 0 ? `<span class="px-2 py-0.5 rounded-full bg-codegra-50 text-codegra-700 text-[10px] font-extrabold">📷 ${numFotos}</span>` : ''}
          </div>
          <p class="text-xs text-slate-600 truncate mt-0.5">
            ${f.email ? escapeHtml(f.email) : '<span class="text-navidad-600 font-semibold">Sin email</span>'}
            ${kids.length ? ` · 🎄 ${escapeHtml(kids.join(', '))}` : ''}
          </p>
          <div class="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
            ${enviado ? `<p class="text-[11px] text-elfo-600 font-bold">✓ Invitación: ${escapeHtml(enviado)}</p>` : ''}
            ${confirmados[f.id] ? `<p class="text-[11px] text-elfo-700 font-extrabold">✔ Confirmada: ${escapeHtml(confirmados[f.id])}</p>` : ''}
            ${rebotes[f.id] ? `<p class="text-[11px] text-navidad-700 font-extrabold">❌ No le ha llegado: ${escapeHtml(rebotes[f.id].motivo)}</p>` : ''}
            ${enviadoFotos ? `<p class="text-[11px] text-codegra-700 font-bold">✓ Fotos: ${escapeHtml(enviadoFotos)}</p>` : ''}
            ${enviadoFotos && typeof tieneFotosNuevas === 'function' && tieneFotosNuevas(f.id) ? `<p class="text-[11px] text-amber-700 font-extrabold">📸 Tiene fotos nuevas sin enviar</p>` : ''}
            ${problemaEmail(f.email) ? `<p class="text-[11px] text-navidad-700 font-extrabold">⚠️ Email mal escrito: ${escapeHtml(problemaEmail(f.email).texto)}</p>` : ''}
            ${enviadoGracias ? `<p class="text-[11px] text-elfo-700 font-bold">✓ Agradecimiento: ${escapeHtml(enviadoGracias)}</p>` : ''}
            ${APP.codigosDudosos?.[f.id] ? `<p class="text-[11px] text-navidad-700 font-extrabold">⚠️ Revisa sus fotos: ${escapeHtml(APP.codigosDudosos[f.id])}</p>` : ''}
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0" onclick="event.stopPropagation()">
          <button onclick="verTarjetaQR('${f.id}')" class="p-2.5 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver Tarjeta QR">
            <i data-lucide="eye" class="w-4 h-4"></i>
          </button>
          <button ${!f.email ? 'disabled' : ''} onclick="enviarInvitacionFamilia('${f.id}')"
            class="px-3 py-2.5 rounded-xl ${f.email ? 'bg-navidad-600 hover:bg-navidad-700 text-white cursor-pointer' : 'bg-hielo-100 text-slate-400 cursor-not-allowed'} text-xs font-bold flex items-center gap-1.5 transition-all"
            title="Enviar 1er correo (Invitación con QR)">
            <i data-lucide="send" class="w-3.5 h-3.5"></i> ${enviado ? 'Reenviar QR' : 'Enviar QR'}
          </button>
          ${vinoSinFoto && f.email ? `
          <button onclick="enviarGraciasFamilia('${f.id}')"
            class="px-3 py-2.5 rounded-xl bg-elfo-600 hover:bg-elfo-700 text-white cursor-pointer text-xs font-bold flex items-center gap-1.5 transition-all"
            title="Vino sin foto: enviar el correo de agradecimiento con la encuesta">
            <i data-lucide="message-square-heart" class="w-3.5 h-3.5"></i> ${enviadoGracias ? 'Reenviar gracias' : 'Enviar gracias'}
          </button>` : `
          <button ${!puedeFotos ? 'disabled' : ''} onclick="enviarFotosFamilia('${f.id}')"
            class="px-3 py-2.5 rounded-xl ${puedeFotos ? 'bg-codegra-800 hover:bg-codegra-900 text-white cursor-pointer' : 'bg-hielo-100 text-slate-400 cursor-not-allowed'} text-xs font-bold flex items-center gap-1.5 transition-all"
            title="${numFotos > 0 ? 'Enviar 2º correo con sus fotos' : 'Aún no tiene fotos guardadas'}">
            <i data-lucide="image" class="w-3.5 h-3.5"></i> ${enviadoFotos ? 'Reenviar fotos' : 'Enviar fotos'}
          </button>`}
        </div>
      </div>`;
  }).join('');
  if (typeof actualizarBotonesMasivos === 'function') actualizarBotonesMasivos();
  refreshIcons();
}

/* Resumen de seguimiento: rebotes y confirmaciones (con filtro al pulsar) */
let FILTRO_SEGUIMIENTO = 'todos';

function filtrarSeguimiento(cual) {
  FILTRO_SEGUIMIENTO = FILTRO_SEGUIMIENTO === cual ? 'todos' : cual;
  renderListaCorreos();
}

function pintarResumenSeguimiento() {
  const box = document.getElementById('correos-seguimiento');
  if (!box) return;
  const rebotes = APP.correoCfg?.rebotes || {};
  const confirmados = APP.correoCfg?.confirmados || {};
  const ids = new Set(APP.familias.map(f => f.id));
  const nReb = Object.keys(rebotes).filter(id => ids.has(id)).length;
  const nConf = Object.keys(confirmados).filter(id => ids.has(id)).length;
  const nEnv = APP.familias.filter(f => APP.estado.sent?.[f.id]).length;
  const nSin = APP.familias.filter(f => APP.estado.sent?.[f.id] && !confirmados[f.id] && !rebotes[f.id]).length;
  const chip = (cual, txt, clases) => `<button type="button" onclick="filtrarSeguimiento('${cual}')"
      class="px-3 py-1.5 rounded-full text-[11px] font-extrabold border cursor-pointer ${clases} ${FILTRO_SEGUIMIENTO === cual ? 'ring-2 ring-offset-1 ring-codegra-500' : ''}">${txt}</button>`;
  box.innerHTML = `
    <div class="flex flex-wrap items-center gap-2">
      ${chip('rebotes', `❌ No les ha llegado: ${nReb}`, nReb ? 'bg-navidad-50 text-navidad-700 border-navidad-200' : 'bg-white text-slate-500 border-hielo-200')}
      ${APP.correoCfg?.confirmar === false && !nConf ? '' : `
      ${chip('confirmados', `✔ Confirmadas: ${nConf} de ${nEnv}`, 'bg-elfo-50 text-elfo-700 border-elfo-100')}
      ${chip('sin_confirmar', `⏳ Enviadas sin confirmar: ${nSin}`, 'bg-white text-codegra-800 border-hielo-200')}`}
      ${esAdmin() ? `<button type="button" onclick="seguimientoACero(this)" title="Solo administrador: borra las marcas de enviado, confirmado y rebote (para limpiar pruebas)" class="ml-auto px-3 py-1.5 rounded-xl bg-white hover:bg-navidad-50 border border-navidad-200 text-navidad-700 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
        <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Poner a 0
      </button>` : ''}
      <button type="button" onclick="revisarQrEnviados(this)" title="Comprueba que cada QR ya enviado sigue abriendo la ficha de quien lo recibió" class="px-3 py-1.5 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
        <i data-lucide="shield-check" class="w-3.5 h-3.5"></i> Revisar QR enviados
      </button>
      <button type="button" onclick="comprobarRebotesAhora(this)" class="${esAdmin() ? '' : 'ml-auto '} px-3 py-1.5 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Comprobar rebotes
      </button>
    </div>
    ${pintarMovilesPendientes_()}
    ${FILTRO_SEGUIMIENTO !== 'todos' ? `<p class="text-[11px] text-slate-500 mt-1.5">Mostrando solo un grupo. <button type="button" onclick="filtrarSeguimiento('${FILTRO_SEGUIMIENTO}')" class="font-bold text-codegra-700 underline cursor-pointer">Ver todos</button></p>` : ''}
    ${APP.correoCfg?.errorRebotes ? `<p class="text-[11px] text-amber-700 mt-1.5">No se pudieron revisar los rebotes: ${escapeHtml(APP.correoCfg.errorRebotes)}</p>` : ''}`;
}

/** Línea con los móviles del puesto de fotos que aún tienen fotos sin subir. */
function pintarMovilesPendientes_() {
  const info = APP.estado?.pendientesFotos;
  if (!info || typeof movilesConFotosPendientes !== 'function') return '';
  const l = movilesConFotosPendientes();
  if (!Object.keys(info).length) return '';
  if (!l.length) return `<p class="text-[11px] font-bold text-elfo-700 mt-1.5">✓ Todos los móviles de fotos han subido sus fotos.</p>`;
  return `<div class="mt-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 font-semibold">
    ⏳ <b>Fotos aún sin subir:</b> ${l.map(x => `${escapeHtml(x.nombre)} · ${x.n} foto(s) <span class="text-amber-700">(hace ${x.min < 1 ? '<1' : x.min} min${x.min > 10 ? ', ¿apagado?' : ''})</span>`).join(' · ')}
    <br>Espera a que lleguen a 0 antes de enviar las fotos por correo.</div>`;
}

async function seguimientoACero(btn) {
  if (!esAdmin()) return showToast('Solo el administrador puede hacerlo', 'error');
  const nEnv = Object.keys(APP.estado.sent || {}).length;
  const r = prompt(
    `Vas a poner a 0 el seguimiento de TODAS las familias:\n\n` +
    `• Se quitan las marcas «invitación enviada» (${nEnv}), «confirmada» y «no le ha llegado».\n` +
    `• No se borra el censo, ni los QR, ni las entradas, ni las fotos.\n` +
    `• Después, el envío masivo volverá a contar a todas como pendientes.\n\n` +
    `Úsalo solo para limpiar pruebas. Para confirmar, escribe CERO:`);
  if (r === null) return;
  if (r.trim().toUpperCase() !== 'CERO') return showToast('No se ha borrado nada (no escribiste CERO)', 'info');
  if (btn) btn.disabled = true;
  try {
    const res = await apiCall('seguimientoACero');
    APP.estado.sent = {};
    if (APP.correoCfg) { APP.correoCfg.sent = {}; APP.correoCfg.rebotes = {}; APP.correoCfg.confirmados = {}; }
    FILTRO_SEGUIMIENTO = 'todos';
    renderListaCorreos();
    if (typeof actualizarBotonesMasivos === 'function') actualizarBotonesMasivos();
    showToast(`Seguimiento a 0 (${res.borradas} marca(s) borradas)`, 'success');
  } catch (e) {
    showToast(/no permitida|desconocida/i.test(e.message || '') ? 'Falta actualizar el servidor (Nueva versión)' : e.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function comprobarRebotesAhora(btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await apiCall('comprobarRebotes');
    APP.correoCfg = Object.assign(APP.correoCfg || {}, r);
    renderListaCorreos();
    const n = Object.keys(r.rebotes || {}).length;
    showToast(n ? `${n} invitación(es) no han llegado. Corrige su email y reenvía.` : 'Ningún correo ha rebotado', n ? 'warning' : 'success');
  } catch (e) {
    showToast(/no permitida/i.test(e.message || '') ? 'Falta actualizar el servidor (Nueva versión)' : e.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}
/** Revisa las invitaciones ya enviadas: si el código de un QR enviado es HOY de otra persona,
 *  ese QR abriría la ficha equivocada en la puerta. Muestra a quién hay que reenviar. */
async function revisarQrEnviados(btn) {
  if (btn) btn.disabled = true;
  const cuerpo = abrirVentanaOrg_('modal-revisar-qr', 'Revisar QR enviados', 'Que cada QR abra la ficha de quien lo recibió');
  cuerpo.innerHTML = filaEstado_('espera', 'Revisando…', 'Comparo cada invitación enviada con el censo de hoy.');
  refreshIcons();
  try {
    const r = await apiCall('revisarQrEnviados');
    const p = r.problemas || [];
    // También códigos repetidos en el censo
    const porId = {};
    APP.familias.forEach(f => { (porId[f.id] = porId[f.id] || []).push(f); });
    const repetidos = Object.entries(porId).filter(([, l]) => l.length > 1);
    if (!p.length && !repetidos.length) {
      cuerpo.innerHTML = filaEstado_('ok', '¡Todo correcto!', `He revisado ${r.revisados} invitación(es) enviada(s): cada QR abre la ficha de la persona que lo recibió.`);
    } else {
      cuerpo.innerHTML =
        `<p class="text-xs text-slate-600 px-1 pb-1">${p.length} QR enviado(s) abren hoy la ficha de otra persona. Reenvía el QR correcto a quien lo recibió.</p>` +
        p.map(x => {
          const ok = x.codigoCorrecto && APP.familias.some(f => f.id === x.codigoCorrecto && f.email);
          return filaEstado_('mal',
            `${escapeHtml(x.enviadoA || 'Sin nombre')} recibió el QR ${escapeHtml(x.codigo)}`,
            `Enviado el ${escapeHtml(x.fecha)}${x.email ? ' a ' + escapeHtml(x.email) : ''}. ` +
            (x.ahoraEs ? `Hoy ese código es de <b>${escapeHtml(x.ahoraEs)}</b>: en la puerta saldría su ficha.` : 'Ese código ya no existe en el censo.') +
            (x.codigoCorrecto ? ` Su código correcto es <b>${escapeHtml(x.codigoCorrecto)}</b>.` : ' No la encuentro en el censo actual.'),
            ok && tienePermiso('correos') ? botonOrg_('Reenviar QR correcto', `reenviarQrCorrecto_('${escapeHtml(x.codigoCorrecto)}', this)`, true) : '');
        }).join('') +
        repetidos.map(([id, l]) => filaEstado_('mal', `Código ${escapeHtml(id)} repetido`,
          `Lo tienen: ${l.map(f => escapeHtml(nombreCompletoFam(f))).join(', ')}. Vuelve a guardar el censo (el servidor les dará códigos distintos) y reenvía sus QR.`)).join('');
    }
  } catch (e) {
    cuerpo.innerHTML = filaEstado_('mal', 'No se pudo revisar',
      /no permitida/i.test(e.message || '') ? 'Falta actualizar el servidor: pega el Código.gs y el api.gs nuevos y haz «Nueva versión».' : escapeHtml(e.message));
  } finally {
    refreshIcons();
    if (btn) btn.disabled = false;
  }
}

async function reenviarQrCorrecto_(id, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  await enviarInvitacionFamilia(id);
  if (btn) btn.textContent = '✓ Reenviado';
}
/* ---------- FIN BLOQUE: Listado y Filtrado de Familias ---------- */

/* ---------- INICIO BLOQUE: 1er Correo — Envío Individual y de Prueba ---------- */
/** Dirección de la página «He recibido mi invitación» (está en esta misma web). */
function urlConfirmacion() {
  return new URL('confirmar.html', location.href.split('#')[0].split('?')[0]).href;
}

async function enviarInvitacionFamilia(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam || !fam.email) return;
  if (typeof emailBloqueado_ === 'function' && emailBloqueado_(fam)) return;

  showToast(`Generando tarjeta QR y enviando a ${fam.email}...`, 'info');
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(fam);
    const asunto = (document.getElementById('mail-asunto')?.value || '').trim();
    const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
    const r = await apiCall('enviarCodegra', { id: fam.id, to: fam.email, asunto, cuerpo, png: base64, prueba: false, urlConfirmar: urlConfirmacion() });
    APP.estado.sent[fam.id] = r.fecha;
    if (APP.correoCfg?.rebotes) delete APP.correoCfg.rebotes[fam.id];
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
    await apiCall('enviarCodegra', { id: famEjemplo.id, to: destino.trim(), asunto, cuerpo, png: base64, prueba: true, urlConfirmar: urlConfirmacion() });
    showToast(`Correo de prueba enviado a ${destino}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
/* ---------- FIN BLOQUE: 1er Correo — Envío Individual y de Prueba ---------- */

/* ---------- INICIO BLOQUE: 2º Correo — Envío de Fotos del Evento ---------- */
async function enviarFotosFamilia(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam || !fam.email) return;
  if (typeof emailBloqueado_ === 'function' && emailBloqueado_(fam)) return;

  const duda = APP.codigosDudosos?.[fam.id];
  if (duda && !confirm(`⚠️ ${fam.id} ${nombreCompletoFam(fam)}: ${duda}.\n\nSus fotos podrían ser de otra familia. ¿Has revisado sus fotos en su ficha y son suyas?\n\nAceptar = enviar · Cancelar = no enviar`)) return;
  if (APP.estado.sentFotos?.[fam.id] && !tieneFotosNuevas(fam.id) &&
      !confirm(`${nombreCompletoFam(fam)} ya recibió sus fotos (${APP.estado.sentFotos[fam.id]}). ¿Enviárselas otra vez?`)) return;
  showToast(`Enviando fotos de ${nombreCompletoFam(fam)} a ${fam.email}...`, 'info');
  try {
    const r = await apiCall('enviarFotosColegiado', { id: fam.id, to: fam.email, prueba: false });
    if (!APP.estado.sentFotos) APP.estado.sentFotos = {};
    APP.estado.sentFotos[fam.id] = r.fecha;
    if (typeof apuntarFotosEnviadas === 'function') apuntarFotosEnviadas(fam.id, r.totalFotos);
    renderListaCorreos();
    showToast(`Enviadas ${r.totalFotos} foto(s) a ${fam.email}${r.correos > 1 ? ` en ${r.correos} correos` : ''}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
/* ---------- FIN BLOQUE: 2º Correo — Envío de Fotos del Evento ---------- */

/* =====================================================================
 * FIN MÓDULO: js/correos.js
 * ===================================================================== */
