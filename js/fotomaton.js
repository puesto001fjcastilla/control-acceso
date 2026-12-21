/* =====================================================================
 * INICIO MÓDULO: FOTOMATÓN (MARCOS, PREVISUALIZACIÓN, CÁMARA Y DRIVE)
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Configuración de Marcos ---------- */
const NOMBRES_MARCOS = {
  belen: 'Belén',
  bastones: 'Bastones',
  acebo: 'Acebo',
  postal: 'Postal',
  ninguno: 'Sin marco'
};

// Versiones pequeñas, solo para la vista previa del panel de administración
// (la foto final usa los marcos a tamaño completo: ver PLANTILLAS en media.js)
const RUTAS_MARCOS = {
  belen: './assets/photoframes/mini/belen.webp',
  bastones: './assets/photoframes/mini/bastones.webp',
  acebo: './assets/photoframes/mini/acebo.webp',
  postal: './assets/photoframes/mini/postal.webp'
};

function obtenerMarcoDefecto() {
  return localStorage.getItem('navidad_marco_defecto') || 'bastones';
}
/* ---------- FIN BLOQUE: Configuración de Marcos ---------- */

/* ---------- INICIO BLOQUE: Selector y Previsualización Admin ---------- */
/** Aplica el marco por defecto que llega del servidor (el mismo para todos los móviles). */
function aplicarMarcoDelServidor(marco) {
  if (!marco || !NOMBRES_MARCOS[marco]) return;
  const antes = localStorage.getItem('navidad_marco_defecto');
  localStorage.setItem('navidad_marco_defecto', marco);
  if (antes === marco) return;
  if (!APP.familiaFotoActiva) seleccionarMarcoFoto(marco);   // no cambia el marco a mitad de una sesión
  if (document.getElementById('admin-marco-badge')) actualizarPrevisualizacionMarcoAdmin(marco);
}

async function seleccionarMarcoPorDefectoAdmin(marco) {
  if (!esAdmin()) return showToast('Solo el administrador puede cambiar el marco por defecto', 'error');
  try {
    await apiCall('guardarMarcoDefecto', marco);
  } catch (e) {
    return showToast(/no permitida/i.test(e.message || '') ? 'Falta actualizar el servidor (Nueva versión) para que el marco se aplique en todos los móviles' : e.message, 'error');
  }
  localStorage.setItem('navidad_marco_defecto', marco);
  seleccionarMarcoFoto(marco);
  actualizarPrevisualizacionMarcoAdmin(marco);
  showToast(`Marco por defecto: ${NOMBRES_MARCOS[marco] || marco} (en todos los móviles)`, 'success');
}

function actualizarPrevisualizacionMarcoAdmin(marco = obtenerMarcoDefecto()) {
  const badge = document.getElementById('admin-marco-badge');
  if (badge) badge.textContent = NOMBRES_MARCOS[marco] || marco;

  ['belen', 'bastones', 'acebo', 'postal', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`admin-marco-btn-${m}`);
    if (!btn) return;
    btn.className = (m === 'ninguno' ? 'col-span-2 sm:col-span-1 ' : '') + (m === marco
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
/* ---------- FIN BLOQUE: Selector y Previsualización Admin ---------- */

/* ---------- INICIO BLOQUE: Cámara en vivo de prueba en Admin ---------- */
let ADMIN_TEST_STREAM = null;
let ADMIN_TEST_FACING = 'user'; // 'user' = frontal, 'environment' = trasera

async function toggleCamaraPruebaAdmin() {
  if (ADMIN_TEST_STREAM) {
    detenerCamaraPruebaAdmin();
    return;
  }
  await iniciarCamaraPruebaAdmin();
}

async function iniciarCamaraPruebaAdmin() {
  const video = document.getElementById('admin-marco-video');
  const captured = document.getElementById('admin-marco-captured');
  const btnToggle = document.getElementById('btn-admin-cam-toggle');
  const btnShot = document.getElementById('btn-admin-cam-shot');
  const btnFlip = document.getElementById('btn-admin-cam-flip');
  const btnDl = document.getElementById('btn-admin-cam-dl');
  if (!video) return;

  try {
    detenerCamaraPruebaAdmin();
    ADMIN_TEST_STREAM = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: ADMIN_TEST_FACING },
      audio: false
    });
    video.srcObject = ADMIN_TEST_STREAM;
    video.classList.remove('hidden');
    captured?.classList.add('hidden');
    btnDl?.classList.add('hidden');
    btnShot?.classList.remove('hidden');
    btnFlip?.classList.remove('hidden');
    if (btnToggle) btnToggle.textContent = '⏹️ Cerrar cámara';
  } catch (e) {
    showToast('No se pudo acceder a la cámara: ' + e.message, 'error');
  }
}

function detenerCamaraPruebaAdmin() {
  if (ADMIN_TEST_STREAM) {
    ADMIN_TEST_STREAM.getTracks().forEach(t => t.stop());
    ADMIN_TEST_STREAM = null;
  }
  const video = document.getElementById('admin-marco-video');
  const btnToggle = document.getElementById('btn-admin-cam-toggle');
  const btnShot = document.getElementById('btn-admin-cam-shot');
  const btnFlip = document.getElementById('btn-admin-cam-flip');
  if (video) {
    video.srcObject = null;
    video.classList.add('hidden');
  }
  btnShot?.classList.add('hidden');
  btnFlip?.classList.add('hidden');
  if (btnToggle) btnToggle.textContent = '📷 Probar con cámara';
}

async function cambiarCamaraPruebaAdmin() {
  ADMIN_TEST_FACING = ADMIN_TEST_FACING === 'user' ? 'environment' : 'user';
  await iniciarCamaraPruebaAdmin();
}

function hacerFotoPruebaAdmin() {
  const video = document.getElementById('admin-marco-video');
  const captured = document.getElementById('admin-marco-captured');
  const frameImg = document.getElementById('admin-marco-preview-img');
  const btnDl = document.getElementById('btn-admin-cam-dl');
  if (!video || !ADMIN_TEST_STREAM) return;

  const marco = obtenerMarcoDefecto();
  const canvas = document.createElement('canvas');
  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 960;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Dibuja el frame actual de la cámara
  ctx.drawImage(video, 0, 0, w, h);

  // Si hay marco activo y está cargado, lo dibuja encima
  if (marco !== 'ninguno' && frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
    ctx.drawImage(frameImg, 0, 0, w, h);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  if (captured) {
    captured.src = dataUrl;
    captured.classList.remove('hidden');
  }
  if (btnDl) {
    btnDl.href = dataUrl;
    btnDl.download = `prueba_${marco}_${Date.now()}.jpg`;
    btnDl.classList.remove('hidden');
  }
  video.classList.add('hidden');
  showToast('Foto de prueba lista (no se ha subido a Drive)', 'success');
}
/* ---------- FIN BLOQUE: Cámara en vivo de prueba en Admin ---------- */

/* ---------- INICIO BLOQUE: Selección de Marco en Fotomatón ---------- */
function seleccionarMarcoFoto(marco) {
  APP.marcoSeleccionado = marco;
  ['belen', 'bastones', 'acebo', 'postal', 'ninguno'].forEach(m => {
    const btn = document.getElementById(`marco-btn-${m}`);
    if (!btn) return;
    btn.className = (m === marco
      ? 'p-2.5 rounded-2xl border-2 border-navidad-600 bg-navidad-50 text-left transition-all cursor-pointer shadow-xs'
      : 'p-2.5 rounded-2xl border-2 border-hielo-200 bg-white hover:bg-hielo-50 text-left transition-all cursor-pointer') +
      ' shrink-0 w-32 lg:w-auto snap-start';
  });
  const nom = document.getElementById('fm-barra-marco');
  if (nom) nom.textContent = 'Marco: ' + (NOMBRES_MARCOS[marco] || marco);
}

/* Barra fija «Hacer foto» al alcance del dedo (móvil y tablet) */
function actualizarBarraFotoMovil() {
  const barra = document.getElementById('fm-barra-movil');
  const tab = document.getElementById('tab-fotos');
  if (!barra || !tab) return;
  const visible = !!APP.familiaFotoActiva && !tab.classList.contains('hidden');
  barra.classList.toggle('hidden', !visible);
  const nav = document.getElementById('mobile-tabbar');
  const movil = window.innerWidth < 1024;
  if (visible) barra.style.bottom = ((nav && nav.offsetHeight) || 0) + 'px';
  tab.style.paddingBottom = visible && movil ? '7rem' : '';
  // El reno (chat) sube para no tapar el botón de la foto
  const reno = document.getElementById('mascot-widget');
  if (reno) reno.style.bottom = visible && movil ? (((nav && nav.offsetHeight) || 0) + barra.offsetHeight + 8) + 'px' : '';
}

function estadoBarraFoto_(subiendo) {
  const t = document.getElementById('fm-barra-txt');
  const lbl = document.getElementById('fm-barra-disparo');
  if (t) t.textContent = subiendo ? 'Subiendo foto…' : 'Hacer foto';
  if (lbl) lbl.classList.toggle('opacity-60', !!subiendo);
}
/* ---------- FIN BLOQUE: Selección de Marco en Fotomatón ---------- */

/* ---------- INICIO BLOQUE: Turno de Fotos (QR / Manual) ---------- */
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
      // En el móvil: sube el panel de la familia arriba y deja el botón de foto al dedo
      if (window.innerWidth < 1024) {
        const panel = document.getElementById('fotomaton-activo');
        if (panel) {
          const y = panel.getBoundingClientRect().top + window.scrollY - 80;
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
      }
      avisoEscaneo('ok');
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
      avisoEscaneo(r.motivo === 'ya_foto' ? 'repetido' : 'error');
      showToast('No se pudo activar el turno de fotos', 'error');
    }
  } catch (err) {
    avisoEscaneo('error');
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
  seleccionarMarcoFoto(APP.marcoSeleccionado || obtenerMarcoDefecto());
  actualizarBarraFotoMovil();
}

function cerrarTurnoFoto() {
  APP.familiaFotoActiva = null;
  document.getElementById('fotomaton-activo')?.classList.add('hidden');
  document.getElementById('fotomaton-empty')?.classList.remove('hidden');
  document.getElementById('badge-fotos-subidas')?.classList.add('hidden');
  document.getElementById('fm-upload-status')?.classList.add('hidden');
  actualizarBarraFotoMovil();
}
/* ---------- FIN BLOQUE: Turno de Fotos (QR / Manual) ---------- */

/* ---------- INICIO BLOQUE: Captura, Enmarcado y Subida a Drive ---------- */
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
  estadoBarraFoto_(true);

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
    delete APP.galeriasVistas[f.id]; // la galería de Censo se recargará con la foto nueva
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
  } finally {
    estadoBarraFoto_(false);
  }
  refreshIcons();
}
window.addEventListener('resize', () => { if (typeof actualizarBarraFotoMovil === 'function') actualizarBarraFotoMovil(); });
/* ---------- FIN BLOQUE: Captura, Enmarcado y Subida a Drive ---------- */

/* =====================================================================
 * FIN MÓDULO: FOTOMATÓN
 * ===================================================================== */
