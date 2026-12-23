/* =====================================================================
 * CLIENTE API PARA GOOGLE APPS SCRIPT (doPost) Y SIMULADOR MODO DEMO
 * ===================================================================== */
async function apiCall(fn, ...args) {
  if (APP.demoMode) return mockApiCall(fn, ...args);

  if (!APP.apiUrl || !APP.apiUrl.startsWith('http')) {
    throw new Error('No hay URL de servidor configurada.');
  }

  // Límite de espera SOLO para la lectura de la puerta: con wifi malo, mejor guardar la
  // entrada en el móvil a los 15 s que dejar la cola parada. Subir fotos, enviar correos,
  // importar, etc. no tienen límite (pueden tardar más y no deben cortarse).
  const TIEMPO_MAX_MS = 15000;
  const conLimite = fn === 'pasar';
  const controlador = conLimite && typeof AbortController === 'function' ? new AbortController() : null;
  const temporizador = controlador ? setTimeout(() => controlador.abort(), TIEMPO_MAX_MS) : null;

  let res;
  let rawText;
  try {
    res = await fetch(APP.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn, token: APP.token, args }),
      signal: controlador ? controlador.signal : undefined
    });
    rawText = await res.text();
  } catch (netErr) {
    // esRed = true permite a la puerta guardar la entrada en el móvil y enviarla después.
    const err = new Error('Sin conexión con el servidor. Revisa el wifi o los datos móviles.');
    err.esRed = true;
    throw err;
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }

  let json;
  try {
    json = JSON.parse(rawText);
  } catch (parseErr) {
    throw new Error('Google devolvió HTML en lugar de JSON. Verifica el despliegue.');
  }

  if (!json.ok) {
    if (json.auth) {
      cerrarSesion();
      throw new Error(json.error || 'Sesión caducada');
    }
    throw new Error(json.error || 'Error en el servidor');
  }
  return json.data;
}

async function mockApiCall(fn, ...args) {
  await new Promise(r => setTimeout(r, 140));
  const db = APP.demoDB;
  switch (fn) {
    case 'yo': return APP.user;
    case 'cargar': return JSON.stringify(db.familias);
    case 'estado': return { sent: db.sent, cuota: 1480, entradas: db.entradas, fotos: db.fotos, nfotos: db.nfotos, marco: db.marco || 'bastones', pendientesFotos: JSON.parse(JSON.stringify(db.pendientesFotos || {})) };
    case 'guardarMarcoDefecto': db.marco = args[0]; return { marco: args[0] };
    case 'pasar': {
      const [id, hora] = args;
      const fam = db.familias.find(f => f.id === id);
      if (!fam) throw new Error('Código no válido');
      if (db.entradas[id]) return { ok: false, when: db.entradas[id] };
      db.entradas[id] = hora || horaActual();
      db.log.unshift([new Date().toLocaleString('es-ES'), APP.user.u, 'entrada', id, fam.num, nombreCompletoFam(fam), 'Demo']);
      return { ok: true, when: db.entradas[id] };
    }
    case 'entrada': {
      const [id, marcada, hora] = args;
      if (marcada) db.entradas[id] = hora || horaActual();
      else delete db.entradas[id];
      return true;
    }
    case 'pasarFoto': {
      const [id, hora] = args;
      if (!db.entradas[id]) return { ok: false, motivo: 'sin_entrada' };
      if (db.fotos[id]) return { ok: true, reanuda: true, when: db.fotos[id], n: db.nfotos[id] || 0 };
      db.fotos[id] = hora || horaActual();
      db.fotou[id] = APP.user.u;
      return { ok: true, when: db.fotos[id], n: 0 };
    }
    case 'subirFoto': {
      const [{ id, b64 }] = args;
      db.nfotos[id] = (db.nfotos[id] || 0) + 1;
      if (!db.fotosGaleria[id]) db.fotosGaleria[id] = [];
      db.fotosGaleria[id].push({
        id: 'demo_' + Date.now(),
        nombre: `${id}_foto_${db.nfotos[id]}.jpg`,
        fecha: horaActual(),
        dataUrl: 'data:image/jpeg;base64,' + b64
      });
      const fam = db.familias.find(f => f.id === id);
      db.log.unshift([new Date().toLocaleString('es-ES'), APP.user.u, 'foto', id, fam?.num || '', nombreCompletoFam(fam), 'Drive Demo #' + db.nfotos[id]]);
      return { ok: true, n: db.nfotos[id] };
    }
    case 'fotosFamilia':
      return db.fotosGaleria[args[0]] || [];
    case 'fotoCompleta': {
      const [id, fileId] = args;
      const ft = (db.fotosGaleria[id] || []).find(x => x.id === fileId);
      if (!ft) throw new Error('Foto no encontrada');
      return { dataUrl: ft.dataUrl, nombre: ft.nombre };
    }
    case 'borrarFoto': {
      const [id, fileId] = args;
      if (db.fotosGaleria[id]) {
        db.fotosGaleria[id] = db.fotosGaleria[id].filter(ft => ft.id !== fileId);
        db.nfotos[id] = db.fotosGaleria[id].length;
      }
      return { ok: true, n: db.nfotos[id] || 0 };
    }
    case 'borrarTodasFotos': {
      const [id] = args;
      db.fotosGaleria[id] = [];
      db.nfotos[id] = 0;
      return { ok: true, n: 0 };
    }
      case 'borrarLog': {
      db.log = [[new Date().toLocaleString('es-ES'), APP.user.u, 'log_borrado', '', '', '', 'Registro vaciado (Demo)']];
      return true;
    }
    case 'familiaExtras': {
      const [id, ea, en] = args;
      const f = db.familias.find(x => x.id === id);
      if (!f) throw new Error('Colegiado no encontrado');
      f.extraAdultos = ea; f.extraNinos = en;
      return { ok: true, id, extraAdultos: ea, extraNinos: en };
    }
    case 'familiaGuardar': {
      const [f] = args;
      const idx = db.familias.findIndex(x => x.id === f.id);
      if (idx >= 0) db.familias[idx] = f; else db.familias.push(f);
      return { id: f.id };
    }
    case 'familiaBorrar':
      db.familias = db.familias.filter(x => x.id !== args[0]);
      return true;
    case 'vaciarCenso': {
      db.familias = [];
      db.entradas = {};
      db.fotos = {};
      db.fotou = {};
      db.nfotos = {};
      db.fotosGaleria = {};
      db.sent = {};
      db.log.unshift([new Date().toLocaleString('es-ES'), APP.user.u, 'vaciar_censo', '', '', '', 'Demo reiniciado a 0']);
      return true;
    }
    case 'guardar':
      db.familias = JSON.parse(args[0]);
      return true;
    case 'firmas': {
      const o = {};
      args[0].forEach(id => o[id] = 'demo' + id.toLowerCase());
      return o;
    }
    case 'estadoCorreo':
      return { remitente: 'no-responder@codegra.es', nombre: 'Colegio de Enfermería de Granada', responder: 'secretaria@codegra.es', sent: db.sent, cuota: 1480, cuenta: 'secretaria@codegra.es', autorizado: true,
        rebotes: db.rebotes || {}, confirmados: db.confirmados || {} };
    case 'reportarPendientes': db.pendientesFotos = db.pendientesFotos || {}; db.pendientesFotos[APP.user.u] = { n: args[0], ts: Date.now(), nombre: APP.user.nombre }; return { ok: true };
    case 'revisarQrEnviados': return { ok: true, revisados: Object.keys(db.sent || {}).length, problemas: db.qrMal || [] };
    case 'seguimientoACero': {
      const n = Object.keys(db.sent).length + Object.keys(db.rebotes || {}).length + Object.keys(db.confirmados || {}).length;
      db.sent = {}; db.rebotes = {}; db.confirmados = {};
      return { borradas: n };
    }
    case 'comprobarRebotes': {
      // En la demo: la primera invitación enviada «rebota» y la segunda se da por confirmada
      const enviadas = Object.keys(db.sent);
      db.rebotes = db.rebotes || {};
      db.confirmados = db.confirmados || {};
      if (enviadas[0] && !db.confirmados[enviadas[0]]) {
        const f = db.familias.find(x => x.id === enviadas[0]);
        if (f) db.rebotes[f.id] = { email: f.email, motivo: 'La dirección no existe', fecha: new Date().toLocaleString('es-ES') };
      }
      if (enviadas[1]) db.confirmados[enviadas[1]] = new Date().toLocaleString('es-ES');
      return { rebotes: db.rebotes, confirmados: db.confirmados };
    }
    case 'guardarRemitente':
      return { ...args[0], sent: db.sent, cuota: 1480, cuenta: 'secretaria@codegra.es', autorizado: true };
    case 'enviarCodegra': {
      const [o] = args;
      const fecha = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      if (!o.prueba) { db.sent[o.id] = fecha; if (db.rebotes) delete db.rebotes[o.id]; }
      db.log.unshift([new Date().toLocaleString('es-ES'), APP.user.u, o.prueba ? 'correo_prueba' : 'correo', o.id || '', '', '', o.to]);
      return { fecha };
    }
    case 'enviarFotosColegiado': {
      const [o] = args;
      const fecha = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const n = db.nfotos[o.id] || 0;
      if (!n) throw new Error('Este colegiado no tiene fotos');
      db.log.unshift([new Date().toLocaleString('es-ES'), APP.user.u, 'correo_fotos', o.id || '', '', '', o.to]);
      return { fecha, totalFotos: n, correos: Math.max(1, Math.ceil(n / 12)) };
    }
    case 'estadisticasFotos': return { fotos: db.fotosDrive || [] };
    case 'graciasEnviados': return { ...(db.sentGracias || {}) };
    case 'enviarGraciasColegiado': {
      const [o] = args;
      if (!o.prueba && (!db.entradas[o.id] || db.nfotos[o.id])) throw new Error('No le corresponde el agradecimiento');
      const fecha = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      db.sentGracias = db.sentGracias || {};
      if (!o.prueba) db.sentGracias[o.id] = fecha;
      return { fecha, correos: 1 };
    }
    case 'verLog':
      return { url: 'https://docs.google.com/spreadsheets', filas: db.log };
    case 'usuarios':
      return db.usuarios;
    case 'guardarUsuario': {
      const [u] = args;
      const idx = db.usuarios.findIndex(x => x.u === u.u);
      const pub = { u: u.u, nombre: u.nombre || u.u, rol: u.rol, perm: u.perm || [], activo: u.activo !== false };
      if (idx >= 0) db.usuarios[idx] = pub; else db.usuarios.push(pub);
      return pub;
    }
    case 'borrarUsuario':
      db.usuarios = db.usuarios.filter(x => x.u !== args[0]);
      return true;
    case 'cambiarClave':
      return { token: APP.token };
    case 'chatLeer': {
      db.chat = db.chat || [];
      db.chatFijados = db.chatFijados || [];
      db.chatVersion = db.chatVersion || 1;
      if (args[0] != null && Number(args[0]) === db.chatVersion) return { sinCambios: true, version: db.chatVersion };
      return { mensajes: db.chat.slice(-100), fijados: db.chatFijados, version: db.chatVersion };
    }
    case 'chatEnviar': {
      db.chat = db.chat || [];
      const texto = String(args[0] || '').trim().slice(0, 500);
      if (!texto) throw new Error('El mensaje está vacío');
      const urgente = args[1] === true;
      if (urgente && !['admin', 'superadmin'].includes(APP.user.rol)) throw new Error('Solo el administrador puede enviar avisos urgentes');
      const previo = db.chat.length ? db.chat[db.chat.length - 1].id : 0;
      const m = { id: Math.max(Date.now(), previo + 1), u: APP.user.u, nombre: APP.user.nombre || APP.user.u, texto };
      if (urgente) m.urgente = true;
      db.chat.push(m);
      db.chatVersion = (db.chatVersion || 1) + 1;
      return m;
    }
    case 'chatFijar': {
      const [id, fijar] = args;
      db.chatFijados = (db.chatFijados || []).filter(m => m.id !== Number(id));
      if (fijar !== false) {
        const m = (db.chat || []).find(x => x.id === Number(id));
        if (!m) throw new Error('Mensaje no encontrado');
        db.chatFijados.unshift({ ...m });
        db.chatFijados = db.chatFijados.slice(0, 5);
      }
      db.chatVersion = (db.chatVersion || 1) + 1;
      return { ok: true, fijados: db.chatFijados };
    }
    case 'chatBorrar':
      db.chat = (db.chat || []).filter(m => m.id !== Number(args[0]));
      db.chatFijados = (db.chatFijados || []).filter(m => m.id !== Number(args[0]));
      db.chatVersion = (db.chatVersion || 1) + 1;
      return { ok: true };
    case 'chatVaciar': {
      const n = (db.chat || []).length;
      db.chat = [];
      db.chatFijados = [];
      db.chatVersion = (db.chatVersion || 1) + 1;
      return { ok: true, borrados: n };
    }
    case 'cifrasAnios':
      return db.cifrasAnios || [];
    case 'guardarCifrasAnio': {
      const [anio, cifras] = args;
      db.cifrasAnios = (db.cifrasAnios || []).filter(x => x.anio !== Number(anio));
      const limpio = { anio: Number(anio), guardado: new Date().toLocaleString('es-ES'), por: APP.user.u, ...cifras };
      db.cifrasAnios.push(limpio);
      db.cifrasAnios.sort((x, y) => x.anio - y.anio);
      return limpio;
    }
    case 'turnosLeer': {
      const t = db.turnos || (db.turnos = { puestos: [], tareas: [], version: 1 });
      if (args[0] && Number(args[0]) === t.version) return { sinCambios: true, version: t.version };
      return JSON.parse(JSON.stringify(t));
    }
    case 'turnosGuardarPuestos': {
      const t = db.turnos || (db.turnos = { puestos: [], tareas: [], version: 1 });
      t.puestos = (args[0] || []).slice(0, 40).map((p, i) => ({ id: Date.now() + i, puesto: p.puesto, u: p.u || '', quien: p.quien || '', desde: p.desde || '', hasta: p.hasta || '' }));
      t.version++;
      return JSON.parse(JSON.stringify(t));
    }
    case 'tareaAnadir': {
      const t = db.turnos || (db.turnos = { puestos: [], tareas: [], version: 1 });
      t.tareas.push({ id: Date.now(), texto: String(args[0]).slice(0, 200), hecha: false });
      t.version++;
      return JSON.parse(JSON.stringify(t));
    }
    case 'tareaMarcar': {
      const t = db.turnos || (db.turnos = { puestos: [], tareas: [], version: 1 });
      const x = t.tareas.find(y => y.id === Number(args[0]));
      if (!x) throw new Error('Esa tarea ya no existe');
      x.hecha = !!args[1];
      x.por = x.hecha ? (APP.user.nombre || APP.user.u) : '';
      x.cuando = x.hecha ? new Date().toLocaleString('es-ES') : '';
      t.version++;
      return JSON.parse(JSON.stringify(t));
    }
    case 'tareaBorrar': {
      const t = db.turnos || (db.turnos = { puestos: [], tareas: [], version: 1 });
      t.tareas = t.tareas.filter(y => y.id !== Number(args[0]));
      t.version++;
      return JSON.parse(JSON.stringify(t));
    }
    case 'copiaSeguridad': {
      const fecha = new Date().toLocaleString('es-ES');
      db.copias = (db.copias || 0) + 1;
      db.copiaUltima = fecha;
      return { url: 'https://docs.google.com/spreadsheets/', fecha, colegiados: db.familias.length };
    }
    case 'resultadosEncuesta': {
      const e = db.encuesta || (db.encuesta = { n: 0 });
      e.n++;  // cada consulta "llega" una respuesta más, para ver que se actualiza
      const total = 6 + e.n;
      return {
        existe: true, total, aceptando: true, hasta: '2026-12-31', caducada: false,
        ultima: new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        actualizado: horaActual(),
        preguntas: [
          { tipo: 'escala', titulo: '¿Qué nota le dais a la fiesta en general?', opciones: ['1', '2', '3', '4', '5'], etiquetas: ['Nada', 'Muchísimo'],
            conteo: { 1: 0, 2: 0, 3: 1, 4: 2, 5: total - 3 }, otros: [], textos: [], respondidas: total, media: Math.round(((3 + 8 + 5 * (total - 3)) / total) * 10) / 10 },
          { tipo: 'varias', titulo: '¿Qué es lo que más os gustó?', opciones: ['Papá Noel', 'Las fotos', 'Las actividades', 'La merienda', 'Los regalos'],
            conteo: { 'Papá Noel': total - 1, 'Las fotos': 4, 'Las actividades': 3, 'La merienda': 2, 'Los regalos': 5 }, otros: ['El mago'], textos: [], respondidas: total },
          { tipo: 'una', titulo: '¿Cómo fue la entrada con el código QR?', opciones: ['Muy fácil', 'Fácil', 'Tuvimos algún problema'],
            conteo: { 'Muy fácil': total - 2, 'Fácil': 1, 'Tuvimos algún problema': 1 }, otros: [], textos: [], respondidas: total },
          { tipo: 'texto', titulo: '¿Qué mejoraríais?', opciones: [], conteo: {}, otros: [], respondidas: 2,
            textos: [{ t: 'Más sillas para los abuelos <b>prueba</b>', f: '22/12 19:05' }, { t: 'Todo genial, gracias', f: '22/12 18:40' }] }
        ]
      };
    }
    case 'copiasInfo':
      return { ultima: db.copiaUltima || '', total: db.copias || 0 };
    case 'borrarCopiasSeguridad': {
      if (!args[0]) throw new Error('Contraseña de administrador incorrecta');
      const n = db.copias || 0;
      db.copias = 0; db.copiaUltima = '';
      return { borradas: n };
    }
    default:
      return true;
  }
}
