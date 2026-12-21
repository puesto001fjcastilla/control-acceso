/* =====================================================================
 * FONDO DINÁMICO INVERNAL: NIEVE, VIENTO, PINOS Y ACEBO MECIDOS
 * ===================================================================== */
(function () {
  function iniciarEscenaInvernal() {
    if (document.getElementById('winter-fx-canvas')) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'winter-fx-canvas';
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d');
    let W = (canvas.width = window.innerWidth);
    let H = (canvas.height = window.innerHeight);

    // Al abrir el teclado del móvil cambia el alto de la ventana muchas veces seguidas:
    // se espera a que termine para no rehacer el lienzo en cada cambio (atascaba Safari).
    let esperaResize = null;
    window.addEventListener('resize', () => {
      clearTimeout(esperaResize);
      esperaResize = setTimeout(() => {
        W = canvas.width = window.innerWidth;
        H = canvas.height = window.innerHeight;
      }, 250);
    });

    // Menos copos en móvil para ahorrar batería y mantener fluidez
    const numCopos = W < 640 ? 45 : 85;
    const copos = Array.from({ length: numCopos }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1.5 + Math.random() * 3.8,
      vy: 0.55 + Math.random() * 1.15,
      vx: -0.3 + Math.random() * 0.6,
      alpha: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2
    }));

    // Ráfagas sutiles de viento
    const rachas = Array.from({ length: 6 }, () => ({
      x: -200 - Math.random() * W,
      y: 80 + Math.random() * (H - 160),
      len: 90 + Math.random() * 140,
      speed: 2.2 + Math.random() * 2.5,
      alpha: 0.08 + Math.random() * 0.14
    }));

    let t = 0;

    function dibujarPino(x, baseY, escala, inclinacion) {
      ctx.save();
      ctx.translate(x, baseY);
      ctx.rotate(inclinacion);
      ctx.scale(escala, escala);

      // Tronco
      ctx.fillStyle = 'rgba(120, 53, 15, 0.22)';
      ctx.fillRect(-5, -18, 10, 18);

      // 3 capas de pino con puntas nevadas
      const capas = [
        { y: -22, w: 46, h: 42 },
        { y: -50, w: 36, h: 38 },
        { y: -76, w: 26, h: 34 }
      ];
      capas.forEach(c => {
        ctx.fillStyle = 'rgba(46, 139, 87, 0.24)';
        ctx.beginPath();
        ctx.moveTo(0, c.y - c.h);
        ctx.lineTo(-c.w, c.y);
        ctx.lineTo(c.w, c.y);
        ctx.closePath();
        ctx.fill();

        // Toque de nieve en la punta
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.beginPath();
        ctx.moveTo(0, c.y - c.h);
        ctx.lineTo(-c.w * 0.35, c.y - c.h * 0.65);
        ctx.lineTo(c.w * 0.35, c.y - c.h * 0.65);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }

    function dibujarAceboEsquina(x, y, escala, inclinacion, flip) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flip * escala, escala);
      ctx.rotate(inclinacion);

      [-0.5, 0.25].forEach((ang, idx) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = idx === 0 ? 'rgba(30, 107, 64, 0.26)' : 'rgba(46, 139, 87, 0.26)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(18, -16, 36, -6);
        ctx.quadraticCurveTo(30, 6, 42, 12);
        ctx.quadraticCurveTo(20, 16, 0, 0);
        ctx.fill();
        ctx.restore();
      });

      ctx.fillStyle = 'rgba(200, 30, 43, 0.38)';
      [[0, 0], [8, 5], [4, -6]].forEach(([bx, by]) => {
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    // Ahorro: en el móvil se dibuja a 30 imágenes por segundo (se ve igual de suave),
    // y la animación se para con la app en segundo plano o con la cámara abierta.
    const esMovil = W < 640;
    const intervaloMin = esMovil ? 1000 / 30 : 0;
    const sinMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let ultimo = 0;
    let comprobacion = 0;
    let camaraAbierta = false;

    // En el móvil, mientras se escribe (teclado abierto) la nieve se queda quieta
    function escribiendo() {
      const a = document.activeElement;
      return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file|range|color)$/.test(a.type)));
    }

    function hayCamaraAbierta() {
      const v = document.querySelectorAll('video');
      for (const el of v) if (!el.paused && el.offsetParent !== null) return true;
      return false;
    }

    function bucle(ahora) {
      if (document.hidden) { pausada = true; return; }
      if (++comprobacion % 15 === 0) camaraAbierta = hayCamaraAbierta();
      if (!camaraAbierta && !(esMovil && escribiendo()) && ahora - ultimo >= intervaloMin) {
        // Con 30 imágenes por segundo, cada paso avanza el doble para mantener la velocidad
        const pasos = esMovil ? 2 : 1;
        for (let i = 1; i < pasos; i++) avanzar();
        frame();
        ultimo = ahora;
      }
      requestAnimationFrame(bucle);
    }

    let pausada = false;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && pausada && !sinMovimiento) { pausada = false; requestAnimationFrame(bucle); }
    });

    // Avanza la animación sin dibujar (para el modo de 30 imágenes por segundo)
    function avanzar() {
      t += 0.016;
      const viento = Math.sin(t * 0.55) * 0.9 + Math.sin(t * 1.35) * 0.35;
      rachas.forEach(r => {
        r.x += r.speed + Math.max(0, viento * 1.2);
        if (r.x - r.len > W) { r.x = -r.len - Math.random() * 200; r.y = 80 + Math.random() * (H - 160); }
      });
      copos.forEach(c => {
        c.y += c.vy;
        c.x += c.vx + viento * 0.75 + Math.sin(t + c.phase) * 0.35;
        if (c.y > H + 10) { c.y = -10; c.x = Math.random() * W; }
        if (c.x > W + 10) c.x = -10;
        if (c.x < -10) c.x = W + 10;
      });
    }

    function frame() {
      ctx.clearRect(0, 0, W, H);
      t += 0.016;

      // Viento suave oscilante
      const viento = Math.sin(t * 0.55) * 0.9 + Math.sin(t * 1.35) * 0.35;

      // 1. Pinos y acebos sacudidos por el viento en las esquinas inferiores
      const balanceo = viento * 0.065;
      dibujarPino(38, H + 4, W < 640 ? 0.72 : 1.05, balanceo);
      dibujarPino(92, H + 4, W < 640 ? 0.52 : 0.76, balanceo * 1.25);
      dibujarPino(W - 42, H + 4, W < 640 ? 0.72 : 1.05, balanceo * 0.95);
      dibujarPino(W - 96, H + 4, W < 640 ? 0.52 : 0.72, balanceo * 1.15);

      dibujarAceboEsquina(18, 120, W < 640 ? 0.75 : 1.0, balanceo * 1.3, 1);
      dibujarAceboEsquina(W - 18, 140, W < 640 ? 0.75 : 1.0, -balanceo * 1.3, -1);

      // 2. Ráfagas de viento
      ctx.lineCap = 'round';
      rachas.forEach(r => {
        r.x += r.speed + Math.max(0, viento * 1.2);
        if (r.x - r.len > W) {
          r.x = -r.len - Math.random() * 200;
          r.y = 80 + Math.random() * (H - 160);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.x - r.len, r.y);
        ctx.quadraticCurveTo(r.x - r.len * 0.5, r.y - 8 * Math.sin(t * 2 + r.y), r.x, r.y);
        ctx.stroke();
      });

      // 3. Copos de nieve cayendo con el viento
      copos.forEach(c => {
        c.y += c.vy;
        c.x += c.vx + viento * 0.75 + Math.sin(t + c.phase) * 0.35;

        if (c.y > H + 10) {
          c.y = -10;
          c.x = Math.random() * W;
        }
        if (c.x > W + 10) c.x = -10;
        if (c.x < -10) c.x = W + 10;

        ctx.fillStyle = `rgba(255, 255, 255, ${c.alpha})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Si el móvil tiene activado "reducir movimiento", se dibuja una sola vez, quieta
    if (sinMovimiento) frame();
    else requestAnimationFrame(bucle);
  }

  document.addEventListener('DOMContentLoaded', iniciarEscenaInvernal);
})();
