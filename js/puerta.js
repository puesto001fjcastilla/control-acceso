/* =====================================================================
 * CONTROL DE PUERTA: ACCESO, EXTRAS Y LISTADO
 * ===================================================================== */
function validarManualPuerta(e) {
  e.preventDefault();
  const inp = document.getElementById('input-qr-puerta');
  const val = (inp?.value || '').trim();
  if (!val) return;
  if (inp) inp.value = '';
  procesarLecturaPuerta(val);
}

/* Tras cada lectura salen dos botones:
   «Siguiente» guarda los extras (si se tocaron) y deja la puerta lista para el siguiente QR.
   «Terminar» guarda igual y cierra la cámara. */
async function procesarLecturaPuerta(raw) {
  const { id } = parsearCodigoQR(raw);
  // Si el anterior tenía extras sin guardar, se guardan antes de pasar al nuevo
  const prev = APP.puertaPendiente;
  if (prev && prev.cambiado && prev.id !== id) guardarExtrasDesdePuerta(prev.id);
  APP.puertaPendiente = null;
  await procesarLecturaPuertaInterno_(raw);
  const resBox = document.getElementById('res-puerta');
  if (resBox && !resBox.classList.contains('hidden')) {
    if (!APP.puertaPendiente || APP.puertaPendiente.id !== id) APP.puertaPendiente = { id, cambiado: false };
    resBox.insertAdjacentHTML('beforeend', botonesSiguientePuerta_());
    refreshIcons();
    // En el móvil, que se vean los botones sin tener que bajar
    if (window.matchMedia('(max-width: 1023px)').matches) {
      const reno = document.getElementById('mascot-widget');
      if (reno) reno.style.visibility = 'hidden';   // que no tape «Siguiente»
      requestAnimationFrame(() => document.getElementById('btn-puerta-siguiente')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
  }
}

function botonesSiguientePuerta_() {
  const camAbierta = !!APP.scanners?.puerta;
  return `<div class="pt-3 mt-3 border-t border-black/10 grid grid-cols-[1fr_2fr] gap-2">
    <button type="button" id="btn-puerta-terminar" onclick="terminarPuerta()" class="py-3 rounded-xl bg-white hover:bg-hielo-100 border-2 border-hielo-200 text-codegra-800 text-sm font-extrabold active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5">
      <i data-lucide="x" class="w-4 h-4"></i> Terminar
    </button>
    <button type="button" id="btn-puerta-siguiente" onclick="siguientePuerta()" class="scroll-mb-28 py-3 rounded-xl bg-codegra-800 hover:bg-codegra-900 text-white text-sm font-extrabold active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm">
      Siguiente <i data-lucide="${camAbierta ? 'chevron-right' : 'scan-line'}" class="w-4 h-4"></i>
    </button>
  </div>`;
}

function guardarPendientePuerta_() {
  const p = APP.puertaPendiente;
  if (p && p.cambiado) guardarExtrasDesdePuerta(p.id);
  APP.puertaPendiente = null;
}

function limpiarResultadoPuerta_() {
  const resBox = document.getElementById('res-puerta');
  if (resBox) { resBox.classList.add('hidden'); resBox.innerHTML = ''; }
  const reno = document.getElementById('mascot-widget');
  if (reno) reno.style.visibility = '';
}

/** Guarda lo pendiente y deja la puerta lista para el siguiente (abre la cámara si estaba cerrada). */
function siguientePuerta() {
  guardarPendientePuerta_();
  limpiarResultadoPuerta_();
  if (typeof LECTOR_PUERTA !== 'undefined') { LECTOR_PUERTA.ocupado = false; LECTOR_PUERTA.ultimo = ''; }
  if (!APP.scanners?.puerta && typeof abrirCamara_ === 'function') abrirCamara_('puerta');
  else document.getElementById('box-cam-puerta')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** Guarda lo pendiente y cierra la cámara. */
async function terminarPuerta() {
  guardarPendientePuerta_();
  limpiarResultadoPuerta_();
  if (APP.scanners?.puerta) {
    localStorage.removeItem('navidad2026_cam_puerta_fija');
    await detenerCamaras();
  }
  showToast('Lectura terminada. Pulsa «Activar Cámara» para seguir.', 'info');
}

async function procesarLecturaPuertaInterno_(raw) {
  const { id, firma } = parsearCodigoQR(raw);
  const resBox = document.getElementById('res-puerta');
  const fam = APP.familias.find(f => f.id === id);
  const nomCompleto = fam ? nombreCompletoFam(fam) : id;

  // Sin conexión (el móvil lo sabe): no esperamos, guardamos la entrada en el móvil.
  if (!APP.demoMode && navigator.onLine === false && typeof registrarEntradaSinConexion === 'function') {
    registrarEntradaSinConexion(id, firma, fam, nomCompleto, resBox);
    return;
  }

  try {
    const r = await apiCall('pasar', id, horaActual(), firma);
    if (!resBox) return;
    resBox.classList.remove('hidden');

    if (r.ok) {
      APP.estado.entradas[id] = r.when;
      actualizarKPIs();
      renderListaPuerta();
      if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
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
      avisoEscaneo('ok');
      showToast(`Entrada registrada: ${nomCompleto}`, 'success');
    } else if (r.motivo === 'qr_invalido') {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-navidad-50 border-navidad-200 text-navidad-700';
      resBox.innerHTML = `<p class="font-bold text-sm">⛔ QR NO VÁLIDO O MANIPULADO</p><p class="text-xs mt-1">La firma criptográfica no coincide con el código ${escapeHtml(id)}.</p>`;
      avisoEscaneo('error');
      showToast('QR inválido detectado', 'error');
    } else {
      resBox.className = 'mt-4 rounded-2xl p-4 border-2 bg-estrella-100/70 border-estrella-400 text-amber-900';
      resBox.innerHTML = `
        <p class="font-festive text-sm font-bold">⚠️ ESTE COLEGIADO YA ENTRÓ (${escapeHtml(r.when)})</p>
        <p class="text-xs font-semibold mt-0.5">${escapeHtml(nomCompleto)}</p>`;
      avisoEscaneo('repetido');
      showToast(`Ya había entrado a las ${r.when}`, 'warning');
    }
    refreshIcons();
  } catch (err) {
    // Fallo de conexión: la entrada se guarda en el móvil y se envía sola al volver la red.
    if (err.esRed && !APP.demoMode && typeof registrarEntradaSinConexion === 'function') {
      registrarEntradaSinConexion(id, firma, fam, nomCompleto, resBox);
      return;
    }
    avisoEscaneo('error');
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
  if (APP.puertaPendiente && APP.puertaPendiente.id === id) APP.puertaPendiente.cambiado = true;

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

  const ea = Number(f.extraAdultos || 0), en = Number(f.extraNinos || 0);
  if (APP.puertaPendiente && APP.puertaPendiente.id === id) APP.puertaPendiente.cambiado = false;
  // Respuesta inmediata: el portero sigue con la cola; el guardado va por detrás
  if (btn) {
    btn.disabled = true;
    btn.className = 'w-full py-2.5 px-4 rounded-xl bg-elfo-600 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5';
    btn.innerHTML = '<span>✓ Guardado en su ficha</span>';
  }
  actualizarKPIs();
  if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
  try {
    try {
      await apiCall('familiaExtras', id, ea, en);
    } catch (e) {
      if (!/no permitida/i.test(e.message || '')) throw e;
      await apiCall('familiaGuardar', { ...f }, false);   // servidor sin actualizar: forma antigua
    }
  } catch (e) {
    const b = document.getElementById(`btn-guardar-extras-${id}`);
    if (b) {
      b.className = 'w-full py-2.5 px-4 rounded-xl bg-navidad-600 hover:bg-navidad-700 active:scale-[0.98] text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5';
      b.innerHTML = '<span>⚠️ No se guardó · Reintentar</span>';
    }
    if (APP.puertaPendiente && APP.puertaPendiente.id === id) APP.puertaPendiente.cambiado = true;
    showToast(`No se guardaron los extras de ${nombreCompletoFam(f)}: ${e.message}`, 'error');
  } finally {
    const b = document.getElementById(`btn-guardar-extras-${id}`);
    if (b) b.disabled = false;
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
  const q = (document.getElementById('search-puerta')?.value || '').trim();
  const cont = document.getElementById('lista-puerta');
  if (!cont) return;

  const filtradas = APP.familias.filter(f => {
    const dentro = !!APP.estado.entradas[f.id];
    if (APP.filtroPuerta === 'pendientes' && dentro) return false;
    if (APP.filtroPuerta === 'dentro' && !dentro) return false;
    if (!q) return true;
    return familiaCoincide(f, q, [f.movil]);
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
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
    showToast(marcar ? 'Entrada marcada manualmente' : 'Entrada anulada', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
