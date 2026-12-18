/* =====================================================================
 * FOTOMATÓN: MARCOS, PREVISUALIZACIÓN ADMIN, TURNOS Y SUBIDA A DRIVE
 * ===================================================================== */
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

  if (marco === 'ninguno' || !RUTAS_MARCOS[marco]) {
    img.classList.add('hidden');
    empty.classList.remove('hidden');
  } else {
    img.src = encodeURI(RUTAS_MARCOS[marco]);
    img.classList.remove('hidden');
    empty.classList.add('hidden');
  }
}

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
    if (typeof renderListaPuerta === 'function') renderListaPuerta();
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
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
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();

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
