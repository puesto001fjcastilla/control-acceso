/* =====================================================================
 * INICIO MÓDULO: js/media.js
 * ESCÁNER QR, PLANTILLAS OFICIALES PNG TRANSPARENTES Y TARJETAS QR 9:16
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Assets y Plantillas de Foto ---------- */
const BRAND_ASSETS = {
  codegra: null,
  cajarural: null,
  bgInvitacion: null
};

const PLANTILLAS_FOTO = {
  belen:    { src: './assets/photoframes/belen.webp',                   x: 0.254, y: 0.288, w: 0.492, h: 0.503, rot: 0 },
  bastones: { src: './assets/photoframes/bastones%20y%20bolardos.webp', x: 0.180, y: 0.201, w: 0.640, h: 0.613, rot: 0 },
  acebo:    { src: './assets/photoframes/acebo%20y%20bolas.webp',       x: 0.182, y: 0.204, w: 0.636, h: 0.582, rot: 0 },
  postal:   { src: './assets/photoframes/postal%20y%20recuerdo.webp',   x: 0.234, y: 0.264, w: 0.533, h: 0.486, rot: -0.056 }
};

function cargarImagenAsset(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function asegurarAssetsMarca() {
  if (!BRAND_ASSETS.codegra) BRAND_ASSETS.codegra = await cargarImagenAsset('./assets/logo-codegra.png');
  if (!BRAND_ASSETS.cajarural) BRAND_ASSETS.cajarural = (await cargarImagenAsset('./assets/logo-cajarural.webp')) || (await cargarImagenAsset('./assets/logo-cajarural.png'));
  if (!BRAND_ASSETS.bgInvitacion) {
    BRAND_ASSETS.bgInvitacion =
      await cargarImagenAsset('./assets/bg-invitacion.webp') ||
      await cargarImagenAsset('./assets/bg-invitacion.jpeg') ||
      await cargarImagenAsset('./assets/bg-invitacion.png');
  }
}

// Se precargan cuando la app ya está abierta y en reposo (no retrasan el arranque)
window.addEventListener('load', () => setTimeout(() => (window.requestIdleCallback || setTimeout)(asegurarAssetsMarca), 2500));
/* ---------- FIN BLOQUE: Assets y Plantillas de Foto ---------- */

/* ---------- INICIO BLOQUE: Escáner QR con Cámara ---------- */
function parsearCodigoQR(raw) {
  const clean = String(raw || '').trim();
  const parts = clean.split(':');
  return { id: parts[0].toUpperCase(), firma: parts[1] || '' };
}

/* En la PUERTA la cámara se queda abierta: lee un QR, avisa y sigue leyendo el siguiente.
   Si el móvil se bloquea o se cambia de pestaña, se vuelve a abrir sola al volver. */
const CLAVE_CAM_PUERTA = 'navidad2026_cam_puerta_fija';
const LECTOR_PUERTA = { ocupado: false, ultimo: '', ultimoTs: 0, wakeLock: null };
const PAUSA_ENTRE_LECTURAS_MS = 1000;   // tiempo para apartar el móvil del QR leído
const IGNORAR_MISMO_QR_MS = 6000;       // el mismo QR delante de la cámara no se repite

function camaraPuertaFija() { return localStorage.getItem(CLAVE_CAM_PUERTA) === '1'; }

async function mantenerPantallaEncendida_(si) {
  try {
    if (si && 'wakeLock' in navigator && !LECTOR_PUERTA.wakeLock) {
      LECTOR_PUERTA.wakeLock = await navigator.wakeLock.request('screen');
      LECTOR_PUERTA.wakeLock.addEventListener?.('release', () => { LECTOR_PUERTA.wakeLock = null; });
    } else if (!si && LECTOR_PUERTA.wakeLock) {
      await LECTOR_PUERTA.wakeLock.release();
      LECTOR_PUERTA.wakeLock = null;
    }
  } catch (e) { LECTOR_PUERTA.wakeLock = null; }
}

function avisoCamaraPuerta_(tipo, texto) {
  const el = document.getElementById('cam-puerta-aviso');
  if (!el) return;
  const estilos = {
    ok: 'bg-elfo-600/90', repetido: 'bg-amber-500/90', error: 'bg-navidad-600/90', offline: 'bg-codegra-700/90'
  };
  const iconos = { ok: '✓', repetido: '⚠️', error: '⛔', offline: '📶' };
  el.className = `absolute inset-x-0 bottom-0 z-10 px-3 py-2.5 text-white text-center text-sm font-extrabold leading-tight ${estilos[tipo] || estilos.ok}`;
  el.textContent = `${iconos[tipo] || ''} ${texto}`.trim();
  clearTimeout(LECTOR_PUERTA.tAviso);
  LECTOR_PUERTA.tAviso = setTimeout(() => {
    el.className = 'absolute inset-x-0 bottom-0 z-10 px-3 py-2 bg-black/55 text-white text-center text-xs font-bold';
    el.textContent = 'Cámara lista · acerca el siguiente QR';
  }, 2600);
}

async function lecturaPuerta_(texto) {
  const ahora = Date.now();
  if (LECTOR_PUERTA.ocupado) return;
  // El QR de la familia que está en pantalla (sumando extras) no se vuelve a procesar
  if (APP.puertaPendiente && parsearCodigoQR(texto).id === APP.puertaPendiente.id) return;
  if (texto === LECTOR_PUERTA.ultimo && ahora - LECTOR_PUERTA.ultimoTs < IGNORAR_MISMO_QR_MS) return;
  LECTOR_PUERTA.ocupado = true;
  LECTOR_PUERTA.ultimo = texto;
  LECTOR_PUERTA.ultimoTs = ahora;
  const { id } = parsearCodigoQR(texto);
  avisoCamaraPuerta_('offline', `Comprobando ${id}…`);   // solo se ve si el móvil no lo puede decidir solo
  // No esperamos al servidor: el resultado sale al instante y el servidor confirma por detrás
  procesarLecturaPuerta(texto).catch(() => {});
  setTimeout(() => { LECTOR_PUERTA.ocupado = false; LECTOR_PUERTA.ultimoTs = Date.now(); }, PAUSA_ENTRE_LECTURAS_MS);
}

async function toggleCamara(modo) {
  const box = document.getElementById(`box-cam-${modo}`);
  const txt = document.getElementById(`txt-cam-${modo}`);
  const containerId = `qr-reader-${modo}`;

  if (APP.scanners[modo]) {
    if (modo === 'puerta') localStorage.removeItem(CLAVE_CAM_PUERTA);   // la cierra la persona: no se reabre sola
    await detenerCamaras();
    return;
  }
  return abrirCamara_(modo);
}

async function abrirCamara_(modo) {
  const box = document.getElementById(`box-cam-${modo}`);
  const txt = document.getElementById(`txt-cam-${modo}`);
  const containerId = `qr-reader-${modo}`;
  if (!box || APP.scanners[modo] || APP.abriendoCamara) return;
  APP.abriendoCamara = true;

  await detenerCamaras();
  box.classList.remove('hidden');
  txt.textContent = 'Cerrar Cámara';

  try {
    await cargarLibreria(LIB_LECTOR_QR, 'Html5Qrcode');
    if (!APP.scanners || box.classList.contains('hidden')) return; // se cerró mientras cargaba
    // Lector nativo del móvil (mucho más rápido en Android) y solo códigos QR
    const html5QrCode = new Html5Qrcode(containerId, {
      verbose: false,
      formatsToSupport: [0],   // Html5QrcodeSupportedFormats.QR_CODE
      experimentalFeatures: { useBarCodeDetectorIfSupported: true }
    });
    APP.scanners[modo] = html5QrCode;
    await html5QrCode.start(
      { facingMode: 'environment' },
      {
        fps: 15,
        // Zona de lectura amplia: no hace falta centrar el QR
        qrbox: (w, h) => { const l = Math.floor(Math.min(w, h) * 0.8); return { width: l, height: l }; }
      },
      async (decodedText) => {
        if (modo === 'puerta') return lecturaPuerta_(decodedText);   // sigue abierta
        await detenerCamaras();
        procesarLecturaFoto(decodedText);
      },
      () => {}
    );
    if (modo === 'puerta') {
      localStorage.setItem(CLAVE_CAM_PUERTA, '1');
      LECTOR_PUERTA.ocupado = false;
      avisoCamaraPuerta_('ok', '');
      const el = document.getElementById('cam-puerta-aviso');
      if (el) { el.className = 'absolute inset-x-0 bottom-0 z-10 px-3 py-2 bg-black/55 text-white text-center text-xs font-bold'; el.textContent = 'Cámara lista · se queda abierta para el siguiente QR'; }
      mantenerPantallaEncendida_(true);
    }
  } catch (err) {
    box.classList.add('hidden');
    txt.textContent = modo === 'puerta' ? 'Activar Cámara' : 'Escanear QR';
    try { APP.scanners[modo]?.clear(); } catch (e) {}
    APP.scanners[modo] = null;
    if (modo === 'puerta') localStorage.removeItem(CLAVE_CAM_PUERTA);
    showToast('No se pudo acceder a la cámara. Revisa los permisos del navegador.', 'error');
  } finally {
    APP.abriendoCamara = false;
  }
}

/** Reabre la cámara de la puerta si estaba abierta (al volver a la pestaña o desbloquear el móvil). */
function reabrirCamaraPuertaSiToca() {
  if (APP.tabActual !== 'puerta' || !camaraPuertaFija() || APP.scanners.puerta || document.hidden) return;
  if (!APP.user && !APP.demoMode) return;
  setTimeout(() => {
    if (APP.tabActual === 'puerta' && !APP.scanners.puerta && !document.hidden) abrirCamara_('puerta');
  }, 350);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // El móvil corta la cámara al bloquearse: la cerramos bien y la reabrimos al volver.
    if (APP.scanners.puerta) detenerCamaras();
  } else {
    reabrirCamaraPuertaSiToca();
  }
});

async function detenerCamaras() {
  mantenerPantallaEncendida_(false);
  for (const modo of ['puerta', 'fotos']) {
    if (APP.scanners[modo]) {
      try {
        await APP.scanners[modo].stop();
        APP.scanners[modo].clear();
      } catch (e) {}
      APP.scanners[modo] = null;
    }
    const box = document.getElementById(`box-cam-${modo}`);
    const txt = document.getElementById(`txt-cam-${modo}`);
    if (box) box.classList.add('hidden');
    if (txt) txt.textContent = modo === 'puerta' ? 'Activar Cámara' : 'Escanear QR';
  }
}
/* ---------- FIN BLOQUE: Escáner QR con Cámara ---------- */

/* ---------- INICIO BLOQUE: Utilidades de Dibujo en Canvas ---------- */
function dibujarLogosRealesEnCanvas(ctx, xCenter, yTop, maxTotalWidth, maxHeight) {
  const imgCod = BRAND_ASSETS.codegra;
  const imgCaj = BRAND_ASSETS.cajarural;
  if (!imgCod && !imgCaj) return;

  const gap = Math.round(maxTotalWidth * 0.09);
  const slotW = (maxTotalWidth - gap) / 2;

  if (imgCod) {
    const ratio = Math.min(slotW / imgCod.width, maxHeight / imgCod.height);
    const w = imgCod.width * ratio;
    const h = imgCod.height * ratio;
    ctx.drawImage(imgCod, xCenter - gap / 2 - w, yTop + (maxHeight - h) / 2, w, h);
  }

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(xCenter - 1, yTop + maxHeight * 0.18, 2, maxHeight * 0.64);

  if (imgCaj) {
    const ratio = Math.min(slotW / imgCaj.width, (maxHeight * 0.85) / imgCaj.height);
    const w = imgCaj.width * ratio;
    const h = imgCaj.height * ratio;
    ctx.drawImage(imgCaj, xCenter + gap / 2, yTop + (maxHeight - h) / 2, w, h);
  }
}

/** Dibuja un texto centrado reduciendo el tamaño o dividiendo en 2 líneas si es muy largo. */
function dibujarTextoAjustado(ctx, texto, cx, yBase, maxWidth, fontSizeInicial, fontFamily, color) {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  let size = fontSizeInicial;
  ctx.font = `800 ${size}px ${fontFamily}`;

  while (ctx.measureText(texto).width > maxWidth && size > 20) {
    size -= 1;
    ctx.font = `800 ${size}px ${fontFamily}`;
  }

  if (ctx.measureText(texto).width > maxWidth && texto.includes(' ')) {
    const palabras = texto.split(' ');
    let mejorCorte = 1;
    let menorDiff = Infinity;
    for (let i = 1; i < palabras.length; i++) {
      const l1 = palabras.slice(0, i).join(' ');
      const l2 = palabras.slice(i).join(' ');
      const diff = Math.abs(l1.length - l2.length);
      if (diff < menorDiff) { menorDiff = diff; mejorCorte = i; }
    }
    const linea1 = palabras.slice(0, mejorCorte).join(' ');
    const linea2 = palabras.slice(mejorCorte).join(' ');
    ctx.font = `800 22px ${fontFamily}`;
    ctx.fillText(linea1, cx, yBase - 12);
    ctx.fillText(linea2, cx, yBase + 14);
    return 2;
  }

  ctx.fillText(texto, cx, yBase);
  return 1;
}

function dibujarFotoCoverEnRect(ctx, img, dx, dy, dw, dh) {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) * 0.35;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}
/* ---------- FIN BLOQUE: Utilidades de Dibujo en Canvas ---------- */

/* ---------- INICIO BLOQUE: Composición de Fotos con Marco PNG (2048px / 0.94) ---------- */
async function componerFotoConPlantilla(file, marco) {
  const fotoUser = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo leer la foto'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Error leyendo el archivo'));
    reader.readAsDataURL(file);
  });

  if (!marco || marco === 'ninguno' || !PLANTILLAS_FOTO[marco]) {
    const maxSide = 2048;
    let iw = fotoUser.width, ih = fotoUser.height;
    if (iw > maxSide || ih > maxSide) {
      if (iw > ih) { ih = Math.round((ih * maxSide) / iw); iw = maxSide; }
      else { iw = Math.round((iw * maxSide) / ih); ih = maxSide; }
    }
    const c = document.createElement('canvas');
    c.width = iw; c.height = ih;
    c.getContext('2d').drawImage(fotoUser, 0, 0, iw, ih);
    const dataUrl = c.toDataURL('image/jpeg', 0.94);
    return { dataUrl, base64: dataUrl.split(',')[1] };
  }

  const cfg = PLANTILLAS_FOTO[marco];
  const tplImg = await cargarImagenAsset(cfg.src);
  if (!tplImg) throw new Error(`No se encontró la plantilla ${cfg.src} en GitHub`);

  const W = Math.min(2048, tplImg.width);
  const H = Math.round((W * tplImg.height) / tplImg.width);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  const bx = W * cfg.x;
  const by = H * cfg.y;
  const bw = W * cfg.w;
  const bh = H * cfg.h;

  ctx.save();
  if (cfg.rot) {
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    ctx.translate(cx, cy);
    ctx.rotate(cfg.rot);
    dibujarFotoCoverEnRect(ctx, fotoUser, -bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
  } else {
    dibujarFotoCoverEnRect(ctx, fotoUser, bx - 4, by - 4, bw + 8, bh + 8);
  }
  ctx.restore();

  ctx.drawImage(tplImg, 0, 0, W, H);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  return { dataUrl, base64: dataUrl.split(',')[1] };
}
/* ---------- FIN BLOQUE: Composición de Fotos con Marco PNG (2048px / 0.94) ---------- */

/* ---------- INICIO BLOQUE: Generación de Tarjeta QR 9:16 (720x1280) ---------- */
let PETICION_FIRMAS = null; // una sola petición al servidor aunque se pulse varias veces

async function obtenerFirmaFamilia(id) {
  if (APP.firmasCache[id]) return APP.firmasCache[id];
  if (!PETICION_FIRMAS) {
    const ids = APP.familias.map(f => f.id);
    if (!ids.includes(id)) ids.push(id);
    PETICION_FIRMAS = apiCall('firmas', ids)
      .then(map => { Object.assign(APP.firmasCache, map || {}); })
      .finally(() => { PETICION_FIRMAS = null; });
  }
  await PETICION_FIRMAS;
  if (APP.firmasCache[id]) return APP.firmasCache[id];
  // Familia nueva que no estaba en la última petición: la pedimos sola.
  const map = await apiCall('firmas', [id]);
  Object.assign(APP.firmasCache, map || {});
  return APP.firmasCache[id];
}

/** Descarga en segundo plano las firmas de todo el censo (solo quien puede ver tarjetas QR).
 *  Así abrir una tarjeta es inmediato y la puerta puede comprobar QR sin conexión. */
function precargarFirmas() {
  if (!APP.user || !(esAdmin() || tienePermiso(['exportar', 'correos']))) return;
  const falta = APP.familias.some(f => !APP.firmasCache[f.id]);
  if (!falta || PETICION_FIRMAS) return;
  obtenerFirmaFamilia(APP.familias[0]?.id).catch(() => { /* se reintentará al pulsar */ });
}

// Tarjetas ya dibujadas (se rehacen solas si cambian los datos de la familia).
const CACHE_TARJETAS = {};

async function generarTarjetaInvitacionBase64(fam) {
  const firmaGuardada = await obtenerFirmaFamilia(fam.id);
  const clave = JSON.stringify([fam.id, fam.num, fam.nombre, fam.apellidos, fam.kids, fam.extraNinos, fam.extraAdultos, firmaGuardada]);
  const previa = CACHE_TARJETAS[fam.id];
  if (previa && previa.clave === clave) return previa.resultado;
  const resultado = await dibujarTarjetaInvitacion_(fam);
  CACHE_TARJETAS[fam.id] = { clave, resultado };
  return resultado;
}

async function dibujarTarjetaInvitacion_(fam) {
  await asegurarAssetsMarca();

  const firma = await obtenerFirmaFamilia(fam.id);
  const qrPayload = `${fam.id}:${firma}`;

  await cargarLibreria(LIB_GENERADOR_QR, 'QRCode');
  const holder = document.getElementById('hidden-qr-canvas');
  holder.innerHTML = '';
  new QRCode(holder, {
    text: qrPayload,
    width: 280,
    height: 280,
    colorDark: '#0F2958',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });

  await new Promise(r => setTimeout(r, 60));
  const qrCanvas = holder.querySelector('canvas');

  // Proporción exacta 9:16 (720 x 1280)
  const W = 720;
  const H = 1280;
  const card = document.createElement('canvas');
  card.width = W;
  card.height = H;
  const ctx = card.getContext('2d');

  // 1. Fondo real a pantalla completa (9:16)
  if (BRAND_ASSETS.bgInvitacion) {
    dibujarFotoCoverEnRect(ctx, BRAND_ASSETS.bgInvitacion, 0, 0, W, H);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#BBD6EA');
    bgGrad.addColorStop(0.55, '#E4F0F9');
    bgGrad.addColorStop(1, '#F8FBFE');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. ÚNICA barra superior de logos (Codegra | Caja Rural Granada)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.shadowColor = 'rgba(15, 41, 88, 0.10)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(110, 44, W - 220, 74, 99);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  dibujarLogosRealesEnCanvas(ctx, W / 2, 52, 430, 58);

  // 3. Título limpio en el cielo azul
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15, 41, 88, 0.22)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.font = '700 44px "Fredoka", sans-serif';
  ctx.fillText('Fiesta Infantil Navideña', W / 2, 186);
  ctx.shadowColor = 'transparent';

  // Pastilla limpia "Navidad 2026"
  ctx.fillStyle = '#C81E2B';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 108, 204, 216, 36, 99);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Fredoka", sans-serif';
  ctx.fillText('Navidad 2026', W / 2, 229);

  // 4. Datos de la familia en el cielo despejado
  const nombreColegiado = nombreCompletoFam(fam);
  ctx.fillStyle = '#C81E2B';
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Invitación para la familia de', W / 2, 276);

  const lineas = dibujarTextoAjustado(
    ctx,
    nombreColegiado,
    W / 2,
    314,
    W - 190,
    27,
    '"Plus Jakarta Sans", sans-serif',
    '#0F2958'
  );
  const yNumCol = lineas === 2 ? 354 : 344;

  ctx.fillStyle = '#334155';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(fam.num ? `Colegiado/a nº ${fam.num}` : `Código ${fam.id}`, W / 2, yNumCol);

  // 5. Tarjeta blanca para el QR
  const qrSize = 276;
  const qrPad = 20;
  const qrBoxSize = qrSize + qrPad * 2;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = yNumCol + 18;

  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15, 41, 88, 0.16)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.stroke();

  if (qrCanvas) {
    ctx.drawImage(qrCanvas, qrBoxX + qrPad, qrBoxY + qrPad, qrSize, qrSize);
  }

  // 6. Píldora verde "Niños y niñas: N" + nombres
  const kids = Array.isArray(fam.kids) ? fam.kids.filter(Boolean) : [];
  const totalNinos = kids.length + Number(fam.extraNinos || 0);
  const yPill = qrBoxY + qrBoxSize + 18;

  ctx.fillStyle = '#1E7A3B';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 140, yPill, 280, 36, 99);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Niños y niñas: ${totalNinos}`, W / 2, yPill + 24);

  // Nombres de los menores justo debajo
  ctx.fillStyle = '#0F2958';
  const yKids = yPill + 60;
  if (kids.length === 0) {
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Sin menores registrados', W / 2, yKids);
  } else if (kids.length <= 2) {
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kids.join('  ·  '), W / 2, yKids);
  } else {
    const mitad = Math.ceil(kids.length / 2);
    ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kids.slice(0, mitad).join('  ·  '), W / 2, yKids - 4);
    ctx.fillText(kids.slice(mitad).join('  ·  '), W / 2, yKids + 18);
  }

  /* ---------- INICIO BLOQUE: 7. Aviso destacado inferior (QR Entrada + Foto) ---------- */
  const avisoW = W - 64;
  const avisoH = 116;
  const avisoX = 32;
  const avisoY = H - 134;

  // Fondo blanco casi sólido para máximo contraste sobre la mesa
  ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
  ctx.shadowColor = 'rgba(15, 41, 88, 0.25)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(avisoX, avisoY, avisoW, avisoH, 20);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Borde rojo bien visible
  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(avisoX, avisoY, avisoW, avisoH, 20);
  ctx.stroke();

  // Texto principal grande y claro
  ctx.textAlign = 'center';
  ctx.fillStyle = '#C81E2B';
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('⚠️ CONSERVA ESTE QR · IMPRESCINDIBLE', W / 2, avisoY + 34);

  ctx.fillStyle = '#0F2958';
  ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Necesario para la ENTRADA y para la/s foto/s  ·  ID: ${fam.id}`, W / 2, avisoY + 64);

  // Aviso de imagen: usar el QR en el puesto de fotos = autorizar la foto
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('📸 Al presentar este QR en el puesto de fotos autorizáis la foto de vuestra familia', W / 2, avisoY + 92);
  /* ---------- FIN BLOQUE: 7. Aviso destacado inferior (QR Entrada + Foto) ---------- */

  const dataUrl = card.toDataURL('image/png');
  return { dataUrl, base64: dataUrl.split(',')[1] };
}
/* ---------- FIN BLOQUE: Generación de Tarjeta QR 9:16 (720x1280) ---------- */

/* =====================================================================
 * FIN MÓDULO: js/media.js
 * ===================================================================== */
