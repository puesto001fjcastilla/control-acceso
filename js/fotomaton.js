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
  const fam = APP.familiaFotoActiva;
  const etq = document.getElementById('fm-barra-fam');
  if (etq) etq.textContent = fam ? `Para: ${nombreCompletoFam(fam) || fam.id} (${fam.id})` : '';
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

/* ---------- INICIO BLOQUE: Enseñar marcos a la familia (pantalla completa) ----------
   El fotógrafo pulsa «Enseñar marcos»: la familia pasa los marcos con el dedo,
   puede verse en directo dentro de cada uno (cámara) y pulsa «Elegir este». */
const ORDEN_MARCOS_ = ['bastones', 'belen', 'acebo', 'postal', 'ninguno'];
const DESC_MARCOS_ = { belen: 'Portal y estrella', bastones: 'Elfos y bolardos', acebo: 'Renos y bolas', postal: 'Recuerdo vintage', ninguno: 'Foto limpia, sin adornos' };
const VISOR = { i: 0, stream: null, cara: 'environment', x0: null };

function crearVisorMarcos_() {
  if (document.getElementById('visor-marcos')) return;
  const d = document.createElement('div');
  d.id = 'visor-marcos';
  d.className = 'hidden fixed inset-0 z-[60] bg-codegra-900 flex flex-col select-none';
  d.innerHTML = `
    <div class="visor-cab flex items-center justify-between px-4 pt-3 pb-2" style="padding-top:calc(0.75rem + var(--safe-top))">
      <p class="font-festive text-xl font-bold text-white">Elige tu marco</p>
      <button type="button" onclick="cerrarVisorMarcos()" aria-label="Cerrar" class="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"><i data-lucide="x" class="w-6 h-6"></i></button>
    </div>
    <div id="visor-escena" class="flex-1 min-h-0 flex items-center justify-center px-2">
      <div id="visor-lienzo" class="relative rounded-2xl overflow-hidden bg-white shadow-2xl" style="aspect-ratio:4/3;width:min(calc(100vw - 1rem), calc((100dvh - 15rem) * 4 / 3))">
        <div id="visor-hueco" class="absolute overflow-hidden bg-gradient-to-br from-hielo-100 to-hielo-200 flex items-center justify-center">
          <video id="visor-video" class="hidden absolute inset-0 w-full h-full object-cover" playsinline muted autoplay></video>
          <span id="visor-hueco-txt" class="text-codegra-700 text-sm font-bold text-center px-2">Aquí va vuestra foto</span>
        </div>
        <img id="visor-img" alt="" class="absolute inset-0 w-full h-full object-contain pointer-events-none" />
        <button type="button" onclick="moverVisorMarcos(-1)" aria-label="Anterior" class="absolute left-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center cursor-pointer"><i data-lucide="chevron-left" class="w-6 h-6"></i></button>
        <button type="button" onclick="moverVisorMarcos(1)" aria-label="Siguiente" class="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/35 text-white flex items-center justify-center cursor-pointer"><i data-lucide="chevron-right" class="w-6 h-6"></i></button>
      </div>
    </div>
    <div class="px-4 pt-3 space-y-3" style="padding-bottom:calc(1rem + var(--safe-bottom))">
      <div class="text-center">
        <p id="visor-nombre" class="font-festive text-2xl font-bold text-white">Bastones</p>
        <p id="visor-desc" class="text-sm text-codegra-200"></p>
        <div id="visor-puntos" class="flex justify-center gap-1.5 mt-2"></div>
      </div>
      <div class="flex gap-2 max-w-xl mx-auto">
        <button type="button" id="visor-btn-cam" onclick="alternarCamaraVisor()" class="shrink-0 px-3 rounded-2xl bg-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"><i data-lucide="camera" class="w-5 h-5"></i><span id="visor-btn-cam-txt">Verse</span></button>
        <button type="button" id="visor-btn-girar" onclick="girarCamaraVisor()" aria-label="Cambiar cámara" class="hidden shrink-0 px-3 rounded-2xl bg-white/15 text-white flex items-center cursor-pointer"><i data-lucide="refresh-cw" class="w-5 h-5"></i></button>
        <button type="button" onclick="elegirMarcoVisor()" class="flex-1 py-3.5 rounded-2xl bg-navidad-600 active:bg-navidad-700 text-white font-festive text-lg font-bold shadow-sticker cursor-pointer">✔ <span id="visor-btn-elegir">Elegir este</span></button>
      </div>
    </div>`;
  document.body.appendChild(d);
  const esc = d.querySelector('#visor-escena');
  esc.addEventListener('touchstart', e => { VISOR.x0 = e.touches[0].clientX; }, { passive: true });
  esc.addEventListener('touchend', e => {
    if (VISOR.x0 === null) return;
    const dx = e.changedTouches[0].clientX - VISOR.x0;
    VISOR.x0 = null;
    if (Math.abs(dx) > 40) moverVisorMarcos(dx < 0 ? 1 : -1);
  });
  document.addEventListener('keydown', e => {
    if (d.classList.contains('hidden')) return;
    if (e.key === 'ArrowRight') moverVisorMarcos(1);
    else if (e.key === 'ArrowLeft') moverVisorMarcos(-1);
    else if (e.key === 'Escape') cerrarVisorMarcos();
  });
  // Precarga de los marcos para que el cambio sea instantáneo
  ORDEN_MARCOS_.forEach(m => { if (RUTAS_MARCOS[m]) { const im = new Image(); im.src = RUTAS_MARCOS[m]; } });
}

function abrirVisorMarcos() {
  crearVisorMarcos_();
  const actual = APP.marcoSeleccionado || obtenerMarcoDefecto();
  VISOR.i = Math.max(0, ORDEN_MARCOS_.indexOf(actual));
  document.getElementById('visor-marcos').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  pintarVisorMarcos_();
  refreshIcons();
}

function pintarVisorMarcos_() {
  const m = ORDEN_MARCOS_[VISOR.i];
  const img = document.getElementById('visor-img');
  const hueco = document.getElementById('visor-hueco');
  const cfg = PLANTILLAS_FOTO[m];
  if (cfg && RUTAS_MARCOS[m]) {
    img.src = RUTAS_MARCOS[m];
    img.classList.remove('hidden');
    Object.assign(hueco.style, { left: cfg.x * 100 + '%', top: cfg.y * 100 + '%', width: cfg.w * 100 + '%', height: cfg.h * 100 + '%', transform: cfg.rot ? `rotate(${cfg.rot}rad)` : '' });
  } else {
    img.classList.add('hidden');
    Object.assign(hueco.style, { left: '0', top: '0', width: '100%', height: '100%', transform: '' });
  }
  document.getElementById('visor-nombre').textContent = NOMBRES_MARCOS[m] || m;
  document.getElementById('visor-desc').textContent = DESC_MARCOS_[m] || '';
  document.getElementById('visor-btn-elegir').textContent = 'Elegir ' + (NOMBRES_MARCOS[m] || m);
  document.getElementById('visor-puntos').innerHTML = ORDEN_MARCOS_.map((x, i) =>
    `<button type="button" onclick="irVisorMarcos(${i})" aria-label="${escapeHtml(NOMBRES_MARCOS[x] || x)}" class="h-2.5 rounded-full cursor-pointer transition-all ${i === VISOR.i ? 'w-6 bg-estrella-400' : 'w-2.5 bg-white/35'}"></button>`).join('');
}

function moverVisorMarcos(paso) {
  VISOR.i = (VISOR.i + paso + ORDEN_MARCOS_.length) % ORDEN_MARCOS_.length;
  pintarVisorMarcos_();
}

function irVisorMarcos(i) { VISOR.i = i; pintarVisorMarcos_(); }

async function alternarCamaraVisor() {
  if (VISOR.stream) return pararCamaraVisor_();
  await encenderCamaraVisor_();
}

async function encenderCamaraVisor_() {
  pararCamaraVisor_();
  try {
    if (typeof detenerCamaras === 'function') await detenerCamaras();   // libera la del lector QR
    VISOR.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: VISOR.cara }, audio: false });
    const v = document.getElementById('visor-video');
    v.srcObject = VISOR.stream;
    v.style.transform = VISOR.cara === 'user' ? 'scaleX(-1)' : '';
    v.classList.remove('hidden');
    try { await v.play(); } catch (e) {}
    document.getElementById('visor-hueco-txt').classList.add('hidden');
    document.getElementById('visor-btn-girar').classList.remove('hidden');
    document.getElementById('visor-btn-cam-txt').textContent = 'Quitar';
  } catch (e) {
    VISOR.stream = null;
    showToast('No se pudo abrir la cámara. Revisa los permisos del navegador.', 'error');
  }
}

function pararCamaraVisor_() {
  if (VISOR.stream) VISOR.stream.getTracks().forEach(t => t.stop());
  VISOR.stream = null;
  const v = document.getElementById('visor-video');
  if (v) { v.srcObject = null; v.classList.add('hidden'); }
  document.getElementById('visor-hueco-txt')?.classList.remove('hidden');
  document.getElementById('visor-btn-girar')?.classList.add('hidden');
  const t = document.getElementById('visor-btn-cam-txt');
  if (t) t.textContent = 'Verse';
}

async function girarCamaraVisor() {
  VISOR.cara = VISOR.cara === 'environment' ? 'user' : 'environment';
  await encenderCamaraVisor_();
}

function elegirMarcoVisor() {
  const m = ORDEN_MARCOS_[VISOR.i];
  seleccionarMarcoFoto(m);
  cerrarVisorMarcos();
  showToast(`Marco elegido: ${NOMBRES_MARCOS[m] || m}`, 'success');
}

function cerrarVisorMarcos() {
  pararCamaraVisor_();
  document.getElementById('visor-marcos')?.classList.add('hidden');
  document.body.style.overflow = '';
}
/* ---------- FIN BLOQUE: Enseñar marcos a la familia ---------- */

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
  if (typeof cerrarVisorMarcos === 'function' && document.getElementById('visor-marcos')) cerrarVisorMarcos();
  APP.familiaFotoActiva = null;
  document.getElementById('fotomaton-activo')?.classList.add('hidden');
  document.getElementById('fotomaton-empty')?.classList.remove('hidden');
  document.getElementById('badge-fotos-subidas')?.classList.add('hidden');
  document.getElementById('fm-upload-status')?.classList.add('hidden');
  actualizarBarraFotoMovil();
}
/* ---------- FIN BLOQUE: Turno de Fotos (QR / Manual) ---------- */

/* ---------- INICIO BLOQUE: Captura, Enmarcado y Subida a Drive ---------- */
/* Cola de fotos en el propio móvil (IndexedDB).
   Cada foto se guarda AQUÍ antes de subirla: si se cierra la app, se va la cobertura
   o falla la subida, la foto no se pierde y se sube sola más tarde.
   El servidor ignora los reintentos de una foto ya subida (mismo nombre de archivo). */
const COLA_FOTOS = { db: null, subiendo: false, timer: null };

function abrirColaFotos_() {
  if (COLA_FOTOS.db) return Promise.resolve(COLA_FOTOS.db);
  return new Promise((ok, mal) => {
    const r = indexedDB.open('navidad_fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pendientes', { keyPath: 'ts' });
    r.onsuccess = () => { COLA_FOTOS.db = r.result; ok(r.result); };
    r.onerror = () => mal(r.error);
  });
}

async function opColaFotos_(modo, fn) {
  const db = await abrirColaFotos_();
  return new Promise((ok, mal) => {
    const tx = db.transaction('pendientes', modo);
    const req = fn(tx.objectStore('pendientes'));
    tx.oncomplete = () => ok(req && req.result);
    tx.onerror = () => mal(tx.error);
    tx.onabort = () => mal(tx.error || new Error('No se pudo guardar en el móvil'));
  });
}

const colaFotosGuardar_ = it => opColaFotos_('readwrite', st => st.put(it));
const colaFotosBorrar_ = ts => opColaFotos_('readwrite', st => st.delete(ts));
const colaFotosTodas_ = () => opColaFotos_('readonly', st => st.getAll());

/* Cada móvil del puesto de fotos avisa al servidor de cuántas fotos tiene sin subir,
   para que quien envía los correos sepa si falta alguna por llegar. */
const REPORTE_PEND = { n: -1, ts: 0, sinServidor: false, enCurso: false };
async function reportarPendientesFotos_(n) {
  if (!APP.user || REPORTE_PEND.sinServidor || REPORTE_PEND.enCurso || !tienePermiso('foto')) return;
  if (!APP.demoMode && (!APP.token || navigator.onLine === false)) return;
  const ahora = Date.now();
  const cambia = n !== REPORTE_PEND.n;
  const latido = ahora - REPORTE_PEND.ts > (n > 0 ? 60000 : 300000);
  if (!cambia && !latido) return;
  REPORTE_PEND.enCurso = true;
  try {
    await apiCall('reportarPendientes', n);
    REPORTE_PEND.n = n; REPORTE_PEND.ts = ahora;
  } catch (e) {
    if (/no permitida/i.test(e.message || '')) REPORTE_PEND.sinServidor = true;   // servidor sin actualizar
  } finally {
    REPORTE_PEND.enCurso = false;
  }
}
setInterval(async () => {
  if (!APP.user || document.hidden || !tienePermiso('foto')) return;
  let n = 0;
  try { n = (await colaFotosTodas_()).length; } catch (e) { return; }
  reportarPendientesFotos_(n);
}, 30000);

async function pintarAvisoFotosPendientes() {
  let n = 0;
  try { n = (await colaFotosTodas_()).length; } catch (e) {}
  reportarPendientesFotos_(n);
  const box = document.getElementById('fm-pendientes');
  if (!box) return;
  box.classList.toggle('hidden', !n);
  const pend = document.getElementById('fm-barra-pend');
  if (pend) { pend.classList.toggle('hidden', !n); pend.textContent = `📤 ${n} pendiente${n === 1 ? '' : 's'} de subir`; }
  if (n) {
    box.innerHTML = `<span class="flex-1">📤 <strong>${n} ${n === 1 ? 'foto guardada' : 'fotos guardadas'} en este móvil</strong> pendiente${n === 1 ? '' : 's'} de subir. Se ${n === 1 ? 'subirá' : 'subirán'} sola${n === 1 ? '' : 's'}; no borres los datos de la app.</span>
      <button type="button" onclick="subirFotosPendientes(true)" class="shrink-0 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer">Subir ahora</button>`;
  }
}

/** Sube, una a una, las fotos que quedaron guardadas en el móvil. */
async function subirFotosPendientes(avisar = false) {
  if (COLA_FOTOS.subiendo || (!APP.token && !APP.demoMode)) return;
  let lista = [];
  try { lista = await colaFotosTodas_(); } catch (e) { return; }
  if (!lista.length) { pintarAvisoFotosPendientes(); return; }
  COLA_FOTOS.subiendo = true;
  let subidas = 0, error = '';
  for (const it of lista.sort((x, y) => x.ts - y.ts)) {
    try {
      let b64 = it.b64;
      if (!b64) {   // se cerró antes de enmarcarla: se enmarca ahora con el marco que se eligió
        b64 = (await componerFotoConPlantilla(it.blob, it.marco)).base64;
        await colaFotosGuardar_({ ...it, b64, blob: null });
      }
      const r = await apiCall('subirFoto', { id: it.id, b64, ts: it.ts });
      await colaFotosBorrar_(it.ts);
      subidas++;
      if (r && r.n) APP.estado.nfotos[it.id] = r.n;
      delete APP.galeriasVistas?.[it.id];
    } catch (e) {
      error = e.message || String(e);
      if (/no encontrad|no válida/i.test(error)) { await colaFotosBorrar_(it.ts).catch(() => {}); continue; }
      break;   // sin conexión o servidor ocupado: se reintenta luego
    }
  }
  COLA_FOTOS.subiendo = false;
  if (subidas) {
    actualizarKPIs();
    if (typeof renderTablaFamilias === 'function') renderTablaFamilias();
    if (APP.familiaFotoActiva) activarPanelDisparoFoto();
    showToast(`${subidas} foto(s) pendiente(s) subida(s) a Drive`, 'success');
  } else if (avisar && error) {
    showToast('Aún no se pueden subir: ' + error, 'error');
  }
  pintarAvisoFotosPendientes();
  programarReintentoFotos_();
}

function programarReintentoFotos_() {
  clearTimeout(COLA_FOTOS.timer);
  colaFotosTodas_().then(l => {
    if (l.length) COLA_FOTOS.timer = setTimeout(() => subirFotosPendientes(), 30000);
  }).catch(() => {});
}

async function procesarFotoCapturada(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !APP.familiaFotoActiva) return;

  const f = APP.familiaFotoActiva;
  const marco = APP.marcoSeleccionado;
  const ts = Date.now();
  const statusBox = document.getElementById('fm-upload-status');
  const statusTitle = document.getElementById('fm-status-title');
  const statusSub = document.getElementById('fm-status-sub');
  const previewImg = document.getElementById('fm-preview-img');
  const dlLink = document.getElementById('fm-download-framed');

  statusBox?.classList.remove('hidden');
  dlLink?.classList.add('hidden');
  if (statusTitle) statusTitle.textContent = 'Guardando la foto en el móvil...';
  if (statusSub) statusSub.textContent = `${f.id} · ${nombreCompletoFam(f)}`;
  estadoBarraFoto_(true);

  // 1) Lo primero: la foto original queda a salvo en el móvil
  let enCola = false;
  try {
    await colaFotosGuardar_({ ts, id: f.id, marco, blob: file, b64: null, nombre: nombreCompletoFam(f) });
    enCola = true;
  } catch (e) {
    console.warn('No se pudo guardar la foto en el móvil', e);
  }

  try {
    const nomCompleto = nombreCompletoFam(f);
    if (statusTitle) statusTitle.textContent = 'Aplicando plantilla navideña y logos...';
    const { dataUrl, base64 } = await componerFotoConPlantilla(file, marco, f);
    // 2) Ya enmarcada: se guarda así (ocupa menos y no hay que repetir el enmarcado)
    if (enCola) await colaFotosGuardar_({ ts, id: f.id, marco, blob: null, b64: base64, nombre: nomCompleto }).catch(() => {});
    if (previewImg) previewImg.src = dataUrl;
    if (dlLink) {
      dlLink.href = dataUrl;
      dlLink.download = `navidad2026_${f.id}_${ts}.jpg`;
      dlLink.classList.remove('hidden');
    }

    if (statusTitle) statusTitle.textContent = 'Subiendo retrato a carpeta del colegiado...';
    try {
      const r = await apiCall('subirFoto', { id: f.id, b64: base64, ts });
      if (enCola) await colaFotosBorrar_(ts).catch(() => {});
      if (!r.dup) APP.estado.nfotos[f.id] = r.n;
      delete APP.galeriasVistas[f.id]; // la galería de Censo se recargará con la foto nueva
      if (!APP.fotosPorFamiliaCache[f.id]) APP.fotosPorFamiliaCache[f.id] = [];
      APP.fotosPorFamiliaCache[f.id].push({
        id: 'local_' + ts,
        nombre: `${f.num || f.id}_${r.n}.jpg`,
        fecha: horaActual(),
        dataUrl
      });

      actualizarKPIs();
      if (APP.familiaFotoActiva && APP.familiaFotoActiva.id === f.id) activarPanelDisparoFoto();
      if (typeof renderTablaFamilias === 'function') renderTablaFamilias();

      if (statusTitle) statusTitle.textContent = `✅ Guardada en Drive y en Perfil del Colegiado (Foto #${r.n})`;
      if (statusSub) statusSub.textContent = `Carpeta: ${f.num || f.id} - ${nomCompleto}`;
      showToast(`Foto #${r.n} enmarcada y subida correctamente`, 'success');
    } catch (err) {
      if (!enCola) throw err;
      if (statusTitle) statusTitle.textContent = '📤 Foto guardada en el móvil · se subirá sola';
      if (statusSub) statusSub.textContent = `No se pudo subir ahora (${err.message}). Puedes seguir haciendo fotos.`;
      showToast('Sin conexión con Drive: la foto queda guardada en el móvil y se subirá sola', 'warning');
      programarReintentoFotos_();
    }
  } catch (err) {
    if (statusTitle) statusTitle.textContent = enCola ? '📤 Foto guardada en el móvil · se enmarcará y subirá sola' : '❌ Error al procesar o subir la foto';
    if (statusSub) statusSub.textContent = err.message;
    showToast(err.message, enCola ? 'warning' : 'error');
    if (enCola) programarReintentoFotos_();
  } finally {
    estadoBarraFoto_(false);
    pintarAvisoFotosPendientes();
  }
  refreshIcons();
}

// Reintentos automáticos: al volver la conexión, al volver a la app y al entrar
window.addEventListener('online', () => subirFotosPendientes());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') subirFotosPendientes(); });
// Aviso si se intenta cerrar mientras se está procesando una foto
window.addEventListener('beforeunload', e => {
  if (document.getElementById('fm-barra-txt')?.textContent.startsWith('Subiendo')) { e.preventDefault(); e.returnValue = ''; }
});
window.addEventListener('resize', () => { if (typeof actualizarBarraFotoMovil === 'function') actualizarBarraFotoMovil(); });
/* ---------- FIN BLOQUE: Captura, Enmarcado y Subida a Drive ---------- */

/* =====================================================================
 * FIN MÓDULO: FOTOMATÓN
 * ===================================================================== */
