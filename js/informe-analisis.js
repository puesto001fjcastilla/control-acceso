/* =====================================================================
 * INICIO ARCHIVO: js/informe-analisis.js
 * ESTADÍSTICAS DETALLADAS DEL EVENTO (para preparar el año que viene)
 *  - Asistencia por tamaño de familia, extras en la puerta, ritmo de llegada.
 *  - Puesto de fotos: fotos por familia, por fotógrafo y por hora, espera.
 *  - Puerta: entradas por persona del equipo, manuales, QR no válidos.
 *  - Correos: rebotes, confirmaciones, dominios, agradecimientos.
 *  - Encuesta: respuestas y medias.
 *  - Conclusiones automáticas para la próxima fiesta.
 * Todo se calcula en el navegador con los datos que ya tiene la app y con el
 * registro de actividad. Solo se muestran cifras agregadas (sin datos personales).
 * ===================================================================== */

const ANALISIS = { datos: null, cargando: false, ts: 0 };

/* ---------- INICIO BLOQUE: Utilidades ---------- */
function fechaLog_(v) {
  if (typeof fechaRegistro_ === 'function') return fechaRegistro_(v);
  const t = Date.parse(v);
  return isNaN(t) ? 0 : t;
}
function diaClave_(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function mediana_(l) {
  if (!l.length) return null;
  const s = [...l].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
function percentil_(l, p) {
  if (!l.length) return null;
  const s = [...l].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))];
}
function contar_(l) {
  const m = {};
  l.forEach(k => { m[k] = (m[k] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
function nombreUsuario_(u) {
  return u || 'desconocido';
}
/* ---------- FIN BLOQUE: Utilidades ---------- */

/* ---------- INICIO BLOQUE: Carga de datos extra (registro, correo, encuesta) ---------- */
/** Cada dato se pide por separado y con tiempo máximo: lo que llega se pinta enseguida,
    y si algo tarda demasiado (p. ej. leer todas las fotos de Drive) no bloquea el resto. */
function conTiempoMax_(promesa, ms) {
  return Promise.race([promesa, new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), ms))]);
}
async function cargarDatosAnalisis_(forzar) {
  if (ANALISIS.cargando) return;
  if (!forzar && ANALISIS.datos && Date.now() - ANALISIS.ts < 60000) return;
  ANALISIS.cargando = true;
  const extra = { log: [], logOk: false, encuesta: null, fotosDrive: null, pendientes: new Set() };
  ANALISIS.datos = extra;
  ANALISIS.ts = Date.now();
  const pedir = (nombre, fn, ms = 40000) => {
    extra.pendientes.add(nombre);
    return conTiempoMax_(Promise.resolve().then(fn), ms).catch(() => {}).finally(() => {
      extra.pendientes.delete(nombre);
      pintarAnalisis_();
    });
  };
  const tareas = [];
  if (esAdmin() || tienePermiso('log')) {
    tareas.push(pedir('registro de actividad', () => apiCall('verLog', 1000).then(r => { extra.log = r.filas || []; extra.logOk = true; })));
  }
  if (tienePermiso('correos')) {
    tareas.push(pedir('correos', () => apiCall('estadoCorreo').then(r => { APP.correoCfg = r; if (typeof pintarInforme === 'function') pintarInforme(); })));
    if (typeof cargarGraciasEnviados === 'function') tareas.push(pedir('agradecimientos', () => cargarGraciasEnviados()));
  }
  if (esAdmin() || tienePermiso(['exportar', 'log'])) {
    tareas.push(pedir('fotos de Drive', () => apiCall('estadisticasFotos').then(r => { extra.fotosDrive = Array.isArray(r?.fotos) ? r.fotos : null; }), 60000));
  }
  tareas.push(pedir('encuesta', () => apiCall('resultadosEncuesta').then(r => { extra.encuesta = r; })));
  pintarAnalisis_();
  await Promise.all(tareas);
  ANALISIS.cargando = false;
  pintarAnalisis_();
}
/* ---------- FIN BLOQUE: Carga de datos extra ---------- */

/* ---------- INICIO BLOQUE: Cálculo ---------- */
function calcularAnalisis() {
  const d = calcularInforme();
  const c = d.cifras;
  const ex = ANALISIS.datos || { log: [], logOk: false, encuesta: null, fotosDrive: null };
  const fams = d.fams;
  const vino = f => !!d.entradas[f.id];
  const nkids = f => (Array.isArray(f.kids) ? f.kids.length : 0);

  // 1) Asistencia según el nº de niños inscritos
  const grupos = [['Sin niños', f => nkids(f) === 0], ['1 niño/a', f => nkids(f) === 1], ['2 niños', f => nkids(f) === 2], ['3 niños', f => nkids(f) === 3], ['4 o más', f => nkids(f) >= 4]];
  const porTamano = grupos.map(([etq, fn]) => {
    const l = fams.filter(fn);
    const v = l.filter(vino);
    return { etq, inscritas: l.length, vinieron: v.length, pct: pct_(v.length, l.length) };
  }).filter(g => g.inscritas > 0);

  // 2) Extras añadidos en la puerta y personas totales
  const asist = d.asistieron;
  const extrasAdultos = asist.reduce((a, f) => a + Number(f.extraAdultos || 0), 0);
  const extrasNinos = asist.reduce((a, f) => a + Number(f.extraNinos || 0), 0);
  const famConExtras = asist.filter(f => Number(f.extraAdultos || 0) + Number(f.extraNinos || 0) > 0).length;
  const personas = c.ninosAsistieron + c.adultosAsistieron;

  // 3) Ritmo de llegada: cuándo había llegado el 25 / 50 / 75 / 90 %
  const mins = asist.map(f => minutosDeHora_(d.entradas[f.id])).filter(x => x != null);
  const ritmo = [25, 50, 75, 90].map(p => ({ p, hora: horaDeMinutos_(percentil_(mins, p)) }));
  const duracionLlegadas = mins.length ? Math.max(...mins) - Math.min(...mins) : 0;

  // 4) Fotos por familia
  const nf = fams.map(f => Number(d.nfotos[f.id] || 0)).filter(n => n > 0);
  const distFotos = [['1 foto', n => n === 1], ['2 fotos', n => n === 2], ['3 fotos', n => n === 3], ['4 fotos', n => n === 4], ['5 o más', n => n >= 5]]
    .map(([etq, fn]) => ({ etq, familias: nf.filter(fn).length }));
  const mediaFotos = nf.length ? Math.round((nf.reduce((a, n) => a + n, 0) / nf.length) * 10) / 10 : 0;

  // 5) Registro de actividad: solo el día de la fiesta (el día con más entradas)
  const filas = (ex.log || []).map(r => ({ t: fechaLog_(r[0]), u: String(r[1] || ''), a: String(r[2] || ''), id: String(r[3] || '') })).filter(r => r.t);
  const diasEntrada = contar_(filas.filter(r => r.a === 'entrada' || r.a === 'entrada_manual').map(r => diaClave_(r.t)));
  const diaFiesta = diasEntrada.length ? diasEntrada[0][0] : null;
  // Solo lo ocurrido el día de la fiesta y a partir de la hora de inicio (lo anterior fueron pruebas)
  const inicioMin = minutoInicioEvento();
  const desdeInicio = t => { const x = new Date(t); return x.getHours() * 60 + x.getMinutes() >= inicioMin; };
  const delDia = diaFiesta ? filas.filter(r => diaClave_(r.t) === diaFiesta && desdeInicio(r.t)) : [];
  const deTipo = (...a) => delDia.filter(r => a.includes(r.a));

  // Fotos: mejor desde Drive (cada foto guarda quién la hizo y cuándo); si no, del registro
  const desdeDrive = Array.isArray(ex.fotosDrive) && ex.fotosDrive.length > 0;
  let fotosLog = desdeDrive
    ? ex.fotosDrive.map(x => ({ t: Number(x.ts), u: String(x.u || ''), id: String(x.id || '') })).filter(x => x.t)
    : deTipo('foto');
  if (desdeDrive && diaFiesta) {
    const delDiaD = fotosLog.filter(r => diaClave_(r.t) === diaFiesta && desdeInicio(r.t));
    if (delDiaD.length) fotosLog = delDiaD;      // fuera quedan las fotos de prueba de otros días
  }
  const porFotografo = contar_(fotosLog.map(r => nombreUsuario_(r.u)));
  const familiasPorFotografo = {};
  fotosLog.forEach(r => { (familiasPorFotografo[nombreUsuario_(r.u)] = familiasPorFotografo[nombreUsuario_(r.u)] || new Set()).add(r.id); });
  const escaneosFoto = contar_(deTipo('foto_turno', 'foto_escaneo').map(r => nombreUsuario_(r.u)));
  const porPuerta = contar_(deTipo('entrada', 'entrada_manual').map(r => nombreUsuario_(r.u)));
  const fotosPorHora = contar_(fotosLog.map(r => String(new Date(r.t).getHours()).padStart(2, '0') + ':00')).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const horaPuntaFotos = fotosPorHora.reduce((a, x) => (!a || x[1] > a[1] ? x : a), null);

  // Espera entre la entrada y la primera foto (minutos)
  const primeraFoto = {};
  fotosLog.forEach(r => { if (!primeraFoto[r.id] || r.t < primeraFoto[r.id]) primeraFoto[r.id] = r.t; });
  const esperas = Object.entries(primeraFoto).map(([id, t]) => {
    const me = minutosDeHora_(d.entradas[id]);
    if (me == null) return null;
    const dt = new Date(t);
    const w = dt.getHours() * 60 + dt.getMinutes() - me;
    return w >= 0 && w < 300 ? w : null;
  }).filter(x => x != null);

  const incidencias = {
    qrInvalidos: deTipo('qr_invalido').length,
    entradasManuales: deTipo('entrada_manual').length,
    entradasAnuladas: deTipo('entrada_anulada').length,
    fotosBorradas: deTipo('foto_borrada').length,
    extrasEnPuerta: deTipo('familia_extras').length,
    altasEnElDia: deTipo('familia_alta').length
  };

  // 6) Correos
  const cfg = APP.correoCfg || {};
  const rebotes = Object.keys(cfg.rebotes || {}).length;
  const confirmadosIds = Object.keys(cfg.confirmados || {});
  const confirmados = confirmadosIds.length;
  const conInv = fams.filter(f => d.sent[f.id]);
  const confSet = new Set(confirmadosIds);
  const asistConf = conInv.filter(f => confSet.has(f.id));
  const asistNoConf = conInv.filter(f => !confSet.has(f.id));
  const gracias = Object.keys(APP.sentGracias || {}).length;
  const sinEmail = fams.filter(f => !f.email).length;
  const dominios = contar_(fams.filter(f => f.email).map(f => {
    const dom = String(f.email).split('@')[1]?.toLowerCase().trim() || '?';
    if (/^(hotmail|outlook|live|msn)\./.test(dom)) return 'Hotmail / Outlook';
    if (/^(gmail|googlemail)\./.test(dom)) return 'Gmail';
    if (/^(yahoo|ymail)\./.test(dom)) return 'Yahoo';
    if (/^(icloud|me|mac)\./.test(dom)) return 'iCloud';
    if (/sas\.junta|juntadeandalucia/.test(dom)) return 'Junta / SAS';
    return 'Otros';
  }));

  // 7) Encuesta
  const enc = ex.encuesta && ex.encuesta.existe ? ex.encuesta : null;
  const escalas = enc ? (enc.preguntas || []).filter(q => q.tipo === 'escala' && q.media != null).map(q => ({ titulo: q.titulo, media: q.media, max: Number(q.opciones?.[q.opciones.length - 1] || 5), n: q.respondidas })) : [];
  const correosFinales = c.fotosEnviadas + gracias;

  const a = {
    d, c, porTamano, extrasAdultos, extrasNinos, famConExtras, personas, ritmo, duracionLlegadas,
    distFotos, mediaFotos, logOk: ex.logOk || desdeDrive, desdeDrive, diaFiesta, porFotografo, escaneosFoto,
    familiasPorFotografo: Object.fromEntries(Object.entries(familiasPorFotografo).map(([k, v]) => [k, v.size])), porPuerta, fotosPorHora, horaPuntaFotos,
    esperaMediana: mediana_(esperas), esperaP90: percentil_(esperas, 90), nEsperas: esperas.length, incidencias,
    rebotes, confirmados, invitaciones: conInv.length,
    pctAsistConf: pct_(asistConf.filter(vino).length, asistConf.length), nConf: asistConf.length,
    pctAsistNoConf: pct_(asistNoConf.filter(vino).length, asistNoConf.length), nNoConf: asistNoConf.length,
    gracias, sinEmail, dominios, enc, escalas, correosFinales,
    tasaEncuesta: enc ? pct_(enc.total, correosFinales || c.familiasAsistieron) : 0
  };
  a.conclusiones = conclusiones_(a);
  return a;
}

/** Frases útiles para preparar la próxima fiesta, a partir de los números. */
function conclusiones_(a) {
  const c = a.c, l = [];
  const noShow = c.familiasInscritas - c.familiasAsistieron;
  if (c.familiasInscritas && c.familiasAsistieron) {
    const pa = pct_(c.familiasAsistieron, c.familiasInscritas);
    l.push(`Vino el ${pa} % de las familias inscritas (${noShow} no vinieron). Para el año que viene, si el aforo es el límite, se puede admitir en torno a un ${Math.max(0, Math.round(100 / (pa / 100) - 100))} % más de inscripciones de las plazas reales.`);
  }
  if (a.personas) l.push(`Asistieron ${a.personas} personas en total (${c.ninosAsistieron} niños y ${c.adultosAsistieron} adultos). Úsalo para calcular sillas, regalos, merienda y seguro.`);
  if (a.extrasAdultos + a.extrasNinos > 0) l.push(`En la puerta se añadieron ${a.extrasAdultos} adultos y ${a.extrasNinos} niños que no estaban inscritos (${a.famConExtras} familias). Conviene preguntar por acompañantes al inscribirse o prever ese margen.`);
  if (c.minutoHoraPunta != null) {
    const r50 = a.ritmo.find(x => x.p === 50)?.hora, r90 = a.ritmo.find(x => x.p === 90)?.hora;
    l.push(`Hora punta en la puerta: ${horaDeMinutos_(c.minutoHoraPunta)}–${horaDeMinutos_(c.minutoHoraPunta + 15)} (${c.entradasHoraPunta} familias en 15 min). A las ${r50} ya había llegado la mitad y a las ${r90} el 90 %: refuerza la puerta en ese tramo y la siguiente actividad puede empezar a partir de las ${r90}.`);
  }
  const grande = a.porTamano.filter(g => g.inscritas >= 3).sort((x, y) => x.pct - y.pct)[0];
  if (grande && a.porTamano.length > 1) l.push(`Las familias que menos acudieron fueron las de «${grande.etq}» (${grande.pct} %).`);
  if (c.familiasAsistieron) l.push(`El ${pct_(c.familiasConFoto, c.familiasAsistieron)} % de las familias que vinieron se hizo la foto con Papá Noel (media de ${a.mediaFotos} fotos por familia).${pct_(c.familiasConFoto, c.familiasAsistieron) < 70 ? ' Se puede anunciar más el puesto de fotos (megafonía o cartel en la entrada).' : ''}`);
  if (a.horaPuntaFotos) l.push(`Momento de más trabajo en el puesto de fotos: de ${a.horaPuntaFotos[0]} a ${String(Number(a.horaPuntaFotos[0].slice(0, 2)) + 1).padStart(2, '0')}:00 (${a.horaPuntaFotos[1]} fotos). Si hubo cola, pon un segundo fotógrafo en esa hora.`);
  if (a.esperaMediana != null) l.push(`De media, las familias se hacían la foto ${a.esperaMediana} min después de entrar (el 90 %, antes de ${a.esperaP90} min).`);
  if (a.invitaciones && a.rebotes) l.push(`${a.rebotes} invitaciones rebotaron (${pct_(a.rebotes, a.invitaciones)} %): revisa esos correos en el censo antes del próximo año.`);
  if (a.nConf && a.nNoConf) l.push(`De quienes confirmaron la invitación vino el ${a.pctAsistConf} %; de quienes no confirmaron, el ${a.pctAsistNoConf} %. ${a.pctAsistConf > a.pctAsistNoConf + 10 ? 'Pedir confirmación ayuda a prever la asistencia real.' : 'Confirmar no cambió mucho la asistencia.'}`);
  if (a.sinEmail) l.push(`${a.sinEmail} inscritos no tenían email: no pudieron recibir QR ni fotos. Haz obligatorio el email en la inscripción.`);
  if (a.incidencias.qrInvalidos) l.push(`Hubo ${a.incidencias.qrInvalidos} lecturas de QR no válido en la puerta. Si se repite, revisa con «Revisar QR enviados».`);
  if (a.incidencias.entradasManuales) l.push(`${a.incidencias.entradasManuales} entradas se marcaron a mano (sin QR): eso indica gente que no traía el QR a mano.`);
  if (a.enc) {
    l.push(`La encuesta tiene ${a.enc.total} respuestas (${a.tasaEncuesta} % de los correos finales enviados).${a.enc.total < 20 ? ' Para tener más respuestas, recuérdala en un segundo correo o con un QR en la salida.' : ''}`);
    const peor = [...a.escalas].sort((x, y) => (x.media / x.max) - (y.media / y.max))[0];
    if (peor && a.escalas.length > 1) l.push(`Lo peor valorado en la encuesta: «${peor.titulo}» (${peor.media} de ${peor.max}). Es lo primero a mejorar.`);
  }
  return l;
}
/* ---------- FIN BLOQUE: Cálculo ---------- */

/* ---------- INICIO BLOQUE: Pintar en la ventana del informe ---------- */
function barraAnalisis_(etq, n, max, extra) {
  return `<div class="flex items-center gap-2 text-[11px]">
    <span class="w-28 shrink-0 text-slate-600 truncate" title="${escapeHtml(etq)}">${escapeHtml(etq)}</span>
    <div class="flex-1 h-3 rounded-full bg-hielo-100 overflow-hidden"><div class="h-full rounded-full bg-codegra-700" style="width:${max ? (n / max) * 100 : 0}%"></div></div>
    <span class="w-16 text-right font-bold text-codegra-900">${n}${extra ? ` <span class="font-semibold text-slate-500">${extra}</span>` : ''}</span>
  </div>`;
}
function cajaAnalisis_(titulo, html) {
  return `<div class="rounded-2xl bg-white border border-hielo-200 p-4 space-y-1.5"><p class="text-xs font-bold text-codegra-900 mb-2">${titulo}</p>${html}</div>`;
}
function datoAnalisis_(etq, valor) {
  return `<div class="flex justify-between gap-3 text-[11px] border-b border-hielo-100 py-1"><span class="text-slate-600">${etq}</span><span class="font-bold text-codegra-900 text-right">${valor}</span></div>`;
}

function pintarAnalisis_() {
  const cont = document.getElementById('informe-analisis');
  if (!cont) return;
  if (!ANALISIS.datos || Date.now() - ANALISIS.ts > 60000) {
    if (!ANALISIS.cargando) { cargarDatosAnalisis_(); return; }
  }
  if (!ANALISIS.datos) return;
  const a = calcularAnalisis();
  const c = a.c;
  const maxT = Math.max(1, ...a.porTamano.map(g => g.inscritas));
  const maxF = Math.max(1, ...a.distFotos.map(g => g.familias));
  const lista = (l, vacio) => l.length ? (() => { const m = Math.max(...l.map(x => x[1])); return l.map(([k, n]) => barraAnalisis_(k, n, m)).join(''); })() : `<p class="text-[11px] text-slate-500">${vacio}</p>`;
  const sinLog = a.logOk ? '' : '<p class="text-[11px] text-amber-700 font-semibold">Para ver esta parte hace falta permiso de «Actividad».</p>';

  const pend = [...(ANALISIS.datos.pendientes || [])];
  cont.innerHTML = `
    ${pend.length ? `<p class="text-[11px] font-semibold text-codegra-700 flex items-center gap-1.5"><span class="inline-block w-3 h-3 rounded-full border-2 border-codegra-700 border-t-transparent animate-spin"></span> Cargando ${escapeHtml(pend.join(', '))}… lo demás ya está listo.</p>` : ''}
    ${cajaAnalisis_('💡 Conclusiones para el año que viene', a.conclusiones.length
      ? `<ul class="list-disc pl-4 space-y-1.5 text-[12px] text-slate-700">${a.conclusiones.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`
      : '<p class="text-[11px] text-slate-500">Aún no hay datos suficientes.</p>')}

    <div class="grid md:grid-cols-2 gap-3">
      ${cajaAnalisis_('👨‍👩‍👧 Asistencia según nº de niños inscritos', a.porTamano.map(g => barraAnalisis_(g.etq, g.vinieron, maxT, `/ ${g.inscritas} · ${g.pct}%`)).join(''))}
      ${cajaAnalisis_('🚪 Llegadas y aforo real',
        datoAnalisis_('Personas que vinieron', `${a.personas} (${c.ninosAsistieron} niños + ${c.adultosAsistieron} adultos)`) +
        datoAnalisis_('Añadidos en la puerta', `+${a.extrasAdultos} adultos · +${a.extrasNinos} niños (${a.famConExtras} familias)`) +
        a.ritmo.map(r => datoAnalisis_(`Había llegado el ${r.p} %`, r.hora ? `a las ${r.hora}` : '–')).join('') +
        datoAnalisis_('Tiempo entre la 1ª y la última llegada', a.duracionLlegadas ? `${Math.floor(a.duracionLlegadas / 60)} h ${a.duracionLlegadas % 60} min` : '–'))}
      ${cajaAnalisis_('📸 Fotos por familia',
        a.distFotos.map(g => barraAnalisis_(g.etq, g.familias, maxF, 'fam.')).join('') +
        datoAnalisis_('Media de fotos por familia fotografiada', a.mediaFotos) +
        (a.nEsperas ? datoAnalisis_('Espera desde la entrada hasta la 1ª foto', `${a.esperaMediana} min de media · 90 % antes de ${a.esperaP90} min`) : ''))}
      ${cajaAnalisis_('🕒 Fotos por hora', sinLog || lista(a.fotosPorHora, 'Sin fotos en el registro del día de la fiesta.'))}
      ${cajaAnalisis_('🎅 Fotos por fotógrafo', (a.porFotografo.length
        ? (() => { const m = Math.max(...a.porFotografo.map(x => x[1])); return a.porFotografo.map(([u, n]) => barraAnalisis_(u, n, m, `· ${a.familiasPorFotografo[u] || 0} fam.`)).join(''); })()
        : (sinLog || '<p class="text-[11px] text-slate-500">Sin datos.</p>')) +
        (a.escaneosFoto.length ? '<p class="text-[11px] font-bold text-codegra-800 pt-2">QR escaneados en el puesto de fotos</p>' + lista(a.escaneosFoto, '') : '') +
        `<p class="text-[10px] text-slate-400 pt-1">${a.desdeDrive ? 'Datos leídos de las fotos guardadas en Drive.' : 'Datos del registro de actividad.'}</p>`)}
      ${cajaAnalisis_('🎟️ Entradas por persona en la puerta', sinLog || lista(a.porPuerta, 'Sin datos.'))}
      ${cajaAnalisis_('⚠️ Incidencias del día', sinLog || (
        datoAnalisis_('QR no válidos leídos', a.incidencias.qrInvalidos) +
        datoAnalisis_('Entradas marcadas a mano (sin QR)', a.incidencias.entradasManuales) +
        datoAnalisis_('Entradas anuladas', a.incidencias.entradasAnuladas) +
        datoAnalisis_('Veces que se añadieron extras en la puerta', a.incidencias.extrasEnPuerta) +
        datoAnalisis_('Colegiados dados de alta ese día', a.incidencias.altasEnElDia) +
        datoAnalisis_('Fotos borradas', a.incidencias.fotosBorradas)))}
      ${cajaAnalisis_('✉️ Correos',
        datoAnalisis_('Invitaciones enviadas', `${a.invitaciones} de ${c.familiasInscritas}`) +
        datoAnalisis_('Rebotadas (no llegaron)', `${a.rebotes} · ${pct_(a.rebotes, a.invitaciones)} %`) +
        datoAnalisis_('Confirmaron que la recibieron', `${a.confirmados} · ${pct_(a.confirmados, a.invitaciones)} %`) +
        (a.nConf && a.nNoConf ? datoAnalisis_('Vinieron: confirmados / no confirmados', `${a.pctAsistConf} % / ${a.pctAsistNoConf} %`) : '') +
        datoAnalisis_('Correos con fotos enviados', c.fotosEnviadas) +
        datoAnalisis_('Agradecimientos (sin foto) enviados', a.gracias) +
        datoAnalisis_('Inscritos sin email', a.sinEmail))}
      ${cajaAnalisis_('📮 Proveedores de correo de los inscritos', lista(a.dominios.map(([k, n]) => [k, n]), 'Sin emails.'))}
      ${cajaAnalisis_('⭐ Encuesta de satisfacción', a.enc
        ? datoAnalisis_('Respuestas', `${a.enc.total} · ${a.tasaEncuesta} % de los correos finales`) +
          a.escalas.map(q => datoAnalisis_(q.titulo, `${q.media} / ${q.max}`)).join('') +
          '<p class="text-[11px] text-slate-500 pt-1">El detalle completo está en el botón «Encuesta» del censo.</p>'
        : '<p class="text-[11px] text-slate-500">Encuesta no disponible.</p>')}
    </div>
    ${a.logOk && a.diaFiesta ? `<p class="text-[10px] text-slate-400">Fotos, puerta e incidencias: ${a.diaFiesta.split('-').reverse().join('/')} desde las ${escapeHtml(horaInicioEvento())} (lo anterior fueron pruebas) · registro de actividad: últimas 1.000 anotaciones.</p>` : ''}`;
  refreshIcons();
}
/* ---------- FIN BLOQUE: Pintar ---------- */

/* ---------- INICIO BLOQUE: Hojas extra para el Excel y cifras para guardar ---------- */
function hojasAnalisisExcel_() {
  if (!ANALISIS.datos) return [];
  const a = calcularAnalisis();
  const c = a.c;
  const conc = [['Conclusiones para la próxima fiesta'], []];
  a.conclusiones.forEach(x => conc.push([x]));
  const tam = [['Niños inscritos', 'Familias inscritas', 'Vinieron', '% asistencia']];
  a.porTamano.forEach(g => tam.push([g.etq, g.inscritas, g.vinieron, g.pct]));
  const fot = [['Fotos por familia', 'Familias']];
  a.distFotos.forEach(g => fot.push([g.etq, g.familias]));
  fot.push([], ['Media de fotos por familia fotografiada', a.mediaFotos], ['Espera mediana entrada → 1ª foto (min)', a.esperaMediana ?? ''], ['Espera del 90 % (min)', a.esperaP90 ?? ''], [], ['Hora', 'Fotos']);
  a.fotosPorHora.forEach(x => fot.push(x));
  const eq = [['Persona del equipo', 'Entradas en puerta', 'Fotos hechas', 'Familias fotografiadas', 'QR escaneados en fotos']];
  const usuarios = new Set([...a.porPuerta.map(x => x[0]), ...a.porFotografo.map(x => x[0]), ...a.escaneosFoto.map(x => x[0])]);
  const de_ = (l, u) => (l.find(x => x[0] === u) || [0, 0])[1];
  usuarios.forEach(u => eq.push([u, de_(a.porPuerta, u), de_(a.porFotografo, u), a.familiasPorFotografo[u] || 0, de_(a.escaneosFoto, u)]));
  const corr = [['Concepto', 'Cantidad', '%'],
    ['Invitaciones enviadas', a.invitaciones, pct_(a.invitaciones, c.familiasInscritas)],
    ['Rebotadas', a.rebotes, pct_(a.rebotes, a.invitaciones)],
    ['Confirmaron recepción', a.confirmados, pct_(a.confirmados, a.invitaciones)],
    ['Asistencia de quienes confirmaron (%)', a.pctAsistConf],
    ['Asistencia de quienes no confirmaron (%)', a.pctAsistNoConf],
    ['Correos con fotos', c.fotosEnviadas],
    ['Agradecimientos sin foto', a.gracias],
    ['Inscritos sin email', a.sinEmail], [], ['Proveedor de correo', 'Inscritos', '%']];
  const totEm = a.dominios.reduce((s, x) => s + x[1], 0);
  a.dominios.forEach(([k, n]) => corr.push([k, n, pct_(n, totEm)]));
  const otros = [['Concepto', 'Cantidad'],
    ['Personas que vinieron', a.personas], ['Adultos añadidos en la puerta', a.extrasAdultos], ['Niños añadidos en la puerta', a.extrasNinos],
    ['Familias con extras', a.famConExtras], ...a.ritmo.map(r => [`Hora a la que había llegado el ${r.p} %`, r.hora]),
    ['QR no válidos', a.incidencias.qrInvalidos], ['Entradas manuales', a.incidencias.entradasManuales], ['Entradas anuladas', a.incidencias.entradasAnuladas],
    ['Fotos borradas', a.incidencias.fotosBorradas]];
  const hojas = [
    { nombre: 'Conclusiones', filas: conc, negrita: [0], anchos: [140] },
    { nombre: 'Asistencia por tamaño', filas: tam, negrita: [0], anchos: [18, 18, 10, 13] },
    { nombre: 'Llegadas y aforo', filas: otros, negrita: [0], anchos: [40, 12] },
    { nombre: 'Fotos', filas: fot, negrita: [0], anchos: [40, 10] },
    { nombre: 'Equipo', filas: eq, negrita: [0], anchos: [24, 18, 14, 22, 22] },
    { nombre: 'Correos', filas: corr, negrita: [0], anchos: [40, 10, 8] }
  ];
  if (a.enc) {
    const en = [['Pregunta', 'Media', 'Máximo', 'Respuestas'], ...a.escalas.map(q => [q.titulo, q.media, q.max, q.n]), [], ['Respuestas totales', a.enc.total]];
    hojas.push({ nombre: 'Encuesta (medias)', filas: en, negrita: [0], anchos: [60, 8, 9, 12] });
  }
  return hojas;
}

/** Cifras extra que se guardan para comparar con otros años (solo números). */
function cifrasExtraAnalisis_() {
  if (!ANALISIS.datos) return {};
  const a = calcularAnalisis();
  const m50 = minutosDeHora_(a.ritmo.find(x => x.p === 50)?.hora);
  return {
    personasAsistieron: a.personas, extrasAdultos: a.extrasAdultos, extrasNinos: a.extrasNinos,
    rebotes: a.rebotes, confirmados: a.confirmados, agradecimientos: a.gracias,
    respuestasEncuesta: a.enc ? a.enc.total : 0, mediaFotosX10: Math.round(a.mediaFotos * 10),
    minutoMitadLlegadas: m50 ?? undefined, esperaFotoMin: a.esperaMediana ?? undefined
  };
}
/* ---------- FIN BLOQUE: Hojas extra ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/informe-analisis.js
 * ===================================================================== */
