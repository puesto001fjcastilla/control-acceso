/* =====================================================================
 * INICIO ARCHIVO: js/informe.js
 * INFORME FINAL DE LA FIESTA Y COMPARATIVA ENTRE AÑOS
 *  - Cifras de asistencia, llegadas por franja de 15 minutos y fotos.
 *  - Descarga en Excel (.xlsx) con varias hojas.
 *  - El administrador puede guardar las cifras del año (solo números, sin
 *    ningún dato personal) para compararlas con las fiestas siguientes.
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Configuración ---------- */
const ANIO_EVENTO = 2026;
const LIB_XLSX = './js/libs/xlsx-mini.js?v=1';
let INFORME_ANIOS = null; // cifras guardadas de otros años (se piden al servidor)
// Hora a la que empezó la fiesta: todo lo anterior de ese día fueron pruebas y no cuenta
const CLAVE_INICIO_EVENTO = 'navidad2026_hora_inicio_evento';
function horaInicioEvento() {
  return localStorage.getItem(CLAVE_INICIO_EVENTO) || '17:00';
}
function minutoInicioEvento() {
  return minutosDeHora_(horaInicioEvento()) ?? 0;
}
function cambiarHoraInicioEvento(v) {
  if (!/^\d{1,2}:\d{2}$/.test(v || '')) return;
  localStorage.setItem(CLAVE_INICIO_EVENTO, v);
  if (typeof ANALISIS !== 'undefined') ANALISIS.ts = Date.now();   // no hace falta volver a pedir datos
  pintarInforme();
}
/* ---------- FIN BLOQUE: Configuración ---------- */

/* ---------- INICIO BLOQUE: Cálculo de cifras ---------- */
function minutosDeHora_(h) {
  const m = String(h || '').match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function horaDeMinutos_(min) {
  if (min == null) return '';
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
}
function pct_(a, b) {
  return b ? Math.round((a / b) * 1000) / 10 : 0;
}

function calcularInforme() {
  const fams = APP.familias || [];
  const e = APP.estado || {};
  // Entradas anteriores al inicio de la fiesta = pruebas: no cuentan como asistencia
  const inicio = minutoInicioEvento();
  const entradasPrueba = [];
  const entradas = {};
  Object.entries(e.entradas || {}).forEach(([id, h]) => {
    const m = minutosDeHora_(h);
    if (m != null && m < inicio) entradasPrueba.push(id); else entradas[id] = h;
  });
  const nfotos = e.nfotos || {};
  // Las marcas de envío pueden venir del estado o de la configuración de correo: se juntan
  const sent = { ...(APP.correoCfg?.sent || {}), ...(e.sent || {}) };
  const sentFotos = { ...(APP.correoCfg?.sentFotos || {}), ...(e.sentFotos || {}) };
  const ninos = f => (Array.isArray(f.kids) ? f.kids.length : 0) + Number(f.extraNinos || 0);
  const adultos = f => 1 + Number(f.extraAdultos || 0);

  const asistieron = fams.filter(f => entradas[f.id]);
  const conFoto = fams.filter(f => Number(nfotos[f.id] || 0) > 0);

  // Llegadas por franja de 15 minutos
  const minutos = asistieron.map(f => ({ f, min: minutosDeHora_(entradas[f.id]) })).filter(x => x.min != null);
  const franjas = [];
  if (minutos.length) {
    const ini = Math.floor(Math.min(...minutos.map(x => x.min)) / 15) * 15;
    const fin = Math.floor(Math.max(...minutos.map(x => x.min)) / 15) * 15;
    let acumulado = 0;
    for (let m = ini; m <= fin; m += 15) {
      const en = minutos.filter(x => x.min >= m && x.min < m + 15);
      acumulado += en.length;
      franjas.push({
        desde: m,
        etiqueta: `${horaDeMinutos_(m)}–${horaDeMinutos_(m + 15)}`,
        familias: en.length,
        ninos: en.reduce((a, x) => a + ninos(x.f), 0),
        acumulado
      });
    }
  }
  const punta = franjas.reduce((a, x) => (!a || x.familias > a.familias ? x : a), null);

  const cifras = {
    familiasInscritas: fams.length,
    ninosInscritos: fams.reduce((a, f) => a + ninos(f), 0),
    adultosInscritos: fams.reduce((a, f) => a + adultos(f), 0),
    familiasAsistieron: asistieron.length,
    ninosAsistieron: asistieron.reduce((a, f) => a + ninos(f), 0),
    adultosAsistieron: asistieron.reduce((a, f) => a + adultos(f), 0),
    familiasConFoto: conFoto.length,
    fotos: Object.values(nfotos).reduce((a, n) => a + Number(n || 0), 0),
    invitacionesEnviadas: fams.filter(f => sent[f.id]).length,
    fotosEnviadas: fams.filter(f => sentFotos[f.id]).length,
    minutoPrimeraEntrada: minutos.length ? Math.min(...minutos.map(x => x.min)) : null,
    minutoUltimaEntrada: minutos.length ? Math.max(...minutos.map(x => x.min)) : null,
    minutoHoraPunta: punta ? punta.desde : null,
    entradasHoraPunta: punta ? punta.familias : 0
  };
  return { cifras, franjas, fams, asistieron, entradas, entradasPrueba, nfotos, sent, sentFotos, ninos, adultos };
}
/* ---------- FIN BLOQUE: Cálculo de cifras ---------- */

/* ---------- INICIO BLOQUE: Ventana del informe ---------- */
async function abrirInforme() {
  if (!(esAdmin() || tienePermiso('exportar'))) return showToast('No tienes permiso para ver el informe', 'error');
  let modal = document.getElementById('modal-informe');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal-informe';
    modal.className = 'fixed inset-0 z-[65] bg-codegra-900/60 flex items-end md:items-center justify-center md:p-4';
    modal.addEventListener('click', (ev) => { if (ev.target === modal) cerrarInforme(); });
    document.body.appendChild(modal);
  }
  modal.classList.remove('hidden');
  if (typeof ANALISIS !== 'undefined') ANALISIS.ts = 0;   // datos frescos al abrir
  pintarInforme();
  try {
    INFORME_ANIOS = await apiCall('cifrasAnios');
  } catch (e) {
    INFORME_ANIOS = INFORME_ANIOS || [];
  }
  pintarInforme();
}

function cerrarInforme() {
  document.getElementById('modal-informe')?.classList.add('hidden');
}

function pintarInforme() {
  const modal = document.getElementById('modal-informe');
  if (!modal || modal.classList.contains('hidden')) return;
  const { cifras: c, franjas, entradasPrueba } = calcularInforme();
  const tarjeta = (titulo, valor, sub) => `
    <div class="rounded-2xl bg-white border border-hielo-200 p-3">
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500">${titulo}</p>
      <p class="font-festive font-bold text-2xl text-codegra-900 leading-tight mt-1">${valor}</p>
      ${sub ? `<p class="text-[11px] text-slate-500">${sub}</p>` : ''}
    </div>`;
  const maxF = Math.max(1, ...franjas.map(f => f.familias));
  // Varios tramos seguidos sin nadie se juntan en una sola línea
  const visibles = [];
  franjas.forEach(f => {
    const ult = visibles[visibles.length - 1];
    if (!f.familias && ult && ult.vacio) { ult.hasta = f.desde + 15; ult.n++; return; }
    if (!f.familias) { visibles.push({ vacio: true, desde: f.desde, hasta: f.desde + 15, n: 1 }); return; }
    visibles.push(f);
  });
  const barras = franjas.length
    ? visibles.map(f => f.vacio
      ? (f.n > 1
        ? `<div class="flex items-center gap-2 text-[11px] text-slate-400 italic"><span class="w-20 shrink-0 font-mono">${horaDeMinutos_(f.desde)}–${horaDeMinutos_(f.hasta)}</span><span class="flex-1 border-t border-dashed border-hielo-200"></span><span>sin llegadas</span></div>`
        : `<div class="flex items-center gap-2 text-[11px]"><span class="w-20 shrink-0 font-mono text-slate-600">${horaDeMinutos_(f.desde)}–${horaDeMinutos_(f.hasta)}</span><div class="flex-1 h-3 rounded-full bg-hielo-100"></div><span class="w-8 text-right font-bold text-codegra-900">0</span></div>`)
      : `
        <div class="flex items-center gap-2 text-[11px]">
          <span class="w-20 shrink-0 font-mono text-slate-600">${f.etiqueta}</span>
          <div class="flex-1 h-3 rounded-full bg-hielo-100 overflow-hidden"><div class="h-full rounded-full bg-elfo-600" style="width:${(f.familias / maxF) * 100}%"></div></div>
          <span class="w-8 text-right font-bold text-codegra-900">${f.familias}</span>
        </div>`).join('')
    : '<p class="text-xs text-slate-500">Todavía no hay entradas registradas.</p>';

  const anios = (INFORME_ANIOS || []).filter(x => x.anio !== ANIO_EVENTO);
  const filasComparativa = [...anios, { ...c, anio: ANIO_EVENTO, actual: true }];
  const comparativa = INFORME_ANIOS === null
    ? '<p class="text-xs text-slate-500">Cargando años anteriores…</p>'
    : (anios.length
      ? `<div class="overflow-x-auto"><table class="w-full text-xs">
          <thead><tr class="text-left text-slate-500"><th class="py-1 pr-3">Año</th><th class="pr-3">Familias</th><th class="pr-3">Asistencia</th><th class="pr-3">Niños</th><th>Fotos</th></tr></thead>
          <tbody>${filasComparativa.map(a => `
            <tr class="border-t border-hielo-200 ${a.actual ? 'font-bold text-codegra-900' : 'text-slate-700'}">
              <td class="py-1.5 pr-3">${a.anio}${a.actual ? ' (ahora)' : ''}</td>
              <td class="pr-3">${a.familiasAsistieron ?? '–'} / ${a.familiasInscritas ?? '–'}</td>
              <td class="pr-3">${pct_(a.familiasAsistieron, a.familiasInscritas)} %</td>
              <td class="pr-3">${a.ninosAsistieron ?? '–'}</td>
              <td>${a.fotos ?? '–'}</td>
            </tr>`).join('')}</tbody></table></div>`
      : `<p class="text-xs text-slate-500">Aún no hay cifras de otros años. ${esAdmin() ? 'Guarda las de este año al terminar la fiesta y el año que viene podrás compararlas aquí.' : ''}</p>`);
  const guardadoEsteAnio = (INFORME_ANIOS || []).find(x => x.anio === ANIO_EVENTO);

  modal.innerHTML = `
    <div class="bg-hielo-50 w-full md:max-w-4xl max-h-[92dvh] rounded-t-3xl md:rounded-3xl shadow-float flex flex-col overflow-hidden" style="padding-bottom: var(--safe-bottom, 0px)">
      <div class="flex items-center justify-between gap-3 px-5 py-4 bg-white border-b border-hielo-200">
        <div class="min-w-0">
          <p class="font-festive font-bold text-lg text-codegra-900 leading-tight">Informe de la fiesta ${ANIO_EVENTO}</p>
          <p class="text-[11px] text-slate-500">Con los datos actuales de la app · se puede descargar en Excel</p>
          <label class="mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold text-codegra-800">La fiesta empezó a las
            <input type="time" value="${escapeHtml(horaInicioEvento())}" onchange="cambiarHoraInicioEvento(this.value)" class="px-1.5 py-0.5 rounded-lg border border-hielo-200 bg-hielo-50 text-[11px] font-bold" />
            <span class="font-semibold text-slate-500">· lo anterior no cuenta (pruebas)</span></label>
        </div>
        <button onclick="cerrarInforme()" title="Cerrar" class="p-2 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 cursor-pointer"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="flex-1 overflow-y-auto p-5 space-y-5">
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          ${tarjeta('Familias que vinieron', `${c.familiasAsistieron} / ${c.familiasInscritas}`, `${pct_(c.familiasAsistieron, c.familiasInscritas)} % de las inscritas`)}
          ${tarjeta('Niños que vinieron', `${c.ninosAsistieron} / ${c.ninosInscritos}`, `${pct_(c.ninosAsistieron, c.ninosInscritos)} % de los inscritos`)}
          ${tarjeta('Adultos', c.adultosAsistieron, 'colegiados y acompañantes')}
          ${tarjeta('Fotos', c.fotos, `${c.familiasConFoto} familias · ${pct_(c.familiasConFoto, c.familiasAsistieron)} % de las que vinieron`)}
          ${tarjeta('Hora punta', c.minutoHoraPunta != null ? horaDeMinutos_(c.minutoHoraPunta) : '–', c.entradasHoraPunta ? `${c.entradasHoraPunta} familias en 15 min` : '')}
          ${tarjeta('Correos', c.invitacionesEnviadas, `invitaciones · ${c.fotosEnviadas} con fotos`)}
        </div>
        ${entradasPrueba.length ? `<p class="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">🧪 ${entradasPrueba.length} entrada(s) anteriores a las ${escapeHtml(horaInicioEvento())} no se cuentan: son de pruebas (${escapeHtml(entradasPrueba.slice(0, 8).join(', '))}${entradasPrueba.length > 8 ? '…' : ''}). Si alguna es real, corrígele la hora en su ficha.</p>` : ''}
        <div class="rounded-2xl bg-white border border-hielo-200 p-4 space-y-1.5">
          <p class="text-xs font-bold text-codegra-900 mb-2">Llegadas cada 15 minutos</p>
          ${barras}
        </div>
        <div class="rounded-2xl bg-white border border-hielo-200 p-4">
          <p class="text-xs font-bold text-codegra-900 mb-2">Comparativa con otros años</p>
          ${comparativa}
          ${esAdmin() ? `<p class="text-[11px] text-slate-500 mt-2">${guardadoEsteAnio ? `Cifras de ${ANIO_EVENTO} guardadas el ${escapeHtml(guardadoEsteAnio.guardado || '')}.` : `Las cifras de ${ANIO_EVENTO} aún no están guardadas.`} Solo se guardan números, sin nombres ni datos personales.</p>` : ''}
        </div>
        <div id="informe-analisis" class="space-y-3"></div>
      </div>
      <div class="flex flex-wrap justify-end gap-2 px-5 py-4 bg-white border-t border-hielo-200">
        ${esAdmin() ? `<button onclick="guardarCifrasDelAnio()" class="px-4 py-2.5 rounded-xl bg-hielo-100 hover:bg-hielo-200 text-codegra-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"><i data-lucide="save" class="w-4 h-4"></i> Guardar cifras de ${ANIO_EVENTO}</button>` : ''}
        <button onclick="descargarInformeExcel()" class="px-4 py-2.5 rounded-xl bg-elfo-600 hover:bg-elfo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"><i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Descargar Excel</button>
      </div>
    </div>`;
  refreshIcons();
  if (typeof pintarAnalisis_ === 'function') pintarAnalisis_();
}
/* ---------- FIN BLOQUE: Ventana del informe ---------- */

/* ---------- INICIO BLOQUE: Guardar cifras del año ---------- */
async function guardarCifrasDelAnio() {
  if (!esAdmin()) return;
  const { cifras: base } = calcularInforme();
  const cifras = { ...base, ...(typeof cifrasExtraAnalisis_ === 'function' ? cifrasExtraAnalisis_() : {}) };
  const yaGuardado = (INFORME_ANIOS || []).some(x => x.anio === ANIO_EVENTO);
  if (!confirm(`${yaGuardado ? 'Ya hay cifras guardadas de ' + ANIO_EVENTO + '. Se sustituirán por las actuales.' : 'Se guardarán las cifras de ' + ANIO_EVENTO + ' para compararlas en años siguientes.'}\n\n` +
    `Familias: ${cifras.familiasAsistieron} de ${cifras.familiasInscritas}\nNiños: ${cifras.ninosAsistieron}\nFotos: ${cifras.fotos}\n\n` +
    'Solo se guardan números, sin ningún dato personal. ¿Guardar?')) return;
  try {
    await apiCall('guardarCifrasAnio', ANIO_EVENTO, cifras);
    INFORME_ANIOS = await apiCall('cifrasAnios');
    pintarInforme();
    showToast(`Cifras de ${ANIO_EVENTO} guardadas`, 'success');
  } catch (e) {
    showToast('No se pudieron guardar las cifras: ' + (e.message || 'error de conexión'), 'error');
  }
}
/* ---------- FIN BLOQUE: Guardar cifras del año ---------- */

/* ---------- INICIO BLOQUE: Descarga en Excel ---------- */
async function descargarInformeExcel() {
  if (!(esAdmin() || tienePermiso('exportar'))) return showToast('No tienes permiso para exportar', 'error');
  try {
    await cargarLibreria(LIB_XLSX, 'crearLibroXLSX');
  } catch (e) {
    return showToast('No se pudo preparar el Excel. Revisa la conexión.', 'error');
  }
  const d = calcularInforme();
  const c = d.cifras;
  const nombre = f => `${f.nombre || ''} ${f.apellidos || ''}`.trim();

  const resumen = [
    [`Informe Fiesta Infantil Navideña ${ANIO_EVENTO} · Codegra`],
    [`Generado el ${new Date().toLocaleString('es-ES')}`],
    [],
    ['Concepto', 'Cantidad', '% sobre inscritos'],
    ['Familias inscritas', c.familiasInscritas],
    ['Familias que vinieron', c.familiasAsistieron, pct_(c.familiasAsistieron, c.familiasInscritas)],
    ['Familias que no vinieron', c.familiasInscritas - c.familiasAsistieron, pct_(c.familiasInscritas - c.familiasAsistieron, c.familiasInscritas)],
    ['Niños inscritos', c.ninosInscritos],
    ['Niños que vinieron', c.ninosAsistieron, pct_(c.ninosAsistieron, c.ninosInscritos)],
    ['Adultos inscritos (colegiados + acompañantes)', c.adultosInscritos],
    ['Adultos que vinieron', c.adultosAsistieron, pct_(c.adultosAsistieron, c.adultosInscritos)],
    ['Familias con foto', c.familiasConFoto, pct_(c.familiasConFoto, c.familiasInscritas)],
    ['Fotos hechas', c.fotos],
    ['Invitaciones enviadas', c.invitacionesEnviadas, pct_(c.invitacionesEnviadas, c.familiasInscritas)],
    ['Familias con fotos enviadas', c.fotosEnviadas, pct_(c.fotosEnviadas, c.familiasInscritas)],
    ['Primera entrada', horaDeMinutos_(c.minutoPrimeraEntrada)],
    ['Última entrada', horaDeMinutos_(c.minutoUltimaEntrada)],
    ['Inicio de la fiesta (lo anterior se considera prueba)', horaInicioEvento()],
    ['Entradas de prueba no contadas', d.entradasPrueba.length],
    ['Hora punta (15 min)', c.minutoHoraPunta != null ? `${horaDeMinutos_(c.minutoHoraPunta)} (${c.entradasHoraPunta} familias)` : '']
  ];

  const llegadas = [['Franja', 'Familias', 'Niños', 'Familias acumuladas', '% de las que vinieron']];
  d.franjas.forEach(f => llegadas.push([f.etiqueta, f.familias, f.ninos, f.acumulado, pct_(f.acumulado, c.familiasAsistieron)]));

  // Datos mínimos por familia (sin correos, móviles ni nombres de los menores)
  const asistencia = [['ID', 'Nº colegiado', 'Colegiado/a', 'Niños', 'Adultos', 'Vino', 'Hora de entrada', 'Fotos', 'Invitación enviada', 'Fotos enviadas']];
  d.fams.forEach(f => asistencia.push([
    f.id, f.num || '', nombre(f), d.ninos(f), d.adultos(f),
    d.entradas[f.id] ? 'Sí' : 'No', d.entradas[f.id] || '',
    Number(d.nfotos[f.id] || 0), d.sent[f.id] ? 'Sí' : 'No', d.sentFotos[f.id] ? 'Sí' : 'No'
  ]));

  const noVinieron = [['ID', 'Nº colegiado', 'Colegiado/a', 'Niños inscritos']];
  d.fams.filter(f => !d.entradas[f.id]).forEach(f => noVinieron.push([f.id, f.num || '', nombre(f), d.ninos(f)]));

  const comp = [['Año', 'Familias inscritas', 'Familias que vinieron', '% asistencia', 'Niños inscritos', 'Niños que vinieron', 'Fotos', 'Familias con foto', 'Hora punta',
    'Personas que vinieron', 'Extras en puerta (adultos)', 'Extras en puerta (niños)', 'Rebotes', 'Confirmados', 'Respuestas encuesta', 'Media fotos/familia', 'Mitad llegada a las', 'Espera a la foto (min)']];
  const extraHoy = typeof cifrasExtraAnalisis_ === 'function' ? cifrasExtraAnalisis_() : {};
  const anios = [...(INFORME_ANIOS || []).filter(x => x.anio !== ANIO_EVENTO), { ...c, ...extraHoy, anio: ANIO_EVENTO }];
  anios.forEach(a => comp.push([
    a.anio, a.familiasInscritas ?? '', a.familiasAsistieron ?? '', pct_(a.familiasAsistieron, a.familiasInscritas),
    a.ninosInscritos ?? '', a.ninosAsistieron ?? '', a.fotos ?? '', a.familiasConFoto ?? '',
    a.minutoHoraPunta != null ? horaDeMinutos_(a.minutoHoraPunta) : '',
    a.personasAsistieron ?? '', a.extrasAdultos ?? '', a.extrasNinos ?? '', a.rebotes ?? '', a.confirmados ?? '', a.respuestasEncuesta ?? '',
    a.mediaFotosX10 != null ? a.mediaFotosX10 / 10 : '', a.minutoMitadLlegadas != null ? horaDeMinutos_(a.minutoMitadLlegadas) : '', a.esperaFotoMin ?? ''
  ]));

  const blob = window.crearLibroXLSX([
    { nombre: 'Resumen', filas: resumen, negrita: [0, 3], anchos: [44, 12, 18] },
    { nombre: 'Llegadas por franja', filas: llegadas, negrita: [0], anchos: [16, 10, 10, 20, 22] },
    { nombre: 'Asistencia', filas: asistencia, negrita: [0], anchos: [10, 13, 34, 8, 9, 7, 15, 8, 18, 15] },
    { nombre: 'No vinieron', filas: noVinieron, negrita: [0], anchos: [10, 13, 34, 15] },
    { nombre: 'Comparativa años', filas: comp, negrita: [0], anchos: [8, 17, 20, 13, 15, 17, 8, 17, 11] },
    ...(typeof hojasAnalisisExcel_ === 'function' ? hojasAnalisisExcel_() : [])
  ]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `informe_fiesta_navidad_${ANIO_EVENTO}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  showToast('Informe descargado en Excel', 'success');
}
/* ---------- FIN BLOQUE: Descarga en Excel ---------- */

/* =====================================================================
 * FIN ARCHIVO: js/informe.js
 * ===================================================================== */
