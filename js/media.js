/* =====================================================================
 * ESCÁNER QR, TARJETAS DE INVITACIÓN Y MARCOS NAVIDEÑOS CON LOGOS
 * ===================================================================== */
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

/* Dibujo vectorial de logos institucionales: Codegra + Caja Rural Granada */
function dibujarLogosInstitucionalesEnCanvas(ctx, xCenter, yTop, scale = 1) {
  ctx.save();
  ctx.translate(xCenter, yTop);
  ctx.scale(scale, scale);

  // 1. LOGO CODEGRA
  ctx.save();
  ctx.translate(-235, 0);
  ctx.fillStyle = '#8ABCE8';
  ctx.beginPath(); ctx.arc(54, 10, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(36, 20);
  ctx.bezierCurveTo(43, 15, 50, 18, 60, 22);
  ctx.bezierCurveTo(66, 19, 71, 18, 74, 21);
  ctx.bezierCurveTo(67, 26, 64, 33, 67, 41);
  ctx.bezierCurveTo(60, 37, 54, 37, 47, 42);
  ctx.bezierCurveTo(42, 45, 37, 43, 40, 36);
  ctx.bezierCurveTo(43, 29, 41, 24, 36, 20);
  ctx.fill();

  ctx.fillStyle = '#004A99';
  ctx.beginPath(); ctx.arc(85, 10, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(67, 18);
  ctx.bezierCurveTo(73, 16, 79, 18, 86, 22);
  ctx.bezierCurveTo(94, 19, 100, 17, 105, 20);
  ctx.bezierCurveTo(108, 24, 102, 28, 97, 32);
  ctx.bezierCurveTo(94, 36, 96, 42, 99, 47);
  ctx.bezierCurveTo(101, 52, 94, 54, 89, 48);
  ctx.bezierCurveTo(83, 43, 77, 43, 70, 48);
  ctx.bezierCurveTo(64, 53, 59, 49, 63, 43);
  ctx.bezierCurveTo(67, 35, 69, 27, 67, 18);
  ctx.fill();

  ctx.fillStyle = '#8ABCE8';
  ctx.font = 'bold 38px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('codegra', 65, 72);
  ctx.restore();

  // Separador
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-15, 12, 2, 58);

  // 2. LOGO CAJA RURAL GRANADA
  ctx.save();
  ctx.translate(10, 4);
  ctx.fillStyle = '#007A4D';
  ctx.beginPath(); ctx.moveTo(6, 24); ctx.lineTo(22, 40); ctx.lineTo(22, 49); ctx.lineTo(6, 33); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(22, 24); ctx.lineTo(34, 36); ctx.lineTo(34, 45); ctx.lineTo(22, 33); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(6, 37); ctx.lineTo(22, 53); ctx.lineTo(22, 62); ctx.lineTo(6, 46); ctx.closePath(); ctx.fill();

  ctx.beginPath(); ctx.moveTo(37, 8); ctx.lineTo(48, 19); ctx.lineTo(48, 28); ctx.lineTo(37, 17); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(48, 8); ctx.lineTo(59, 19); ctx.lineTo(59, 28); ctx.lineTo(48, 17); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(37, 21); ctx.lineTo(48, 32); ctx.lineTo(48, 41); ctx.lineTo(37, 30); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(48, 21); ctx.lineTo(59, 32); ctx.lineTo(59, 41); ctx.lineTo(48, 30); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(37, 34); ctx.lineTo(48, 45); ctx.lineTo(48, 62); ctx.lineTo(43, 62); ctx.lineTo(43, 49); ctx.lineTo(37, 43); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(48, 34); ctx.lineTo(59, 43); ctx.lineTo(59, 49); ctx.lineTo(53, 55); ctx.lineTo(53, 62); ctx.lineTo(48, 62); ctx.closePath(); ctx.fill();

  ctx.beginPath(); ctx.moveTo(74, 24); ctx.lineTo(62, 36); ctx.lineTo(62, 45); ctx.lineTo(74, 33); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(90, 24); ctx.lineTo(74, 40); ctx.lineTo(74, 49); ctx.lineTo(90, 33); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(90, 37); ctx.lineTo(74, 53); ctx.lineTo(74, 62); ctx.lineTo(90, 46); ctx.closePath(); ctx.fill();

  ctx.textAlign = 'left';
  ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CAJA RURAL', 100, 33);
  ctx.font = '900 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('GRANADA', 100, 53);
  ctx.restore();

  ctx.restore();
}

function dibujarCopoNieve(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.6); ctx.lineTo(-r * 0.25, -r * 0.82);
    ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.25, -r * 0.82);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/* Composición de foto con marco navideño y logotipos */
function componerFotoConPlantilla(file, marco, fam) {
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
        const footerH = Math.round(Math.max(150, Math.min(iw, ih) * 0.21));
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
        const pillH = Math.round(footerH * 0.25);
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
          ctx.font = `bold ${Math.round(footerH * 0.13)}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(`${fam.nombre}${fam.num ? ' · Col. ' + fam.num : ''}`, W / 2, pillY + pillH + Math.round(footerH * 0.17));
        }

        const logoScale = Math.min(1.15, (W * 0.82) / 520);
        const logoY = faldY + footerH * (marco === 'polaroid' ? 0.36 : 0.26);
        dibujarLogosInstitucionalesEnCanvas(ctx, W / 2, logoY, logoScale);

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

/* Generación de tarjeta de invitación con QR firmado */
async function obtenerFirmaFamilia(id) {
  if (APP.firmasCache[id]) return APP.firmasCache[id];
  const ids = APP.familias.map(f => f.id);
  if (!ids.includes(id)) ids.push(id);
  const map = await apiCall('firmas', ids);
  Object.assign(APP.firmasCache, map);
  return APP.firmasCache[id];
}

async function generarTarjetaInvitacionBase64(fam) {
  const firma = await obtenerFirmaFamilia(fam.id);
  const qrPayload = `${fam.id}:${firma}`;

  const holder = document.getElementById('hidden-qr-canvas');
  holder.innerHTML = '';
  new QRCode(holder, {
    text: qrPayload,
    width: 300,
    height: 300,
    colorDark: '#004A99',
    colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H
  });

  await new Promise(r => setTimeout(r, 60));
  const qrCanvas = holder.querySelector('canvas');

  const card = document.createElement('canvas');
  card.width = 640;
  card.height = 860;
  const ctx = card.getContext('2d');

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 860);
  bgGrad.addColorStop(0, '#DCEAF8');
  bgGrad.addColorStop(1, '#F7FAFD');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 640, 860);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, 624, 844);

  dibujarLogosInstitucionalesEnCanvas(ctx, 320, 22, 0.85);

  ctx.fillStyle = '#8F111B';
  ctx.beginPath(); ctx.roundRect(66, 114, 508, 88, 26); ctx.fill();

  ctx.fillStyle = '#C81E2B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(66, 108, 508, 88, 26); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Fiesta Infantil Navideña', 320, 154);
  ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FEF3C7';
  ctx.fillText('PASE DE ACCESO FAMILIAR · 2026', 320, 180);

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.roundRect(60, 222, 520, 580, 32); ctx.fill();

  if (qrCanvas) ctx.drawImage(qrCanvas, 170, 250, 300, 300);

  ctx.fillStyle = '#004A99';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${fam.id}${fam.num ? ' · Col. ' + fam.num : ''}`, 320, 596);

  ctx.fillStyle = '#091A3A';
  ctx.font = 'bold 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(String(fam.nombre || '').slice(0, 34), 320, 638);

  ctx.fillStyle = '#2E8B57';
  ctx.font = 'bold 17px "Plus Jakarta Sans", sans-serif';
  const kidsTxt = fam.kids?.length ? `🎄 Niños: ${fam.kids.join(', ')}` : `Pases adultos: ${fam.n || 1}`;
  ctx.fillText(kidsTxt.slice(0, 44), 320, 676);

  ctx.fillStyle = '#64748B';
  ctx.font = '13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Presenta este código QR en la entrada y en el fotomatón', 320, 730);
  ctx.fillStyle = '#C81E2B';
  ctx.font = 'bold 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('¡Feliz Navidad te desea Codegra!', 320, 758);

  const dataUrl = card.toDataURL('image/png');
  return { dataUrl, base64: dataUrl.split(',')[1] };
}
