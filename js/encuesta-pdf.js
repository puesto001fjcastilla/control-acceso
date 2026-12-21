/* =====================================================================
 * INICIO ARCHIVO: js/encuesta-pdf.js
 * PDF «bonito» con los resultados de la encuesta (se carga solo al usarlo)
 * Cada página se dibuja en un lienzo A4 con los colores de la fiesta y se
 * guarda como imagen dentro de un PDF (js/libs/pdf-mini.js).
 * ===================================================================== */
(function () {
  const W = 1240, H = 1754;            // A4 a 150 ppp
  const M = 90;                        // margen lateral
  const PIE = 110;                     // alto reservado para el pie
  const C = {
    marino: '#102B5C', azul: '#004A99', azulClaro: '#2554A3', hielo: '#EBF3FA', hielo2: '#D7E6F5',
    rojo: '#C81E2B', rojoOsc: '#A31521', oro: '#F59E0B', oroClaro: '#FEF3C7', verde: '#2E8B57',
    texto: '#091A3A', gris: '#475569', grisClaro: '#94A3B8', blanco: '#FFFFFF'
  };
  const F_TIT = '"Fredoka", "Plus Jakarta Sans", sans-serif';
  const F_TXT = '"Plus Jakarta Sans", system-ui, sans-serif';

  function cargarImagen(src) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ok(null);
      img.src = src;
    });
  }

  function redondeado(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function trocear(ctx, texto, ancho) {
    const lineas = [];
    String(texto || '').split(/\n/).forEach(parrafo => {
      let linea = '';
      parrafo.split(/\s+/).forEach(pal => {
        const prueba = linea ? linea + ' ' + pal : pal;
        if (ctx.measureText(prueba).width <= ancho) { linea = prueba; return; }
        if (linea) lineas.push(linea);
        // Palabra más larga que la línea: se corta
        while (ctx.measureText(pal).width > ancho && pal.length > 1) {
          let k = pal.length;
          while (k > 1 && ctx.measureText(pal.slice(0, k)).width > ancho) k--;
          lineas.push(pal.slice(0, k));
          pal = pal.slice(k);
        }
        linea = pal;
      });
      lineas.push(linea);
    });
    return lineas;
  }

  function copo(ctx, x, y, r, alpha) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = Math.max(1.5, r / 6);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  window.generarPDFEncuesta = async function (r, opciones = {}) {
    const anio = opciones.anio || 2026;
    try {
      await Promise.all([
        document.fonts?.load(`700 60px "Fredoka"`),
        document.fonts?.load(`600 28px "Plus Jakarta Sans"`),
        document.fonts?.load(`800 28px "Plus Jakarta Sans"`)
      ]);
    } catch (e) { /* si no cargan las fuentes, se usan las del sistema */ }
    const [logoCodegra, logoCaja, logoGorro] = await Promise.all([
      cargarImagen('./assets/logo-codegra.png'),
      cargarImagen('./assets/logo-cajarural.webp'),
      cargarImagen('./assets/icons/logo-cabecera.png')
    ]);

    const paginas = [];
    let ctx, y;

    function nuevaPagina() {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      ctx = c.getContext('2d');
      paginas.push(c);
      ctx.fillStyle = '#F7FAFD';
      ctx.fillRect(0, 0, W, H);

      const primera = paginas.length === 1;
      const altoBanda = primera ? 360 : 150;
      const g = ctx.createLinearGradient(0, 0, W, altoBanda);
      g.addColorStop(0, C.marino);
      g.addColorStop(1, C.azul);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, altoBanda);
      // copos decorativos
      [[1120, 60, 26, .35], [1040, 150, 14, .25], [1170, 210, 18, .2], [980, 50, 10, .25], [60, altoBanda - 40, 16, .18], [700, 40, 12, .18]]
        .forEach(([x, yy, rr, a]) => { if (yy < altoBanda - 10) copo(ctx, x, yy, rr, a); });
      // cinta roja
      ctx.fillStyle = C.rojo;
      ctx.fillRect(0, altoBanda, W, 14);
      ctx.fillStyle = C.oro;
      ctx.fillRect(0, altoBanda + 14, W, 4);

      if (primera) {
        // Logos sobre fondo blanco
        redondeado(ctx, M, 50, 470, 110, 26);
        ctx.fillStyle = C.blanco;
        ctx.fill();
        if (logoCodegra) {
          const h = 74, w = logoCodegra.width * (h / logoCodegra.height);
          ctx.drawImage(logoCodegra, M + 28, 68, w, h);
        }
        ctx.fillStyle = C.hielo2;
        ctx.fillRect(M + 250, 72, 3, 66);
        if (logoCaja) {
          const w = 180, h = logoCaja.height * (w / logoCaja.width);
          ctx.drawImage(logoCaja, M + 272, 105 - h / 2, w, h);
        }
        if (logoGorro) ctx.drawImage(logoGorro, W - M - 120, 40, 120, 120);

        ctx.fillStyle = C.blanco;
        ctx.font = `700 64px ${F_TIT}`;
        ctx.fillText('Encuesta de satisfacción', M, 250);
        ctx.font = `600 27px ${F_TXT}`;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(`Fiesta Infantil Navideña ${anio} · Colegio Oficial de Enfermería de Granada`, M, 300);
        y = altoBanda + 70;
      } else {
        if (logoGorro) ctx.drawImage(logoGorro, M, 24, 100, 100);
        ctx.fillStyle = C.blanco;
        ctx.font = `700 40px ${F_TIT}`;
        ctx.fillText('Encuesta de satisfacción', M + 120, 72);
        ctx.font = `600 22px ${F_TXT}`;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(`Fiesta Infantil Navideña ${anio} · Codegra`, M + 120, 110);
        y = altoBanda + 60;
      }
    }

    function sitio(alto) {
      if (y + alto > H - PIE) nuevaPagina();
    }

    nuevaPagina();

    // --- Cifras principales
    const nota = (r.preguntas || []).find(q => q.tipo === 'escala' && q.media);
    const repetir = (r.preguntas || []).find(q => q.tipo !== 'texto' && q.tipo !== 'escala' && /año que viene/i.test(q.titulo) && q.conteo && 'Sí' in q.conteo);
    const totRep = repetir ? Object.values(repetir.conteo).reduce((a, b) => a + b, 0) : 0;
    const tarjetas = [
      { valor: String(r.total || 0), etiqueta: r.total === 1 ? 'respuesta' : 'respuestas', color: C.azul },
      { valor: nota ? `${String(nota.media).replace('.', ',')} / ${nota.opciones[nota.opciones.length - 1]}` : '—', etiqueta: 'nota media', color: C.oro },
      repetir
        ? { valor: totRep ? Math.round((repetir.conteo['Sí'] / totRep) * 100) + '%' : '—', etiqueta: 'volverían el año que viene', color: C.verde }
        : { valor: r.ultima ? r.ultima.split(' ')[0] : '—', etiqueta: 'última respuesta', color: C.verde }
    ];
    const anchoT = (W - 2 * M - 2 * 30) / 3;
    tarjetas.forEach((t, i) => {
      const x = M + i * (anchoT + 30);
      ctx.save();
      ctx.shadowColor = 'rgba(16,43,92,0.10)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
      redondeado(ctx, x, y, anchoT, 170, 28);
      ctx.fillStyle = C.blanco;
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = t.color;
      ctx.fillRect(x + 40, y, anchoT - 80, 6);
      ctx.textAlign = 'center';
      ctx.fillStyle = t.color;
      ctx.font = `700 62px ${F_TIT}`;
      ctx.fillText(t.valor, x + anchoT / 2, y + 95);
      ctx.fillStyle = C.gris;
      ctx.font = `700 22px ${F_TXT}`;
      ctx.fillText(t.etiqueta, x + anchoT / 2, y + 140);
      ctx.textAlign = 'left';
    });
    y += 170 + 30;

    ctx.font = `600 21px ${F_TXT}`;
    ctx.fillStyle = C.gris;
    const estado = (r.aceptando && !r.caducada) ? 'Encuesta abierta' : 'Encuesta cerrada';
    ctx.fillText(`${estado} · Respuestas anónimas${r.ultima ? ' · Última respuesta: ' + r.ultima : ''}`, M, y);
    y += 50;

    // --- Preguntas
    (r.preguntas || []).forEach(q => {
      if (q.tipo === 'texto') return;
      const opciones = q.opciones.slice();
      if (q.tipo === 'escala') opciones.reverse();
      const otros = (q.otros || []).length ? 1 : 0;
      ctx.font = `700 30px ${F_TXT}`;
      const lineasTit = trocear(ctx, q.titulo, W - 2 * M - 80 - (q.media ? 200 : 0));
      const alto = 50 + lineasTit.length * 40 + (q.tipo === 'varias' ? 36 : 0) + opciones.length * 54 + otros * 56 + 24;
      sitio(alto);

      redondeado(ctx, M, y, W - 2 * M, alto, 28);
      ctx.fillStyle = C.blanco;
      ctx.fill();
      ctx.strokeStyle = C.hielo2;
      ctx.lineWidth = 2;
      ctx.stroke();

      let yy = y + 56;
      ctx.fillStyle = C.texto;
      ctx.font = `700 30px ${F_TXT}`;
      lineasTit.forEach(l => { ctx.fillText(l, M + 40, yy); yy += 40; });
      if (q.tipo === 'escala' && q.media) {
        const txt = `Media ${String(q.media).replace('.', ',')}`;
        ctx.font = `800 24px ${F_TXT}`;
        const wTxt = ctx.measureText(txt).width + 40;
        redondeado(ctx, W - M - 40 - wTxt, y + 26, wTxt, 44, 22);
        ctx.fillStyle = C.oroClaro;
        ctx.fill();
        ctx.fillStyle = '#92400E';
        ctx.fillText(txt, W - M - 20 - wTxt, y + 57);
      }
      if (q.tipo === 'varias') {
        ctx.font = `600 20px ${F_TXT}`;
        ctx.fillStyle = C.grisClaro;
        ctx.fillText('Se podían marcar varias: el porcentaje es sobre quien contestó.', M + 40, yy - 6);
        yy += 36;
      }
      yy += 6;

      const valores = opciones.map(o => q.conteo[o] || 0);
      const max = Math.max(1, ...valores);
      const total = q.tipo === 'varias' ? (q.respondidas || 0) : q.opciones.reduce((a, o) => a + (q.conteo[o] || 0), 0);
      const colEtiq = 330, xBarra = M + 40 + colEtiq, anchoBarra = W - 2 * M - 80 - colEtiq - 150;
      opciones.forEach((o, i) => {
        let etiqueta = o;
        if (q.tipo === 'escala') {
          const ultimo = q.opciones[q.opciones.length - 1];
          if (o === q.opciones[0] && q.etiquetas?.[0]) etiqueta += ` (${q.etiquetas[0]})`;
          if (o === ultimo && q.etiquetas?.[1]) etiqueta += ` (${q.etiquetas[1]})`;
        }
        const n = valores[i];
        const pct = total ? Math.round((n / total) * 100) : 0;
        ctx.font = `600 23px ${F_TXT}`;
        ctx.fillStyle = C.texto;
        let et = etiqueta;
        while (ctx.measureText(et).width > colEtiq - 16 && et.length > 3) et = et.slice(0, -2);
        if (et !== etiqueta) et = et.slice(0, -1) + '…';
        ctx.fillText(et, M + 40, yy + 26);
        redondeado(ctx, xBarra, yy + 6, anchoBarra, 28, 14);
        ctx.fillStyle = C.hielo;
        ctx.fill();
        const w = Math.max(n ? 28 : 0, Math.round((n / max) * anchoBarra));
        if (w) {
          const gb = ctx.createLinearGradient(xBarra, 0, xBarra + anchoBarra, 0);
          gb.addColorStop(0, i === 0 && q.tipo === 'escala' ? C.rojo : C.azulClaro);
          gb.addColorStop(1, i === 0 && q.tipo === 'escala' ? C.rojoOsc : C.azul);
          redondeado(ctx, xBarra, yy + 6, w, 28, 14);
          ctx.fillStyle = gb;
          ctx.fill();
        }
        ctx.textAlign = 'right';
        ctx.font = `800 23px ${F_TXT}`;
        ctx.fillStyle = C.gris;
        ctx.fillText(`${n} · ${pct}%`, W - M - 40, yy + 30);
        ctx.textAlign = 'left';
        yy += 54;
      });
      if (otros) {
        ctx.font = `600 21px ${F_TXT}`;
        ctx.fillStyle = C.gris;
        let t = 'Otras respuestas: ' + q.otros.join(' · ');
        while (ctx.measureText(t).width > W - 2 * M - 80 && t.length > 10) t = t.slice(0, -2);
        if (t.length < ('Otras respuestas: ' + q.otros.join(' · ')).length) t = t.slice(0, -1) + '…';
        ctx.fillText(t, M + 40, yy + 26);
      }
      y += alto + 26;
    });

    // --- Comentarios
    (r.preguntas || []).filter(q => q.tipo === 'texto').forEach(q => {
      // El título no se queda solo al final de una página: necesita sitio para él y el primer comentario
      ctx.font = `500 24px ${F_TXT}`;
      const primero = q.textos[0] ? trocear(ctx, q.textos[0].t, W - 2 * M - 90).length : 0;
      sitio(105 + (primero ? 34 + primero * 34 + 38 + 18 : 60));
      ctx.fillStyle = C.marino;
      ctx.font = `700 36px ${F_TIT}`;
      ctx.fillText(q.titulo, M, y + 40);
      ctx.font = `600 21px ${F_TXT}`;
      ctx.fillStyle = C.gris;
      ctx.fillText(`${q.textos.length} comentario${q.textos.length === 1 ? '' : 's'}`, M, y + 76);
      y += 105;
      if (!q.textos.length) {
        ctx.fillText('Nadie ha escrito nada todavía.', M, y + 10);
        y += 50;
        return;
      }
      q.textos.forEach(x => {
        ctx.font = `500 24px ${F_TXT}`;
        const lineas = trocear(ctx, x.t, W - 2 * M - 90);
        const alto = 34 + lineas.length * 34 + 38;
        sitio(alto + 18);
        redondeado(ctx, M, y, W - 2 * M, alto, 22);
        ctx.fillStyle = C.blanco;
        ctx.fill();
        ctx.fillStyle = C.rojo;
        redondeado(ctx, M, y, 8, alto, 4);
        ctx.fill();
        let yy = y + 44;
        ctx.fillStyle = C.texto;
        ctx.font = `500 24px ${F_TXT}`;
        lineas.forEach(l => { ctx.fillText(l, M + 40, yy); yy += 34; });
        ctx.fillStyle = C.grisClaro;
        ctx.font = `600 18px ${F_TXT}`;
        ctx.fillText(x.f, M + 40, yy + 2);
        y += alto + 18;
      });
    });

    // --- Pie con número de página
    const generado = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    paginas.forEach((c, i) => {
      const k = c.getContext('2d');
      k.fillStyle = C.hielo2;
      k.fillRect(M, H - 80, W - 2 * M, 2);
      k.font = `600 19px ${F_TXT}`;
      k.fillStyle = C.gris;
      k.fillText(`Codegra · Patrocina Caja Rural Granada · Respuestas anónimas · Generado el ${generado}`, M, H - 44);
      k.textAlign = 'right';
      k.font = `800 19px ${F_TXT}`;
      k.fillText(`Página ${i + 1} de ${paginas.length}`, W - M, H - 44);
      k.textAlign = 'left';
    });

    // --- A PDF
    const imagenes = await Promise.all(paginas.map(c => new Promise((ok) => {
      c.toBlob(async (b) => ok({ bytes: new Uint8Array(await b.arrayBuffer()), ancho: W, alto: H }), 'image/jpeg', 0.9);
    })));
    paginas.forEach(c => { c.width = 1; c.height = 1; });   // libera memoria (importante en iPhone)
    return window.crearPDFDesdeJPEG(imagenes, `Encuesta de satisfacción · Fiesta Infantil Navideña ${anio}`);
  };
})();
/* =====================================================================
 * FIN ARCHIVO: js/encuesta-pdf.js
 * ===================================================================== */
