/* =====================================================================
 * ESCÁNER QR, TARJETAS DE INVITACIÓN (ESTILO CARTEL) Y MARCOS CON LOGOS
 * ===================================================================== */
const BRAND_ASSETS = {
  codegra: null,
  cajarural: null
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

/* Estampa los 2 logotipos reales de /assets (Codegra + Caja Rural Granada) */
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
  ctx.fillRect(xCenter - 1, yTop + maxHeight * 0.15, 2, maxHeight * 0.7);

  if (imgCaj) {
    const ratio = Math.min(slotW / imgCaj.width, (maxHeight * 0.85) / imgCaj.height);
    const w = imgCaj.width * ratio;
    const h = imgCaj.height * ratio;
    const x = xCenter + gap / 2;
    const y = yTop + (maxHeight - h) / 2;
    ctx.drawImage(imgCaj, x, y, w, h);
  }
}

/* Elementos ilustrados del cartel: copos, estrellas, acebo y bastón de caramelo */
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

  // Dos hojas dentadas verde bosque
  [-0.45, 0.35].forEach((ang, idx) => {
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = idx === 0 ? '#1E6B40' : '#2E8B57';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(18, -16, 36, -6);
    ctx.quadraticCurveTo(32, 4, 42, 10);
    ctx.quadraticCurveTo(22, 16, 0, 0);
    ctx.fill();
    ctx.restore();
  });

  // Tres bayas rojas
  ctx.fillStyle = '#C81E2B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  [[0, 0], [8, 5], [3, -6]].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.restore();
}

function dibujarBastonCaramelo(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.22);

  // Contorno blanco pegatina
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(0, -14);
  ctx.arc(16, -14, 16, Math.PI, 0, false);
  ctx.stroke();

  // Base roja
  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 16;
  ctx.stroke();

  // Rayas blancas inclinadas
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  for (let y = -45; y <= 60; y += 16) {
    ctx.beginPath();
    ctx.moveTo(-25, y);
    ctx.lineTo(45, y - 14);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* =====================================================================
 * COMPOSICIÓN DE FOTOS DEL FOTOMATÓN CON PLANTILLAS NAVIDEÑAS Y LOGOS
 * ===================================================================== */
async function componerFotoConPlantilla(file, marco, fam) {
  await asegurarAssetsMarca();

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1600;
        let iw = img.width, ih = img.height;
        if (iw > maxSide || ih > maxSide) {
          if (iw > ih) { ih = Math.round((ih * maxSide) / iw); iw = maxSide; }
          else { iw = Math.round((iw * maxSide) / ih); ih = maxSide; }
        }

        if (marco === 'ninguno') {
          const c = document.createElement('canvas');
          c.width = iw; c.height = ih;
          c.getContext('2d').drawImage(img, 0, 0, iw, ih);
          const dataUrl = c.toDataURL('image/jpeg', 0.88);
          return resolve({ dataUrl, base64: dataUrl.split(',')[1] });
        }

        const pad = Math.round(Math.min(iw, ih) * 0.055);
        const footerH = Math.round(Math.max(165, Math.min(iw, ih) * 0.22));
        const W = iw + pad * 2;
        const H = ih + pad + footerH;

        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        if (marco === 'bastones') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, W, H);
          ctx.save();
          ctx.fillStyle = '#C81E2B';
          const step = Math.round(pad * 1.15);
          for (let x = -H; x < W + H; x += step * 2) {
            ctx.beginPath();
            ctx.moveTo(x, 0); ctx.lineTo(x + step, 0);
            ctx.lineTo(x + step - H, H); ctx.lineTo(x - H, H);
            ctx.closePath(); ctx.fill();
          }
          ctx.restore();
        } else if (marco === 'navidad') {
          const g = ctx.createLinearGradient(0, 0, W, H);
          g.addColorStop(0, '#1E6B40'); g.addColorStop(0.5, '#2E8B57'); g.addColorStop(1, '#1E6B40');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        } else {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, '#DCEAF8'); g.addColorStop(1, '#FFFFFF');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, W, H);
        }

        const faldY = pad + ih;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(pad * 0.45, faldY, W - pad * 0.9, footerH - pad * 0.45);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(pad - 6, pad - 6, iw + 12, ih + 12);
        ctx.drawImage(img, pad, pad, iw, ih);

        if (marco === 'bastones') {
          const rBol = Math.round(pad * 0.55);
          [[pad, pad], [W - pad, pad], [pad, faldY], [W - pad, faldY]].forEach(([bx, by]) => {
            ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(bx, by, rBol + 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#C81E2B'; ctx.beginPath(); ctx.arc(bx, by, rBol, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#FBBF24'; ctx.beginPath(); ctx.arc(bx, by, rBol * 0.42, 0, Math.PI * 2); ctx.fill();
          });
          dibujarCopoNieve(ctx, pad + 38, pad + 38, 22);
          dibujarCopoNieve(ctx, W - pad - 38, pad + 38, 22);
        } else if (marco === 'navidad') {
          [
            { x: pad + 55, r: 22, c: '#C81E2B' },
            { x: pad + 110, r: 16, c: '#F59E0B' },
            { x: W - pad - 55, r: 22, c: '#C81E2B' },
            { x: W - pad - 110, r: 16, c: '#F59E0B' }
          ].forEach(b => {
            ctx.strokeStyle = '#FBBF24'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(b.x, pad); ctx.lineTo(b.x, pad + 26); ctx.stroke();
            ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, pad + 26 + b.r, b.r, 0, Math.PI * 2); ctx.fill();
          });
          dibujarCopoNieve(ctx, W / 2, pad + 36, 20);
        }

        const pillW = Math.min(W * 0.56, 440);
        const pillH = Math.round(footerH * 0.24);
        const pillX = (W - pillW) / 2;
        const pillY = faldY - pillH * 0.55;

        ctx.fillStyle = '#8F111B';
        ctx.beginPath(); ctx.roundRect(pillX, pillY + 4, pillW, pillH, 99); ctx.fill();

        ctx.fillStyle = '#C81E2B';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.roundRect(pillX, pillY, pillW, pillH, 99); ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `bold ${Math.round(pillH * 0.54)}px "Fredoka", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('Fiesta Infantil Navideña 2026', W / 2, pillY + pillH * 0.68);

        if (marco === 'polaroid' && fam) {
          ctx.fillStyle = '#004A99';
          ctx.font = `bold ${Math.round(footerH * 0.12)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(`${fam.nombre}${fam.num ? ' · Col. ' + fam.num : ''}`, W / 2, pillY + pillH + Math.round(footerH * 0.16));
        }

        const logoY = faldY + footerH * (marco === 'polaroid' ? 0.35 : 0.24);
        const logoMaxH = footerH * (marco === 'polaroid' ? 0.52 : 0.62);
        dibujarLogosRealesEnCanvas(ctx, W / 2, logoY, W * 0.78, logoMaxH);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve({ dataUrl, base64: dataUrl.split(',')[1] });
      };
      img.onerror = () => reject(new Error('No se pudo leer la imagen'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('Error leyendo archivo'));
    reader.readAsDataURL(file);
  });
}

/* =====================================================================
 * TARJETA DE INVITACIÓN QR DISEÑADA EN BASE AL CARTEL + LOGOS REALES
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
    width: 270,
    height: 270,
    colorDark: '#004A99',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });

  await new Promise(r => setTimeout(r, 60));
  const qrCanvas = holder.querySelector('canvas');

  const W = 680;
  const H = 980;
  const card = document.createElement('canvas');
  card.width = W;
  card.height = H;
  const ctx = card.getContext('2d');

  // 1. Fondo celeste invernal con halo cálido como en el cartel
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#C8DFEF');
  bgGrad.addColorStop(0.45, '#E4F0FA');
  bgGrad.addColorStop(1, '#F8FBFE');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Círculos bokeh luminosos de fondo
  [
    [110, 170, 55, 0.35], [560, 210, 70, 0.30], [180, 390, 45, 0.40],
    [520, 420, 50, 0.35], [90, 620, 60, 0.25], [590, 710, 65, 0.25]
  ].forEach(([bx, by, br, ba]) => {
    ctx.fillStyle = `rgba(255, 255, 255, ${ba})`;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  });

  // Copos de nieve y destellos dorados del cartel
  dibujarCopoNieve(ctx, 88, 175, 26, 0.92);
  dibujarCopoNieve(ctx, 595, 265, 24, 0.92);
  dibujarCopoNieve(ctx, 82, 415, 18, 0.85);
  dibujarEstrellaDestello(ctx, 415, 165, 12, '#D97706');
  dibujarEstrellaDestello(ctx, 145, 245, 9, '#C81E2B');
  dibujarEstrellaDestello(ctx, 580, 375, 10, '#D97706');

  // Marco blanco exterior redondeado
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, W - 18, H - 18);

  // 2. Cabecera blanca con los 2 logotipos reales (Codegra + Caja Rural Granada)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath(); ctx.roundRect(44, 28, W - 88, 92, 24); ctx.fill();
  dibujarLogosRealesEnCanvas(ctx, W / 2, 36, 520, 76);

  // 3. RÓTULO ESTILO CARTEL: "FIESTA / Infantil / NAVIDEÑA"
  ctx.save();
  ctx.translate(W / 2, 255);

  // Hojas de acebo laterales
  dibujarAcebo(ctx, -235, 38, -1);
  dibujarAcebo(ctx, 235, 38, 1);

  // Pastilla inclinada "FIESTA" (con ribete de nieve blanca arriba)
  ctx.save();
  ctx.translate(-95, -88);
  ctx.rotate(-0.11);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(-84, -27, 168, 52, 16); ctx.fill();
  ctx.fillStyle = '#C81E2B';
  ctx.beginPath(); ctx.roundRect(-78, -21, 156, 40, 12); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 27px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FIESTA', 0, 8);
  ctx.restore();

  // Gran palabra central "Infantil" (letras blancas con borde rojo grueso y sombra)
  ctx.save();
  ctx.rotate(-0.05);
  ctx.font = 'bold 92px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#8F111B';
  ctx.lineWidth = 22;
  ctx.strokeText('Infantil', -12, 10);
  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 18;
  ctx.strokeText('Infantil', -12, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Infantil', -12, 4);
  ctx.restore();

  // Bastón de caramelo pegado a la derecha de "Infantil"
  dibujarBastonCaramelo(ctx, 185, -32);

  // Cartelón inferior rojo "NAVIDEÑA" con borde blanco
  ctx.save();
  ctx.translate(0, 62);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#8F111B';
  ctx.beginPath(); ctx.roundRect(-216, -30, 432, 68, 22); ctx.fill();
  ctx.fillStyle = '#C81E2B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(-216, -36, 432, 68, 22); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 48px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NAVIDEÑA', 0, 14);
  ctx.restore();

  ctx.restore();

  // 4. Tarjeta blanca central con el QR firmado y los datos del colegiado
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(16, 43, 92, 0.12)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.beginPath(); ctx.roundRect(54, 385, W - 108, 540, 32); ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = '#C81E2B';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(54, 385, W - 108, 540, 32); ctx.stroke();

  // Badge superior del pase
  ctx.fillStyle = '#004A99';
  ctx.beginPath(); ctx.roundRect(W / 2 - 150, 368, 300, 34, 99); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PASE DE ACCESO FAMILIAR · 2026', W / 2, 390);

  // Código QR
  if (qrCanvas) ctx.drawImage(qrCanvas, (W - 270) / 2, 422, 270, 270);

  // ID y Colegiado
  ctx.fillStyle = '#004A99';
  ctx.font = 'bold 25px monospace';
  ctx.fillText(`${fam.id}${fam.num ? ' · Col. ' + fam.num : ''}`, W / 2, 732);

  // Nombre del Colegiado
  ctx.fillStyle = '#091A3A';
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(String(fam.nombre || '').slice(0, 36), W / 2, 772);

  // Niños inscritos
  ctx.fillStyle = '#2E8B57';
  ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
  const kidsTxt = fam.kids?.length ? `🎄 Niños: ${fam.kids.join(', ')}` : `Pases adultos: ${fam.n || 1}`;
  ctx.fillText(kidsTxt.slice(0, 46), W / 2, 808);

  // Instrucción final
  ctx.fillStyle = '#64748B';
  ctx.font = '13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Presenta este código QR en la entrada y en el fotomatón', W / 2, 858);

  ctx.fillStyle = '#C81E2B';
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('¡Feliz Navidad te desean Codegra y Caja Rural Granada!', W / 2, 886);

  const dataUrl = card.toDataURL('image/png');
  return { dataUrl, base64: dataUrl.split(',')[1] };
}
