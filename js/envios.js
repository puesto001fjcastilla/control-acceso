/* =====================================================================
 * INICIO ARCHIVO: js/envios.js
 * ENVÍOS MASIVOS (invitaciones QR y fotos) Y AVISO DE BORRADO DE FOTOS
 *  - Siempre pide confirmación antes de enviar o borrar nada.
 *  - Envía de uno en uno, con pausa, y se puede detener en cualquier momento.
 *  - Se para solo si falla varias veces seguidas o se acaba la cuota de Gmail.
 * ===================================================================== */

/* ---------- INICIO BLOQUE 1: Estado del envío masivo ---------- */
const ENVIO_MASIVO = { activo: false, detener: false };
const PAUSA_ENTRE_CORREOS_MS = 1200;
const MAX_FALLOS_SEGUIDOS = 3;

window.addEventListener('beforeunload', (e) => {
  if (ENVIO_MASIVO.activo) { e.preventDefault(); e.returnValue = ''; }
});

/* Pantalla siempre encendida durante el envío: si el móvil se bloquea o se
 * cambia de app, el navegador congela la página y el envío se queda parado. */
let BLOQUEO_PANTALLA = null;
async function mantenerPantallaEncendida() {
  try {
    if (!ENVIO_MASIVO.activo || !('wakeLock' in navigator) || document.hidden) return;
    if (BLOQUEO_PANTALLA && !BLOQUEO_PANTALLA.released) return;
    BLOQUEO_PANTALLA = await navigator.wakeLock.request('screen');
  } catch (e) { /* el móvil no lo permite: se avisa en el panel */ }
}
function liberarPantalla() {
  try { if (BLOQUEO_PANTALLA) BLOQUEO_PANTALLA.release(); } catch (e) {}
  BLOQUEO_PANTALLA = null;
}
document.addEventListener('visibilitychange', () => {
  if (!ENVIO_MASIVO.activo) return;
  if (document.hidden) {
    ENVIO_MASIVO.salioDeLaApp = true;
  } else {
    mantenerPantallaEncendida();
    if (ENVIO_MASIVO.salioDeLaApp) {
      ENVIO_MASIVO.salioDeLaApp = false;
      showToast('Has vuelto: el envío sigue donde se quedó', 'info');
    }
  }
});

/** Si el email está mal escrito, avisa, ofrece abrir la ficha para corregirlo y devuelve true. */
function emailBloqueado_(fam) {
  const pe = problemaEmail(fam?.email);
  if (!pe) return false;
  if (confirm(`⚠️ No se envía: el email ${textoProblemaEmail(fam.email, pe)}\n\nAsí el correo no le llegaría.\n\n¿Abrir su ficha para corregirlo?`) &&
      typeof abrirModalFamilia === 'function' && tienePermiso('familias_editar')) abrirModalFamilia(fam.id);
  return true;
}

function cuotaCorreoRestante() {
  const c = APP.correoCfg?.cuota ?? APP.estado?.cuota;
  return typeof c === 'number' ? c : null;
}

function invitacionesPendientes(incluirEnviadas) {
  return APP.familias.filter(f => f.email && (incluirEnviadas || !APP.estado.sent?.[f.id]));
}

/* Cuántas fotos llevaba cada familia cuando se le enviaron (en este dispositivo).
   Si después se suben más, vuelve a salir como pendiente para enviarle las nuevas. */
const CLAVE_FOTOS_ENVIADAS_N = 'navidad2026_fotos_enviadas_n';
function fotosEnviadasN_() {
  try { return JSON.parse(localStorage.getItem(CLAVE_FOTOS_ENVIADAS_N) || '{}'); } catch (e) { return {}; }
}
function apuntarFotosEnviadas(id, n) {
  const m = fotosEnviadasN_();
  m[id] = Number(n || 0);
  try { localStorage.setItem(CLAVE_FOTOS_ENVIADAS_N, JSON.stringify(m)); } catch (e) {}
}
function tieneFotosNuevas(id) {
  const n = fotosEnviadasN_()[id];
  return typeof n === 'number' && Number(APP.estado.nfotos?.[id] || 0) > n;
}

function fotosPendientes(incluirEnviadas) {
  return APP.familias.filter(f =>
    f.email && Number(APP.estado.nfotos?.[f.id] || 0) > 0 &&
    (incluirEnviadas || !APP.estado.sentFotos?.[f.id] || tieneFotosNuevas(f.id)));
}

/** Móviles con fotos sin subir, según lo que cada uno ha avisado al servidor. */
function movilesConFotosPendientes() {
  const p = APP.estado?.pendientesFotos || {};
  return Object.entries(p).filter(([, v]) => Number(v.n) > 0).map(([u, v]) => ({
    u, nombre: v.nombre || u, n: Number(v.n), min: Math.max(0, Math.round((Date.now() - Number(v.ts || 0)) / 60000))
  }));
}
function textoMovilesPendientes_(l) {
  return l.map(x => `• ${x.nombre} (${x.u}): ${x.n} foto(s) sin subir · último aviso hace ${x.min < 1 ? 'menos de 1' : x.min} min${x.min > 10 ? ' (¿móvil apagado o sin cobertura?)' : ''}`).join('\n');
}

/* Antes de mandar fotos: códigos cuyo QR se envió a OTRA persona o repetidos en el censo.
   Sus fotos pueden ser de otra familia, así que no se envían solas: hay que revisarlas a mano. */
async function codigosDudososParaFotos() {
  const dudosos = {};
  const porId = {};
  APP.familias.forEach(f => { (porId[f.id] = porId[f.id] || []).push(f); });
  Object.entries(porId).forEach(([id, l]) => { if (l.length > 1) dudosos[id] = `código repetido (${l.map(nombreCompletoFam).join(' / ')})`; });
  let servidorAlDia = true;
  try {
    const r = await apiCall('revisarQrEnviados');
    (r.problemas || []).forEach(x => {
      dudosos[x.codigo] = `su QR se envió a ${x.enviadoA || 'otra persona'}${x.ahoraEs ? ', pero hoy el código es de ' + x.ahoraEs : ''}`;
    });
  } catch (e) {
    servidorAlDia = !/no permitida/i.test(e.message || '');
  }
  APP.codigosDudosos = dudosos;
  return { dudosos, servidorAlDia };
}

/** Actualiza el texto de los dos botones masivos con el nº de pendientes. */
function actualizarBotonesMasivos() {
  const bInv = document.getElementById('btn-masivo-invitaciones');
  const bFot = document.getElementById('btn-masivo-fotos');
  if (bInv) bInv.querySelector('span').textContent = `Enviar invitaciones pendientes (${invitacionesPendientes(false).length})`;
  if (bFot) bFot.querySelector('span').textContent = `Enviar fotos pendientes (${fotosPendientes(false).length})`;
  const bGr = document.getElementById('btn-masivo-gracias');
  if (bGr) bGr.querySelector('span').textContent = `Enviar agradecimiento a quien vino sin foto (${graciasPendientes(false).length})`;
}
/* ---------- FIN BLOQUE 1 ---------- */

/* ---------- INICIO BLOQUE 2: Panel de progreso ---------- */
function pintarPanelEnvio({ titulo, hechos, total, ok, fallos, actual, terminado, resumen }) {
  let panel = document.getElementById('panel-envio-masivo');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'panel-envio-masivo';
    panel.className = 'fixed inset-0 z-[75] bg-codegra-900/70 flex items-center justify-center p-4';
    document.body.appendChild(panel);
  }
  panel.classList.remove('hidden');
  const pct = total ? Math.round((hechos / total) * 100) : 0;
  panel.innerHTML = `
    <div class="bg-white w-full max-w-md rounded-3xl shadow-float p-6 space-y-4">
      <h3 class="font-festive text-lg font-bold text-codegra-800">${escapeHtml(titulo)}</h3>
      <div class="rounded-full bg-hielo-100 h-3 overflow-hidden">
        <div class="h-full bg-elfo-600 rounded-full transition-all" style="width:${pct}%"></div>
      </div>
      <p class="text-sm font-bold text-codegra-900">${hechos} de ${total} · ✓ ${ok} enviados${fallos ? ` · ⛔ ${fallos} con error` : ''}</p>
      ${actual && !terminado ? `<p class="text-xs text-slate-600">Enviando a: <strong>${escapeHtml(actual)}</strong></p>` : ''}
      ${!terminado ? `<p class="text-[11px] font-bold text-estrella-600 bg-estrella-100 rounded-xl px-3 py-2">⚠️ No cierres la app ni cambies a otra mientras envía: el envío se pausa. ${'wakeLock' in navigator ? 'La pantalla se mantiene encendida sola.' : 'Este navegador no puede mantener la pantalla encendida: toca la pantalla de vez en cuando o usa un ordenador.'}</p>` : ''}
      ${resumen ? `<div class="text-xs text-slate-700 bg-hielo-50 border border-hielo-200 rounded-2xl p-3 max-h-40 overflow-y-auto whitespace-pre-line">${escapeHtml(resumen)}</div>` : ''}
      <div class="flex justify-end">
        ${terminado
          ? `<button type="button" onclick="document.getElementById('panel-envio-masivo').classList.add('hidden')" class="px-4 py-2.5 rounded-xl bg-codegra-800 text-white text-xs font-bold cursor-pointer">Cerrar</button>`
          : `<button type="button" onclick="ENVIO_MASIVO.detener = true; this.disabled = true; this.textContent = 'Deteniendo...'" class="px-4 py-2.5 rounded-xl bg-navidad-600 text-white text-xs font-bold cursor-pointer">Detener</button>`}
      </div>
    </div>`;
}
/* ---------- FIN BLOQUE 2 ---------- */

/* ---------- INICIO BLOQUE 3: Motor común de envío ---------- */
async function ejecutarEnvioMasivo({ titulo, lista: listaOriginal, enviarUno, alTerminar }) {
  // Nunca se envía a un email con tildes, espacios o mal escrito: no llegaría
  const malos = listaOriginal.filter(f => problemaEmail(f.email));
  const lista = listaOriginal.filter(f => !problemaEmail(f.email));
  if (malos.length) {
    alert(`⚠️ ${malos.length} colegiado(s) tienen el email mal escrito y NO se les enviará hasta que lo corrijas en el censo:\n\n` +
      malos.slice(0, 12).map(f => `• ${f.id} ${nombreCompletoFam(f)}: ${textoProblemaEmail(f.email, problemaEmail(f.email))}`).join('\n') +
      (malos.length > 12 ? '\n…' : '') + '\n\nPulsa «Revisar» en el censo para corregirlos de uno en uno.');
    if (!lista.length) return;
  }
  ENVIO_MASIVO.activo = true;
  ENVIO_MASIVO.detener = false;
  ENVIO_MASIVO.salioDeLaApp = false;
  mantenerPantallaEncendida();
  let ok = 0, fallos = 0, seguidos = 0, hechos = 0;
  const errores = [];
  let motivoParada = '';

  try {
    for (const fam of lista) {
      if (ENVIO_MASIVO.detener) { motivoParada = 'Detenido por ti.'; break; }
      const cuota = cuotaCorreoRestante();
      if (cuota !== null && cuota <= 0) { motivoParada = 'Se ha agotado la cuota diaria de Gmail. Sigue mañana con los pendientes.'; break; }

      pintarPanelEnvio({ titulo, hechos, total: lista.length, ok, fallos, actual: `${nombreCompletoFam(fam)} (${fam.email})` });
      try {
        const r = await enviarUno(fam);
        ok++; seguidos = 0;
        // Una familia con muchas fotos puede recibir varios correos: cuentan todos para la cuota
        const gastados = Math.max(1, Number(r?.correos) || 1);
        if (APP.correoCfg && typeof APP.correoCfg.cuota === 'number') APP.correoCfg.cuota -= gastados;
      } catch (e) {
        fallos++; seguidos++;
        errores.push(`• ${nombreCompletoFam(fam)} (${fam.id}): ${e.message}`);
        if (seguidos >= MAX_FALLOS_SEGUIDOS) { motivoParada = `Parado tras ${MAX_FALLOS_SEGUIDOS} errores seguidos. Revisa la conexión o el servidor.`; hechos++; break; }
      }
      hechos++;
      if (hechos < lista.length) await new Promise(r => setTimeout(r, PAUSA_ENTRE_CORREOS_MS));
    }
  } finally {
    ENVIO_MASIVO.activo = false;
    liberarPantalla();
    renderListaCorreos();
    if (typeof alTerminar === 'function') alTerminar();
  }

  const pendientes = lista.length - hechos;
  const resumen = [
    motivoParada,
    pendientes > 0 ? `Quedan ${pendientes} sin enviar (seguirán como pendientes).` : '',
    errores.length ? `Errores:\n${errores.join('\n')}` : ''
  ].filter(Boolean).join('\n\n');
  pintarPanelEnvio({ titulo: titulo + (motivoParada ? ' · parado' : ' · terminado'), hechos, total: lista.length, ok, fallos, terminado: true, resumen: resumen || '¡Todo enviado correctamente!' });
  showToast(`${ok} correo(s) enviados${fallos ? `, ${fallos} con error` : ''}`, fallos ? 'warning' : 'success');
}
/* ---------- FIN BLOQUE 3 ---------- */

/* ---------- INICIO BLOQUE 4: Invitaciones con QR ---------- */
async function enviarInvitacionesMasivo() {
  if (ENVIO_MASIVO.activo) return showToast('Ya hay un envío en marcha', 'warning');
  if (!tienePermiso('correos')) return showToast('No tienes permiso para enviar correos', 'error');
  if (typeof pararEnvioPorCenso === 'function' && pararEnvioPorCenso()) return;

  const yaEnviadas = APP.familias.filter(f => f.email && APP.estado.sent?.[f.id]).length;
  let incluir = false;
  if (yaEnviadas > 0) {
    incluir = confirm(`${yaEnviadas} colegiado(s) ya tienen la invitación marcada como enviada.\n\n` +
      `Aceptar = enviar TAMBIÉN a esos (reenvío).\nCancelar = enviar SOLO a los pendientes.`);
  }
  const lista = invitacionesPendientes(incluir);
  const sinEmail = APP.familias.filter(f => !f.email).length;
  if (!lista.length) return showToast('No hay invitaciones pendientes de enviar', 'info');

  const asunto = (document.getElementById('mail-asunto')?.value || '').trim();
  const cuota = cuotaCorreoRestante();
  const aviso = `Vas a enviar ${lista.length} correo(s) REALES con la invitación QR.\n\n` +
    `Asunto: ${asunto}\n` +
    (cuota !== null ? `Cuota de Gmail disponible hoy: ${cuota}\n` : '') +
    (sinEmail ? `(${sinEmail} colegiado(s) sin email no recibirán nada)\n` : '') +
    `\nRevisa antes el texto del correo y haz un «Enviar Prueba».\n\n¿Enviar ahora?`;
  if (!confirm(aviso)) return;

  const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
  await ejecutarEnvioMasivo({
    titulo: 'Enviando invitaciones QR',
    lista,
    enviarUno: async (fam) => {
      const { base64 } = await generarTarjetaInvitacionBase64(fam);
      const r = await apiCall('enviarCodegra', { id: fam.id, to: fam.email, asunto, cuerpo, png: base64, prueba: false, urlConfirmar: urlConfirmacion() });
      APP.estado.sent[fam.id] = r.fecha;
      if (APP.correoCfg?.rebotes) delete APP.correoCfg.rebotes[fam.id];
    }
  });
}
/* ---------- FIN BLOQUE 4 ---------- */

/* ---------- INICIO BLOQUE 5: Fotos después de la fiesta ---------- */
async function enviarFotosMasivo() {
  if (ENVIO_MASIVO.activo) return showToast('Ya hay un envío en marcha', 'warning');
  if (!tienePermiso('correos')) return showToast('No tienes permiso para enviar correos', 'error');

  const yaEnviadas = APP.familias.filter(f => f.email && Number(APP.estado.nfotos?.[f.id] || 0) > 0 && APP.estado.sentFotos?.[f.id]).length;
  let incluir = false;
  if (yaEnviadas > 0) {
    incluir = confirm(`${yaEnviadas} colegiado(s) ya recibieron sus fotos.\n\n` +
      `Aceptar = enviar TAMBIÉN a esos (reenvío).\nCancelar = enviar SOLO a los pendientes.`);
  }
  // Datos al día (fotos subidas desde otros móviles) antes de decidir
  try { await sincronizarTodo(false); } catch (e) {}
  showToast('Revisando que cada carpeta de fotos sea de la familia correcta…', 'info');
  const { dudosos, servidorAlDia } = await codigosDudososParaFotos();
  const todas = fotosPendientes(incluir);
  const lista = todas.filter(f => !dudosos[f.id]);
  const apartadas = todas.filter(f => dudosos[f.id]);
  if (!servidorAlDia && !confirm('⚠️ El servidor aún no tiene la revisión de QR (falta pegar Código.gs y api.gs y hacer «Nueva versión»).\n\n' +
    'Sin ella no puedo comprobar si algún QR se mezcló entre dos personas.\n\nAceptar = enviar igualmente · Cancelar = esperar')) return;
  if (!lista.length) {
    if (apartadas.length) alert(`No envío nada: las ${apartadas.length} familia(s) pendientes tienen el código en duda. Revisa sus fotos en su ficha:\n\n` +
      apartadas.map(f => `• ${f.id} ${nombreCompletoFam(f)}: ${dudosos[f.id]}`).join('\n'));
    return showToast('No hay fotos pendientes de enviar', 'info');
  }

  const totalFotos = lista.reduce((a, f) => a + Number(APP.estado.nfotos?.[f.id] || 0), 0);
  const cuota = cuotaCorreoRestante();
  const pendMovil = typeof colaFotosTodas_ === 'function' ? (await colaFotosTodas_().catch(() => [])).length : 0;
  const otros = movilesConFotosPendientes().filter(x => x.u !== APP.user?.u);
  if (otros.length && !confirm(`⏳ Hay móviles con fotos que aún NO se han subido:\n\n${textoMovilesPendientes_(otros)}\n\n` +
    `Si envías ahora, esas familias recibirán sus fotos incompletas.\nLo mejor: abre la app en esos móviles con conexión y espera a que lleguen a 0.\n\nAceptar = enviar igualmente · Cancelar = esperar`)) return;
  if (!confirm(`Vas a enviar las fotos a ${lista.length} familia(s): ${totalFotos} foto(s) en total, cada familia solo las suyas.\n` +
    (apartadas.length ? `\n⛔ Se APARTAN ${apartadas.length} familia(s) con el código en duda (podrían tener fotos de otra familia):\n` +
      apartadas.slice(0, 8).map(f => `  • ${f.id} ${nombreCompletoFam(f)}: ${dudosos[f.id]}`).join('\n') + (apartadas.length > 8 ? '\n  …' : '') +
      '\n  Revisa sus fotos en su ficha y envíalas una a una.\n' : '') +
    (pendMovil ? `\n⚠️ Este móvil tiene ${pendMovil} foto(s) sin subir todavía.\n` : '') +
    '\n✔ Antes de enviar: que los móviles del puesto de fotos no tengan fotos pendientes de subir, y envía desde UN solo dispositivo.\n' +
    `Si a una familia no le caben todas en un correo, las recibe en varios.\n` +
    (APP.correoCfg?.encuesta ? 'Incluye el enlace a la encuesta de satisfacción anónima.\n\n' : 'Sin encuesta de satisfacción (no se ha creado en Apps Script).\n\n') +
    (cuota !== null ? `Cuota de Gmail disponible hoy: ${cuota}\n\n` : '') + '¿Enviar ahora?')) return;

  await ejecutarEnvioMasivo({
    titulo: 'Enviando fotos a las familias',
    lista,
    enviarUno: async (fam) => {
      const r = await apiCall('enviarFotosColegiado', { id: fam.id, to: fam.email, prueba: false });
      if (!APP.estado.sentFotos) APP.estado.sentFotos = {};
      APP.estado.sentFotos[fam.id] = r.fecha;
      apuntarFotosEnviadas(fam.id, r.totalFotos);
      return r;
    }
  });
}
/* ---------- FIN BLOQUE 5 ---------- */

/* ---------- INICIO BLOQUE 5b: Agradecimiento a quien vino sin foto ----------
   Mismo correo que el de las fotos, sin la parte de las fotos y con la encuesta.
   Solo para quien pasó por la puerta (entró) y no tiene ninguna foto. */
function graciasPendientes(incluirEnviadas) {
  return APP.familias.filter(f =>
    f.email && APP.estado.entradas?.[f.id] && !Number(APP.estado.nfotos?.[f.id] || 0) &&
    (incluirEnviadas || !APP.sentGracias?.[f.id]));
}

/** Carga a quién se le envió ya el agradecimiento. Devuelve false si el servidor aún no lo tiene. */
async function cargarGraciasEnviados(forzar) {
  if (APP.sentGracias && !forzar) return true;
  try {
    APP.sentGracias = await apiCall('graciasEnviados') || {};
    return true;
  } catch (e) {
    if (/no permitida/i.test(e.message || '')) { APP.sentGracias = APP.sentGracias || {}; return false; }
    throw e;
  }
}
const AVISO_FALTA_GRACIAS = 'Falta actualizar el servidor: pega el archivo nuevo Gracias.gs y el api.gs nuevo en Apps Script y haz «Nueva versión».';

async function enviarGraciasMasivo() {
  if (ENVIO_MASIVO.activo) return showToast('Ya hay un envío en marcha', 'warning');
  if (!tienePermiso('correos')) return showToast('No tienes permiso para enviar correos', 'error');
  try { await sincronizarTodo(false); } catch (e) {}
  let listo;
  try { listo = await cargarGraciasEnviados(true); } catch (e) { return showToast(e.message, 'error'); }
  if (!listo) return alert(AVISO_FALTA_GRACIAS);

  const yaEnviadas = graciasPendientes(true).length - graciasPendientes(false).length;
  let incluir = false;
  if (yaEnviadas > 0) {
    incluir = confirm(`${yaEnviadas} familia(s) ya recibieron el agradecimiento.\n\n` +
      `Aceptar = enviar TAMBIÉN a esos (reenvío).\nCancelar = enviar SOLO a los pendientes.`);
  }
  const lista = graciasPendientes(incluir);
  if (!lista.length) return showToast('No hay nadie pendiente: todos los que vinieron sin foto ya lo recibieron', 'info');

  const otros = typeof movilesConFotosPendientes === 'function' ? movilesConFotosPendientes() : [];
  const cuota = cuotaCorreoRestante();
  if (!confirm(`Vas a enviar el correo de AGRADECIMIENTO (sin fotos) a ${lista.length} familia(s) que vinieron a la fiesta y no tienen ninguna foto.\n` +
    (APP.correoCfg?.encuesta ? 'Incluye el enlace a la encuesta de satisfacción anónima.\n' : '⚠️ Sin encuesta (no está creada o ya ha caducado).\n') +
    (otros.length ? `\n⏳ OJO: hay móviles con fotos sin subir (${otros.map(x => x.nombre + ': ' + x.n).join(', ')}). Si alguna es de estas familias, recibirían este correo en vez del de las fotos. Mejor espera a que lleguen a 0.\n` : '') +
    '\nQuien no pasó por la puerta no recibe nada.\n' +
    (cuota !== null ? `Cuota de Gmail disponible hoy: ${cuota}\n` : '') +
    '\nConsejo: antes pulsa «Prueba» para verlo en tu correo.\n\n¿Enviar ahora?')) return;

  await ejecutarEnvioMasivo({
    titulo: 'Enviando agradecimientos',
    lista,
    enviarUno: async (fam) => {
      const r = await apiCall('enviarGraciasColegiado', { id: fam.id, to: fam.email, prueba: false });
      if (!APP.sentGracias) APP.sentGracias = {};
      APP.sentGracias[fam.id] = r.fecha;
      return r;
    }
  });
}

async function enviarGraciasFamilia(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam?.email) return showToast('Este colegiado no tiene email', 'warning');
  if (emailBloqueado_(fam)) return;
  if (!tienePermiso('correos')) return showToast('No tienes permiso para enviar correos', 'error');
  try { if (!(await cargarGraciasEnviados())) return alert(AVISO_FALTA_GRACIAS); } catch (e) { return showToast(e.message, 'error'); }
  const ya = APP.sentGracias?.[id];
  if (!confirm(`${ya ? `Ya se le envió el ${ya}.\n\n` : ''}¿Enviar el correo de agradecimiento (sin fotos, con encuesta) a ${nombreCompletoFam(fam)} (${fam.email})?`)) return;
  try {
    const r = await apiCall('enviarGraciasColegiado', { id, to: fam.email, prueba: false });
    if (!APP.sentGracias) APP.sentGracias = {};
    APP.sentGracias[id] = r.fecha;
    if (APP.correoCfg && typeof APP.correoCfg.cuota === 'number') APP.correoCfg.cuota -= 1;
    renderListaCorreos();
    showToast(`Agradecimiento enviado a ${fam.email}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function enviarGraciasPrueba() {
  const destino = prompt('Email donde quieres recibir la PRUEBA del agradecimiento (sin fotos):');
  if (!destino || !destino.includes('@')) return;
  const fam = graciasPendientes(true)[0] || APP.familias[0];
  if (!fam) return showToast('No hay colegiados en el censo', 'warning');
  try {
    await apiCall('enviarGraciasColegiado', { id: fam.id, to: destino.trim(), prueba: true });
    showToast(`Prueba enviada a ${destino}`, 'success');
  } catch (e) {
    showToast(/no permitida/i.test(e.message || '') ? AVISO_FALTA_GRACIAS : e.message, 'error');
  }
}
/* ---------- FIN BLOQUE 5b ---------- */

/* ---------- INICIO BLOQUE 6: Fecha de conservación y borrado de fotos ---------- */
const CLAVE_FECHA_BORRADO = 'navidad2026_fecha_borrado_fotos';
const FECHA_BORRADO_POR_DEFECTO = '2027-01-31';

function fechaBorradoFotos() {
  return localStorage.getItem(CLAVE_FECHA_BORRADO) || FECHA_BORRADO_POR_DEFECTO;
}

function guardarFechaBorradoFotos(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return showToast('Fecha no válida', 'error');
  localStorage.setItem(CLAVE_FECHA_BORRADO, valor);
  pintarAvisoBorradoFotos();
  showToast('Fecha de borrado guardada en este dispositivo', 'success');
}

function totalFotosEvento() {
  return Object.values(APP.estado?.nfotos || {}).reduce((a, n) => a + Number(n || 0), 0);
}

function fechaLegible(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Pinta el recuadro en Admin y avisa si ya ha pasado la fecha. */
function pintarAvisoBorradoFotos() {
  const box = document.getElementById('admin-borrado-fotos');
  if (!box) return;
  if (!esAdmin()) { box.classList.add('hidden'); return; }
  box.classList.remove('hidden');

  const fecha = fechaBorradoFotos();
  const hoy = new Date().toISOString().slice(0, 10);
  const vencida = hoy >= fecha;
  const total = totalFotosEvento();
  const familiasConFotos = APP.familias.filter(f => Number(APP.estado.nfotos?.[f.id] || 0) > 0).length;
  const sinEnviar = fotosPendientes(false).length;

  box.className = vencida && total > 0
    ? 'bg-navidad-50 rounded-3xl border-2 border-navidad-200 shadow-card p-4 space-y-3'
    : 'bg-white/95 rounded-3xl border-2 border-white shadow-card p-4 space-y-3';
  box.innerHTML = `
    <div>
      <h4 class="font-festive text-sm font-bold ${vencida && total > 0 ? 'text-navidad-700' : 'text-codegra-800'}">
        ${vencida && total > 0 ? '⏰ Toca borrar las fotos del evento' : '🗓️ Conservación de fotos (protección de datos)'}
      </h4>
      <p class="text-[11px] text-slate-600 mt-0.5">
        Las fotos se conservan hasta el <strong>${fechaLegible(fecha)}</strong>. Ahora hay <strong>${total}</strong> foto(s) de ${familiasConFotos} familia(s)${sinEnviar ? `, ${sinEnviar} familia(s) aún sin recibirlas` : ''}.
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <input id="input-fecha-borrado" type="date" value="${fecha}" class="px-3 py-2 rounded-xl bg-hielo-50 border border-hielo-200 text-xs font-bold text-codegra-800" />
      <button type="button" onclick="guardarFechaBorradoFotos(document.getElementById('input-fecha-borrado').value)" class="px-3 py-2 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 text-xs font-bold cursor-pointer">Guardar fecha</button>
      ${total > 0 ? `<button type="button" onclick="borrarTodasLasFotosEvento()" class="px-3 py-2 rounded-xl bg-navidad-600 hover:bg-navidad-700 text-white text-xs font-bold cursor-pointer">Borrar todas las fotos del evento</button>` : ''}
    </div>`;
}

/** Al entrar como admin, si la fecha ya pasó y quedan fotos, se avisa una vez. */
function avisoBorradoAlEntrar() {
  if (!esAdmin() || APP.demoMode) return;
  if (new Date().toISOString().slice(0, 10) >= fechaBorradoFotos() && totalFotosEvento() > 0) {
    showToast(`Ha pasado la fecha de conservación de fotos (${fechaLegible(fechaBorradoFotos())}). Bórralas desde «Actividad y Admin».`, 'warning');
  }
}

async function borrarTodasLasFotosEvento() {
  if (!esAdmin()) return showToast('Solo el administrador puede hacerlo', 'error');
  const familias = APP.familias.filter(f => Number(APP.estado.nfotos?.[f.id] || 0) > 0);
  const total = totalFotosEvento();
  const sinEnviar = fotosPendientes(false).length;
  const texto = prompt(
    `Vas a BORRAR ${total} foto(s) de ${familias.length} familia(s) de Google Drive.\n` +
    (sinEnviar ? `⚠️ ${sinEnviar} familia(s) aún NO han recibido sus fotos.\n` : '') +
    `Irán a la papelera de Drive (30 días para recuperarlas).\n\nEscribe BORRAR para confirmar:`);
  if (texto !== 'BORRAR') return showToast('Borrado cancelado', 'info');

  let ok = 0;
  const errores = [];
  for (const f of familias) {
    try {
      await apiCall('borrarTodasFotos', f.id);
      APP.estado.nfotos[f.id] = 0;
      APP.fotosPorFamiliaCache[f.id] = [];
      if (APP.galeriasVistas) APP.galeriasVistas[f.id] = [];
      ok++;
    } catch (e) {
      errores.push(`${f.id}: ${e.message}`);
    }
  }
  actualizarKPIs();
  if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
  renderListaCorreos();
  pintarAvisoBorradoFotos();
  if (errores.length) showToast(`Fotos borradas de ${ok} familias. Errores: ${errores.join(' · ')}`, 'error');
  else showToast(`Fotos borradas de ${ok} familia(s)`, 'success');
}
/* ---------- FIN BLOQUE 6 ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/envios.js
 * ===================================================================== */
