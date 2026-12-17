/* =====================================================================
 * ESCÁNER QR, PLANTILLAS OFICIALES PNG TRANSPARENTES Y TARJETAS QR 9:16
 * ===================================================================== */
const BRAND_ASSETS = {
  codegra: null,
  cajarural: null
};

const PLANTILLAS_FOTO = {
  belen:    { src: './assets/photoframes/belen.png',                   x: 0.258, y: 0.292, w: 0.484, h: 0.495, rot: 0 },
  bastones: { src: './assets/photoframes/bastones%20y%20bolardos.png', x: 0.184, y: 0.205, w: 0.632, h: 0.605, rot: 0 },
  acebo:    { src: './assets/photoframes/acebo%20y%20bolas.png',       x: 0.192, y: 0.214, w: 0.616, h: 0.562, rot: 0 },
  postal:   { src: './assets/photoframes/postal%20y%20recuerdo.png',   x: 0.238, y: 0.268, w: 0.525, h: 0.478, rot: -0.056 }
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
  if (!BRAND_ASSETS.cajarural) BRAND_ASSETS.cajarural = await cargarImagenAsset('./assets/logo-cajarural.png');
}

document.addEventListener('DOMContentLoaded', asegurarAssetsMarca);

/* ---------- Escáner QR con cámara ---------- */
function parsearCodigoQR(raw) {
  const clean = String(raw || '').trim();
  const parts = clean.split(':');
  return { id: parts[0].toUpperCase(), firma: parts[1] || '' };
}

async function toggleCamara(modo) {
  const box = document.getElementById(`box-cam-${modo}`);
  const txt = document.getElementById(`txt-cam-${modo}`);
  const containerId = `qr-reader-${modo}`;

  if (APP.scanners[modo]) {
    await detenerCamaras();
    return;
  }

  await detenerCamaras();
  box.classList.remove('hidden');
  txt.textContent = 'Cerrar Cámara';

  try {
    const html5QrCode = new Html5Qrcode(containerId);
    APP.scanners[modo] = html5QrCode;
    await html5QrCode.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      async (decodedText) => {
        await detenerCamaras();
        if (modo === 'puerta') procesarLecturaPuerta(decodedText);
        else procesarLecturaFoto(decodedText);
      },
      () => {}
    );
  } catch (err) {
    box.classList.add('hidden');
    txt.textContent = modo === 'puerta' ? 'Activar Cámara' : 'Escanear QR';
    APP.scanners[modo] = null;
    showToast('No se pudo acceder a la cámara. Revisa los permisos del navegador.', 'error');
  }
}

async function detenerCamaras() {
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

/* ---------- Elementos gráficos para la tarjeta QR 9:16 ---------- */
function dibujarLogosRealesEnCanvas(ctx, xCenter, yTop, maxTotalWidth, maxHeight) {
  const imgCod = BRAND_ASSETS.codegra;
  const imgCaj = BRAND_ASSETS.cajarural;

  if (!imgCod && !imgCaj) return;

  const gap = Math.round(maxTotalWidth * 0.08);
  const slotW = (maxTotalWidth - gap) / 2;

  if (imgCod) {
    const ratio = Math.min(slotW / imgCod.width, maxHeight / imgCod.height);
    const w = imgCod.width * ratio;
    const h = imgCod.height * ratio;
    const x = xCenter - gap / 2 - w;
    const y = yTop + (maxHeight - h) / 2;
    ctx.drawImage(imgCod, x, y, w, h);
  }

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(xCenter - 1, yTop + maxHeight * 0.16, 2, maxHeight * 0.68);

  if (imgCaj) {
    const ratio = Math.min(slotW / imgCaj.width, (maxHeight * 0.86) / imgCaj.height);
    const w = imgCaj.width * ratio;
    const h = imgCaj.height * ratio;
    const x = xCenter + gap / 2;
    const y = yTop + (maxHeight - h) / 2;
    ctx.drawImage(imgCaj, x, y, w, h);
  }
}

function dibujarBordePespunteNavideno(ctx, W, H) {
  // Borde exterior blanco
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 16, W, 16);
  ctx.fillRect(0, 0, 16, H);
  ctx.fillRect(W - 16, 0, 16, H);

  // Trazos alternos rojo / azul marino estilo ticket navideño
  const step = 28;
  const drawDash = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  for (let x = 18; x < W - 18; x += step) {
    const idx = Math.floor((x - 18) / step);
    const col = idx % 2 === 0 ? '#C81E2B' : '#0F2958';
    drawDash(x, 5, 16, 6, col);
    drawDash(x, H - 11, 16, 6, col);
  }
  for (let y = 18; y < H - 18; y += step) {
    const idx = Math.floor((y - 18) / step);
    const col = idx % 2 === 0 ? '#C81E2B' : '#0F2958';
    drawDash(5, y, 6, 16, col);
    drawDash(W - 11, y, 6, 16, col);
  }
}

function dibujarCopoNieve(ctx, cx, cy, r, alpha = 0.9) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.58); ctx.lineTo(-r * 0.26, -r * 0.82);
    ctx.moveTo(0, -r * 0.58); ctx.lineTo(r * 0.26, -r * 0.82);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function dibujarEstrellaDestello(ctx, cx, cy, r, color = '#EAB308') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r * 0.65, cy - r * 0.65); ctx.lineTo(cx + r * 0.65, cy + r * 0.65);
  ctx.moveTo(cx + r * 0.65, cy - r * 0.65); ctx.lineTo(cx - r * 0.65, cy + r * 0.65);
  ctx.stroke();
  ctx.restore();
}

function dibujarAcebo(ctx, cx, cy, flip = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flip, 1);

  [-0.45, 0.35].forEach((ang, idx) => {
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = idx === 0 ? '#1E6B40' : '#2E8B57';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(16, -14, 32, -5);
    ctx.quadraticCurveTo(28, 4, 38, 9);
    ctx.quadraticCurveTo(20, 14, 0, 0);
    ctx.fill();
    ctx.restore();
  });

  ctx.fillStyle = '#C81E2B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  [[0, 0], [7, 4], [3, -5]].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function dibujarBastonCaramelo(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.24);

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, -14);
  ctx.arc(15, -14, 15, Math.PI, 0, false);
  ctx.stroke();

  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 14;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5.5;
  for (let y = -45; y <= 55; y += 14) {
    ctx.beginPath();
    ctx.moveTo(-25, y);
    ctx.lineTo(45, y - 14);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* =====================================================================
 * COMPOSICIÓN DE FOTOS CON MARCO PNG TRANSPARENTE (FOTO DEBAJO, MARCO ENCIMA)
 * ===================================================================== */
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
    const maxSide = 1600;
    let iw = fotoUser.width, ih = fotoUser.height;
    if (iw > maxSide || ih > maxSide) {
      if (iw > ih) { ih = Math.round((ih * maxSide) / iw); iw = maxSide; }
      else { iw = Math.round((iw * maxSide) / ih); ih = maxSide; }
    }
    const c = document.createElement('canvas');
    c.width = iw; c.height = ih;
    c.getContext('2d').drawImage(fotoUser, 0, 0, iw, ih);
    const dataUrl = c.toDataURL('image/jpeg', 0.88);
    return { dataUrl, base64: dataUrl.split(',')[1] };
  }

  const cfg = PLANTILLAS_FOTO[marco];
  const tplImg = await cargarImagenAsset(cfg.src);
  if (!tplImg) throw new Error(`No se encontró la plantilla ${cfg.src} en GitHub`);

  const W = Math.min(1600, tplImg.width);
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

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  return { dataUrl, base64: dataUrl.split(',')[1] };
}

/* =====================================================================
 * TARJETA QR 9:16 (720 x 1280) — ESTILO FIESTA INFANTIL NAVIDEÑA 2026
 * ===================================================================== */
async function obtenerFirmaFamilia(id) {
  if (APP.firmasCache[id]) return APP.firmasCache[id];
  const ids = APP.familias.map(f => f.id);
  if (!ids.includes(id)) ids.push(id);
  const map = await apiCall('firmas', ids);
  Object.assign(APP.firmasCache, map);
  return APP.firmasCache[id];
}

async function generarTarjetaInvitacionBase64(fam) {
  await asegurarAssetsMarca();

  const firma = await obtenerFirmaFamilia(fam.id);
  const qrPayload = `${fam.id}:${firma}`;

  const holder = document.getElementById('hidden-qr-canvas');
  holder.innerHTML = '';
  new QRCode(holder, {
    text: qrPayload,
    width: 310,
    height: 310,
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

  // 1. Fondo celeste invernal
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#CFE3F3');
  bgGrad.addColorStop(0.38, '#E6F1FA');
  bgGrad.addColorStop(0.75, '#EBF4FC');
  bgGrad.addColorStop(1, '#DCEBF8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Halos suaves de nieve / bokeh
  [
    [120, 175, 55, 0.38], [600, 195, 65, 0.34], [140, 390, 48, 0.32],
    [590, 420, 52, 0.30], [110, 860, 62, 0.28], [610, 960, 70, 0.26]
  ].forEach(([bx, by, br, ba]) => {
    ctx.fillStyle = `rgba(255, 255, 255, ${ba})`;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  });

  dibujarCopoNieve(ctx, 92, 165, 24, 0.9);
  dibujarCopoNieve(ctx, 632, 225, 22, 0.9);
  dibujarCopoNieve(ctx, 88, 360, 16, 0.85);
  dibujarEstrellaDestello(ctx, 435, 160, 10, '#D97706');
  dibujarEstrellaDestello(ctx, 130, 260, 8, '#C81E2B');
  dibujarEstrellaDestello(ctx, 595, 375, 9, '#D97706');
  dibujarEstrellaDestello(ctx, 105, 810, 9, '#D97706');
  dibujarEstrellaDestello(ctx, 620, 980, 10, '#C81E2B');

  // 2. Borde perimetral estilo ticket navideño
  dibujarBordePespunteNavideno(ctx, W, H);

  // 3. Cabecera con los 2 logos reales (Codegra + Caja Rural Granada)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath(); ctx.roundRect(52, 34, W - 104, 88, 22); ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.stroke();
  dibujarLogosRealesEnCanvas(ctx, W / 2, 42, 540, 72);

  // 4. Rótulo principal estilo cartel: "FIESTA / Infantil / NAVIDEÑA"
  ctx.save();
  ctx.translate(W / 2, 276);
  dibujarAcebo(ctx, -245, 42, -1);
  dibujarAcebo(ctx, 245, 42, 1);

  // "FIESTA"
  ctx.save();
  ctx.translate(-92, -92);
  ctx.rotate(-0.11);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(-88, -28, 176, 54, 16); ctx.fill();
  ctx.fillStyle = '#C81E2B';
  ctx.beginPath(); ctx.roundRect(-82, -22, 164, 42, 12); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FIESTA', 0, 9);
  ctx.restore();

  // "Infantil"
  ctx.save();
  ctx.rotate(-0.05);
  ctx.font = 'bold 104px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#8F111B';
  ctx.lineWidth = 24;
  ctx.strokeText('Infantil', -14, 12);
  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 20;
  ctx.strokeText('Infantil', -14, 5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Infantil', -14, 5);
  ctx.restore();

  dibujarBastonCaramelo(ctx, 200, -34);

  // "NAVIDEÑA"
  ctx.save();
  ctx.translate(0, 68);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#8F111B';
  ctx.beginPath(); ctx.roundRect(-224, -30, 448, 70, 22); ctx.fill();
  ctx.fillStyle = '#C81E2B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(-224, -36, 448, 70, 22); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 50px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NAVIDEÑA', 0, 15);
  ctx.restore();
  ctx.restore();

  // 5. Franja blanca de nieve + rótulo "Navidad 2026"
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(42, 412, W - 84, 96, 32);
  ctx.fill();

  ctx.save();
  ctx.font = 'bold 62px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 18;
  ctx.strokeText('Navidad 2026', W / 2, 480);
  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 8;
  ctx.strokeText('Navidad 2026', W / 2, 480);
  ctx.fillStyle = '#C81E2B';
  ctx.fillText('Navidad 2026', W / 2, 480);
  ctx.restore();

  // 6. Datos de la familia
  const nombreColegiado = nombreCompletoFam(fam);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#C81E2B';
  ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Invitación para la familia de', W / 2, 548);

  ctx.fillStyle = '#0F2958';
  ctx.font = 'bold 31px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(nombreColegiado.slice(0, 38), W / 2, 592);

  ctx.fillStyle = '#475569';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(fam.num ? `Colegiado/a nº ${fam.num}` : `Código ${fam.id}`, W / 2, 624);

  // 7. Tarjeta blanca central con borde rojo para el QR
  const qrBoxSize = 368;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 656;

  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15, 41, 88, 0.14)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.stroke();

  if (qrCanvas) {
    ctx.drawImage(qrCanvas, (W - 310) / 2, qrBoxY + 29, 310, 310);
  }

  // 8. Píldora verde "Niños y niñas: N" + nombres
  const kids = Array.isArray(fam.kids) ? fam.kids.filter(Boolean) : [];
  const totalNinos = kids.length + Number(fam.extraNinos || 0);

  ctx.fillStyle = '#1E7A3B';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 190, 1054, 380, 44, 99);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Niños y niñas: ${totalNinos}`, W / 2, 1084);

  ctx.fillStyle = '#0F2958';
  if (kids.length === 0) {
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Sin menores registrados', W / 2, 1134);
  } else if (kids.length <= 2) {
    ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kids.join('  ·  '), W / 2, 1134);
  } else {
    const mitad = Math.ceil(kids.length / 2);
    const l1 = kids.slice(0, mitad).join('  ·  ');
    const l2 = kids.slice(mitad).join('  ·  ');
    ctx.font = 'bold 18.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(l1, W / 2, 1126);
    ctx.fillText(l2, W / 2, 1154);
  }

  // 9. Pie con logos reales + validez
  dibujarLogosRealesEnCanvas(ctx, W / 2, 1176, 300, 44);

  ctx.fillStyle = '#475569';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Válida para un solo acceso · ${fam.id}`, W / 2, 1244);

  const dataUrl = card.toDataURL('image/png');
  return { dataUrl, base64: dataUrl.split(',')[1] };
}
