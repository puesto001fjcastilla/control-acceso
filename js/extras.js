/* =====================================================================
 * INICIO ARCHIVO: js/extras.js
 * MEJORAS PARA EL DÍA DE LA FIESTA
 *  1. Aviso con vibración y sonido al escanear un QR.
 *  2. Puerta sin conexión: guarda entradas en el móvil y las envía solas.
 *  3. Copia local de los datos para abrir la app aunque falle el wifi.
 *  4. Permiso de imagen en el fotomatón.
 *  5. Pantalla de recuento en directo.
 *  6. Exportar asistencia a Excel (CSV).
 * ===================================================================== */

/* ---------- INICIO BLOQUE 1: Vibración y sonido al escanear ---------- */
let AUDIO_CTX = null;

function tocarTono(frecuencia, inicio, duracion, volumen = 0.25) {
  try {
    if (!AUDIO_CTX) AUDIO_CTX = new (window.AudioContext || window.webkitAudioContext)();
    if (AUDIO_CTX.state === 'suspended') AUDIO_CTX.resume();
    const osc = AUDIO_CTX.createOscillator();
    const gain = AUDIO_CTX.createGain();
    const t0 = AUDIO_CTX.currentTime + inicio;
    osc.type = 'sine';
    osc.frequency.value = frecuencia;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volumen, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
    osc.connect(gain).connect(AUDIO_CTX.destination);
    osc.start(t0);
    osc.stop(t0 + duracion + 0.02);
  } catch (e) { /* sin sonido: no pasa nada */ }
}

/** tipo: 'ok' (válido), 'repetido' (ya entró), 'error' (no válido), 'offline' (guardado sin red) */
function avisoEscaneo(tipo) {
  const vibrar = (patron) => { try { navigator.vibrate && navigator.vibrate(patron); } catch (e) {} };
  if (tipo === 'ok') {
    vibrar(80);
    tocarTono(880, 0, 0.12);
    tocarTono(1320, 0.1, 0.16);
  } else if (tipo === 'offline') {
    vibrar([60, 60, 60]);
    tocarTono(660, 0, 0.12);
    tocarTono(660, 0.16, 0.12);
  } else if (tipo === 'repetido') {
    vibrar([120, 80, 120]);
    tocarTono(520, 0, 0.18);
    tocarTono(520, 0.24, 0.18);
  } else {
    vibrar([250, 100, 250]);
    tocarTono(220, 0, 0.35, 0.3);
  }
}
/* ---------- FIN BLOQUE 1 ---------- */

/* ---------- INICIO BLOQUE 2: Cola de entradas sin conexión ---------- */
const CLAVE_COLA = 'navidad2026_cola_entradas';
const CLAVE_RECHAZADAS = 'navidad2026_entradas_rechazadas';
let SINCRONIZANDO_COLA = false;

function leerLista(clave) {
  try { return JSON.parse(localStorage.getItem(clave) || '[]'); } catch (e) { return []; }
}
function guardarLista(clave, lista) {
  localStorage.setItem(clave, JSON.stringify(lista));
}
function colaEntradas() { return leerLista(CLAVE_COLA); }

/** Se llama desde puerta.js cuando no hay conexión. */
function registrarEntradaSinConexion(id, firma, fam, nomCompleto, resBox) {
  if (resBox) resBox.classList.remove('hidden');

  // Solo admitimos códigos que están en el censo descargado.
  if (!fam) {
    avisoEscaneo('error');
    if (resBox) {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-navidad-50 border-navidad-200 text-navidad-700';
      resBox.innerHTML = `<p class="font-bold text-sm">⛔ CÓDIGO NO ENCONTRADO (sin conexión)</p><p class="text-xs mt-1">El código ${escapeHtml(id)} no está en el censo guardado en este móvil.</p>`;
    }
    showToast('Código no encontrado en el censo', 'error');
    return;
  }

  // Si tenemos su firma guardada, la comprobamos aquí mismo.
  const firmaConocida = APP.firmasCache && APP.firmasCache[id];
  if (firmaConocida && firma && firmaConocida !== firma) {
    avisoEscaneo('error');
    if (resBox) {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-navidad-50 border-navidad-200 text-navidad-700';
      resBox.innerHTML = `<p class="font-bold text-sm">⛔ QR NO VÁLIDO O MANIPULADO</p><p class="text-xs mt-1">La firma no coincide con el código ${escapeHtml(id)}.</p>`;
    }
    showToast('QR inválido detectado', 'error');
    return;
  }

  // ¿Ya entró? (según lo que sabe este móvil)
  const yaEntro = APP.estado.entradas?.[id];
  if (yaEntro) {
    avisoEscaneo('repetido');
    if (resBox) {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-estrella-100/70 border-estrella-400 text-amber-900';
      resBox.innerHTML = `<p class="font-festive text-sm font-bold">⚠️ ESTE COLEGIADO YA ENTRÓ (${escapeHtml(yaEntro)})</p><p class="text-xs font-semibold mt-0.5">${escapeHtml(nomCompleto)}</p>`;
    }
    showToast(`Ya había entrado a las ${yaEntro}`, 'warning');
    return;
  }

  const hora = horaActual();
  const cola = colaEntradas();
  cola.push({ id, firma: firma || '', hora, ts: Date.now() });
  guardarLista(CLAVE_COLA, cola);

  APP.estado.entradas[id] = hora;
  guardarCopiaLocalDatos();
  actualizarKPIs();
  if (typeof renderListaPuerta === 'function') renderListaPuerta();
  if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
  actualizarIndicadorConexion();

  avisoEscaneo('offline');
  if (resBox) {
    resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-elfo-50 border-estrella-400 text-elfo-700 space-y-1';
    resBox.innerHTML = `
      <p class="font-festive text-sm font-bold">✓ ACCESO AUTORIZADO · GUARDADO SIN CONEXIÓN (${escapeHtml(hora)})</p>
      <p class="text-sm font-bold text-codegra-800 leading-snug">${escapeHtml(nomCompleto)} ${fam.num ? `(Col. ${escapeHtml(fam.num)})` : ''}</p>
      <p class="text-xs text-slate-600">${fam.kids?.length ? `Menores (${fam.kids.length}): <strong>${escapeHtml(fam.kids.join(', '))}</strong>` : 'Sin menores inscritos'}</p>
      <p class="text-[11px] text-amber-800 font-semibold pt-1">Se enviará al servidor en cuanto vuelva la conexión. Los extras se pueden añadir después.</p>`;
  }
  showToast(`Entrada guardada sin conexión: ${nomCompleto}`, 'warning');
}

/** Envía al servidor las entradas pendientes, una a una y en orden. */
async function sincronizarColaPendiente(notificar = false) {
  if (SINCRONIZANDO_COLA || APP.demoMode || !APP.token) return;
  let cola = colaEntradas();
  if (!cola.length) { actualizarIndicadorConexion(); return; }

  SINCRONIZANDO_COLA = true;
  let enviadas = 0;
  try {
    while (cola.length) {
      const item = cola[0];
      let r;
      try {
        r = await apiCall('pasar', item.id, item.hora, item.firma);
      } catch (err) {
        if (err.esRed) break;            // sigue sin red: lo intentamos más tarde
        r = { ok: false, motivo: 'error', error: err.message };
      }

      if (r && r.ok) {
        APP.estado.entradas[item.id] = r.when || item.hora;
        enviadas++;
      } else if (r && r.motivo === 'qr_invalido' || r && r.motivo === 'error') {
        // El servidor la rechaza: la quitamos de "dentro" y lo avisamos claramente.
        delete APP.estado.entradas[item.id];
        const fam = APP.familias.find(f => f.id === item.id);
        const rech = leerLista(CLAVE_RECHAZADAS);
        rech.push({ ...item, nombre: fam ? nombreCompletoFam(fam) : item.id, motivo: r.motivo === 'qr_invalido' ? 'QR no válido' : (r.error || 'Error') });
        guardarLista(CLAVE_RECHAZADAS, rech);
        avisoEscaneo('error');
        showToast(`⛔ El servidor rechazó la entrada de ${fam ? nombreCompletoFam(fam) : item.id} (${r.motivo === 'qr_invalido' ? 'QR no válido' : 'error'})`, 'error');
      } else if (r) {
        // Ya constaba como entrada en el servidor (p. ej. desde otro móvil): correcto.
        if (r.when) APP.estado.entradas[item.id] = r.when;
        enviadas++;
      }

      cola.shift();
      guardarLista(CLAVE_COLA, cola);
    }
  } finally {
    SINCRONIZANDO_COLA = false;
    guardarCopiaLocalDatos();
    actualizarKPIs();
    if (typeof renderListaPuerta === 'function') renderListaPuerta();
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
    actualizarIndicadorConexion();
    if (enviadas > 0) showToast(`${enviadas} ${enviadas === 1 ? 'entrada pendiente enviada' : 'entradas pendientes enviadas'} al servidor`, 'success');
    else if (notificar && colaEntradas().length) showToast('Sigue sin conexión. Se volverá a intentar solo.', 'warning');
  }
}

function verEntradasRechazadas() {
  const rech = leerLista(CLAVE_RECHAZADAS);
  if (!rech.length) return;
  const texto = rech.map(r => `• ${r.nombre} (${r.id}) a las ${r.hora}: ${r.motivo}`).join('\n');
  if (confirm(`Entradas que el servidor rechazó al volver la conexión:\n\n${texto}\n\n¿Borrar este aviso?`)) {
    guardarLista(CLAVE_RECHAZADAS, []);
    actualizarIndicadorConexion();
  }
}
/* ---------- FIN BLOQUE 2 ---------- */

/* ---------- INICIO BLOQUE 3: Copia local de datos e indicador de conexión ---------- */
const CLAVE_COPIA_DATOS = 'navidad2026_copia_datos';

function guardarCopiaLocalDatos() {
  if (APP.demoMode) return;
  try {
    localStorage.setItem(CLAVE_COPIA_DATOS, JSON.stringify({
      usuario: APP.user?.u || '',
      guardado: new Date().toISOString(),
      familias: APP.familias,
      estado: APP.estado
    }));
  } catch (e) { /* almacenamiento lleno: seguimos sin copia */ }
}

/** Carga la última copia guardada. Devuelve true si había copia. */
function cargarCopiaLocalDatos() {
  try {
    const copia = JSON.parse(localStorage.getItem(CLAVE_COPIA_DATOS) || 'null');
    if (!copia || copia.usuario !== (APP.user?.u || '')) return false;
    APP.familias = Array.isArray(copia.familias) ? copia.familias : [];
    APP.estado = { sent: {}, cuota: 0, entradas: {}, fotos: {}, nfotos: {}, ...(copia.estado || {}) };
    // Las entradas pendientes de envío siguen contando como "dentro".
    colaEntradas().forEach(it => { if (!APP.estado.entradas[it.id]) APP.estado.entradas[it.id] = it.hora; });
    return true;
  } catch (e) { return false; }
}

/** Al cerrar sesión se borran los datos personales guardados en el móvil (si no hay pendientes). */
function borrarCopiaLocalDatos() {
  localStorage.removeItem(CLAVE_COPIA_DATOS);
}

function actualizarIndicadorConexion() {
  let el = document.getElementById('indicador-conexion');
  if (!el) {
    el = document.createElement('button');
    el.id = 'indicador-conexion';
    el.type = 'button';
    el.className = 'hidden fixed left-1/2 -translate-x-1/2 z-[60] px-3.5 py-2 rounded-full text-xs font-bold shadow-float border flex items-center gap-2 cursor-pointer';
    el.style.top = 'calc(var(--safe-top, 0px) + 8px)';
    el.onclick = () => {
      if (leerLista(CLAVE_RECHAZADAS).length) verEntradasRechazadas();
      else sincronizarColaPendiente(true);
    };
    document.body.appendChild(el);
  }
  if (APP.demoMode || !APP.user) { el.classList.add('hidden'); return; }

  const pendientes = colaEntradas().length;
  const rechazadas = leerLista(CLAVE_RECHAZADAS).length;
  const sinRed = navigator.onLine === false;

  if (!pendientes && !rechazadas && !sinRed) { el.classList.add('hidden'); return; }

  let texto, clases;
  if (rechazadas) {
    texto = `⛔ ${rechazadas} ${rechazadas === 1 ? 'entrada rechazada' : 'entradas rechazadas'} · Ver`;
    clases = 'bg-navidad-600 text-white border-navidad-700';
  } else if (sinRed) {
    texto = `📵 Sin conexión${pendientes ? ` · ${pendientes} ${pendientes === 1 ? 'entrada pendiente' : 'entradas pendientes'}` : ''}`;
    clases = 'bg-estrella-500 text-codegra-900 border-estrella-600';
  } else {
    texto = `⏳ ${pendientes} ${pendientes === 1 ? 'entrada pendiente' : 'entradas pendientes'} · Enviar ahora`;
    clases = 'bg-codegra-800 text-white border-codegra-700';
  }
  el.className = `fixed left-1/2 -translate-x-1/2 z-[60] px-3.5 py-2 rounded-full text-xs font-bold shadow-float border flex items-center gap-2 cursor-pointer ${clases}`;
  el.textContent = texto;
}

window.addEventListener('online', () => { actualizarIndicadorConexion(); sincronizarColaPendiente(); });
window.addEventListener('offline', actualizarIndicadorConexion);
setInterval(() => { if (colaEntradas().length) sincronizarColaPendiente(); }, 30000);

// Aviso al cerrar la app si quedan entradas sin enviar.
window.addEventListener('beforeunload', (e) => {
  if (colaEntradas().length) { e.preventDefault(); e.returnValue = ''; }
});
/* ---------- FIN BLOQUE 3 ---------- */

/* ---------- INICIO BLOQUE 4: Permiso de imagen en el fotomatón ---------- */
function reiniciarPermisoFoto() {
  const chk = document.getElementById('fm-permiso-foto');
  if (chk) chk.checked = false;
  actualizarPermisoFotoUI();
}

function actualizarPermisoFotoUI() {
  const chk = document.getElementById('fm-permiso-foto');
  const box = document.getElementById('fm-permiso-box');
  if (!chk || !box) return;
  box.className = chk.checked
    ? 'flex items-start gap-3 p-3.5 rounded-2xl bg-elfo-50 border-2 border-elfo-600/40 cursor-pointer'
    : 'flex items-start gap-3 p-3.5 rounded-2xl bg-estrella-100/70 border-2 border-estrella-400/60 cursor-pointer';
}

/** Impide abrir la cámara o la galería sin haber marcado el permiso. */
function comprobarPermisoFoto(event) {
  const chk = document.getElementById('fm-permiso-foto');
  if (chk && !chk.checked) {
    event.preventDefault();
    avisoEscaneo('repetido');
    showToast('Primero pregunta a la familia y marca «La familia autoriza la foto»', 'warning');
    document.getElementById('fm-permiso-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
  }
  return true;
}
/* ---------- FIN BLOQUE 4 ---------- */

/* ---------- INICIO BLOQUE 5: Recuento en directo ---------- */
let RECUENTO_TIMER = null;

function datosRecuento() {
  const fams = APP.familias || [];
  const entradas = APP.estado.entradas || {};
  const numNinos = f => (Array.isArray(f.kids) ? f.kids.length : 0) + Number(f.extraNinos || 0);
  const numAdultos = f => 1 + Number(f.extraAdultos || 0);
  const dentro = fams.filter(f => entradas[f.id]);
  return {
    familiasDentro: dentro.length,
    familiasTotal: fams.length,
    ninosDentro: dentro.reduce((a, f) => a + numNinos(f), 0),
    ninosTotal: fams.reduce((a, f) => a + numNinos(f), 0),
    adultosDentro: dentro.reduce((a, f) => a + numAdultos(f), 0),
    fotos: Object.values(APP.estado.nfotos || {}).reduce((a, n) => a + Number(n || 0), 0),
    familiasFoto: Object.keys(APP.estado.fotos || {}).length,
    pendientesEnvio: colaEntradas().length
  };
}

function abrirRecuento() {
  let modal = document.getElementById('modal-recuento');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-recuento';
    modal.className = 'fixed inset-0 z-[70] bg-codegra-900 text-white flex flex-col';
    modal.style.paddingTop = 'var(--safe-top, 0px)';
    modal.style.paddingBottom = 'var(--safe-bottom, 0px)';
    document.body.appendChild(modal);
  }
  modal.classList.remove('hidden');
  pintarRecuento();
  clearInterval(RECUENTO_TIMER);
  RECUENTO_TIMER = setInterval(async () => {
    if (navigator.onLine !== false) {
      try { await sincronizarTodo(false); } catch (e) { /* seguimos con lo que hay */ }
    }
    pintarRecuento();
  }, 30000);
}

function cerrarRecuento() {
  clearInterval(RECUENTO_TIMER);
  RECUENTO_TIMER = null;
  document.getElementById('modal-recuento')?.classList.add('hidden');
}

function pintarRecuento() {
  const modal = document.getElementById('modal-recuento');
  if (!modal || modal.classList.contains('hidden')) return;
  const d = datosRecuento();
  const pct = d.familiasTotal ? Math.round((d.familiasDentro / d.familiasTotal) * 100) : 0;
  const tarjeta = (titulo, valor, sub, color) => `
    <div class="rounded-3xl bg-white/10 border border-white/10 p-5 flex flex-col justify-between">
      <p class="text-xs font-bold uppercase tracking-wider text-codegra-200">${titulo}</p>
      <p class="font-festive font-bold leading-none mt-2 ${color}" style="font-size:clamp(2.6rem,9vw,5rem)">${valor}</p>
      <p class="text-xs text-codegra-200 mt-2">${sub}</p>
    </div>`;
  modal.innerHTML = `
    <div class="flex items-center justify-between px-5 py-4">
      <div>
        <p class="font-festive text-xl font-bold">Recuento en directo</p>
        <p class="text-xs text-codegra-200">Actualizado a las ${escapeHtml(horaActual())} · se refresca cada 30 s</p>
      </div>
      <button type="button" onclick="cerrarRecuento()" class="px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-sm font-bold cursor-pointer">Cerrar</button>
    </div>
    <div class="flex-1 overflow-y-auto px-5 pb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
      ${tarjeta('Familias dentro', `${d.familiasDentro}<span class="text-2xl text-codegra-200"> / ${d.familiasTotal}</span>`, `${pct}% han llegado · faltan ${d.familiasTotal - d.familiasDentro}`, 'text-white')}
      ${tarjeta('Niños en el salón', `${d.ninosDentro}<span class="text-2xl text-codegra-200"> / ${d.ninosTotal}</span>`, 'Incluye niños extra añadidos en puerta', 'text-estrella-400')}
      ${tarjeta('Adultos dentro', d.adultosDentro, 'Colegiado/a + adultos extra', 'text-hielo-200')}
      ${tarjeta('Fotos hechas', d.fotos, `${d.familiasFoto} familias han pasado por el fotomatón`, 'text-navidad-500')}
      <div class="sm:col-span-2 rounded-full bg-white/10 h-4 overflow-hidden">
        <div class="h-full bg-elfo-600 rounded-full transition-all" style="width:${pct}%"></div>
      </div>
      ${d.pendientesEnvio ? `<p class="sm:col-span-2 text-sm font-bold text-estrella-400">⏳ ${d.pendientesEnvio} entradas de este móvil pendientes de enviar al servidor</p>` : ''}
    </div>`;
}
/* ---------- FIN BLOQUE 5 ---------- */

/* ---------- INICIO BLOQUE 6: Exportar asistencia a Excel (CSV) ---------- */
function exportarAsistenciaCSV() {
  if (!(esAdmin() || tienePermiso('exportar'))) {
    return showToast('No tienes permiso para exportar', 'error');
  }
  const fams = APP.familias || [];
  if (!fams.length) return showToast('No hay datos que exportar', 'warning');

  const e = APP.estado || {};
  const celda = v => {
    const t = String(v == null ? '' : v);
    // Evita que Excel interprete textos como fórmulas.
    const seguro = /^[=+\-@]/.test(t) ? `'${t}` : t;
    return `"${seguro.replace(/"/g, '""')}"`;
  };
  const cab = ['ID', 'Nº colegiado', 'Nombre', 'Apellidos', 'Email', 'Móvil', 'Menores', 'Nº menores',
    'Adultos extra', 'Niños extra', 'Entrada', 'Hora entrada', 'Hora fotomatón', 'Nº fotos', 'Invitación enviada', 'Observaciones'];
  const filas = fams.map(f => [
    f.id, f.num, f.nombre, f.apellidos, f.email, f.movil,
    (f.kids || []).join(', '), (f.kids || []).length,
    Number(f.extraAdultos || 0), Number(f.extraNinos || 0),
    e.entradas?.[f.id] ? 'Sí' : 'No', e.entradas?.[f.id] || '',
    e.fotos?.[f.id] || '', Number(e.nfotos?.[f.id] || 0),
    e.sent?.[f.id] || '', f.obs || ''
  ]);
  // Punto y coma + BOM: Excel en español lo abre directamente con tildes y columnas bien.
  const csv = '\uFEFF' + [cab, ...filas].map(r => r.map(celda).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  const fecha = new Date().toISOString().slice(0, 10);
  a.href = URL.createObjectURL(blob);
  a.download = `asistencia_fiesta_navidad_${fecha}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  showToast('Archivo de asistencia descargado. Contiene datos personales: guárdalo con cuidado.', 'success');
}
/* ---------- FIN BLOQUE 6 ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/extras.js
 * ===================================================================== */
