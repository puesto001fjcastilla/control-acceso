/* =====================================================================
 * pdf-mini.js · Generador mínimo de PDF (propio, sin dependencias)
 * Crea un PDF A4 en el que cada página es una imagen JPEG a toda página.
 *   window.crearPDFDesdeJPEG([{ bytes: Uint8Array, ancho, alto }], titulo) → Blob
 * ===================================================================== */
(function () {
  const A4_ANCHO = 595.28, A4_ALTO = 841.89;

  function textoABytes(s) {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
  }

  // Texto para el campo Title del PDF: UTF-16BE con BOM, en hexadecimal (admite tildes y ñ)
  function textoPDFHex(s) {
    let hex = 'FEFF';
    for (const ch of String(s || '')) {
      const c = ch.codePointAt(0);
      if (c > 0xffff) continue;
      hex += c.toString(16).toUpperCase().padStart(4, '0');
    }
    return '<' + hex + '>';
  }

  window.crearPDFDesdeJPEG = function (paginas, titulo) {
    const partes = [];
    const offsets = [];
    let pos = 0;
    const meter = (x) => {
      const b = typeof x === 'string' ? textoABytes(x) : x;
      partes.push(b);
      pos += b.length;
    };
    const objeto = (num, cuerpo) => {
      offsets[num] = pos;
      meter(`${num} 0 obj\n`);
      [].concat(cuerpo).forEach(meter);
      meter('\nendobj\n');
    };

    meter('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

    // 1 = catálogo, 2 = árbol de páginas, 3 = información; luego 3 objetos por página
    const n = paginas.length;
    const kids = [];
    for (let i = 0; i < n; i++) kids.push(`${4 + i * 3} 0 R`);

    objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
    objeto(2, `<< /Type /Pages /Count ${n} /Kids [${kids.join(' ')}] >>`);
    objeto(3, `<< /Title ${textoPDFHex(titulo)} /Producer (Control Acceso Codegra) >>`);

    paginas.forEach((p, i) => {
      const nPag = 4 + i * 3, nCont = nPag + 1, nImg = nPag + 2;
      const contenido = `q ${A4_ANCHO} 0 0 ${A4_ALTO} 0 0 cm /Im0 Do Q`;
      objeto(nPag, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_ANCHO} ${A4_ALTO}] ` +
        `/Resources << /XObject << /Im0 ${nImg} 0 R >> >> /Contents ${nCont} 0 R >>`);
      objeto(nCont, [`<< /Length ${contenido.length} >>\nstream\n`, contenido, '\nendstream']);
      objeto(nImg, [`<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`,
        p.bytes, '\nendstream']);
    });

    const total = 4 + n * 3;
    const inicioXref = pos;
    let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let i = 1; i < total; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    meter(xref);
    meter(`trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);

    return new Blob(partes, { type: 'application/pdf' });
  };
})();
