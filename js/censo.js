/* =====================================================================
 * CENSO DE COLEGIADOS, PERFIL, GALERÍA DE FOTOS Y ZOOM
 * ===================================================================== */
function limpiarFiltrosCenso() {
  const s = document.getElementById('search-familias');
  const e = document.getElementById('filtro-censo-entrada');
  const f = document.getElementById('filtro-censo-fotos');
  const o = document.getElementById('filtro-censo-obs');
  const ord = document.getElementById('orden-censo');
  if (ord) ord.value = 'codigo';
  if (s) s.value = '';
  if (e) e.value = 'todos';
  if (f) f.value = 'todos';
  if (o) o.value = 'todos';
  renderTablaFamilias();
}

/* Hora real de la última foto de cada familia, sacada del registro de actividad
   (filas «foto»). Se pide solo al ordenar por fotos y se guarda 1 minuto. */
const HORAS_FOTOS = { mapa: {}, ts: 0, cargando: false, avisado: false };
function fechaRegistro_(v) {
  if (!v) return 0;
  const m = String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)).getTime();
  const t = Date.parse(v);
  return isNaN(t) ? 0 : t;
}
function horaCortaFoto_(t) {
  const d = new Date(t), hoy = new Date();
  const hh = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === hoy.toDateString() ? hh : `${d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' })} ${hh}`;
}
async function cargarHorasFotos_() {
  if (HORAS_FOTOS.cargando || Date.now() - HORAS_FOTOS.ts < 60000) return;
  HORAS_FOTOS.cargando = true;
  try {
    const data = await apiCall('verLog', 1000);
    const mapa = {};
    (data.filas || []).forEach(r => {
      if (String(r[2]) !== 'foto' || !r[3]) return;
      const t = fechaRegistro_(r[0]);
      if (t > (mapa[r[3]] || 0)) mapa[r[3]] = t;
    });
    HORAS_FOTOS.mapa = mapa;
    HORAS_FOTOS.ts = Date.now();
    renderTablaFamilias();
  } catch (e) {
    HORAS_FOTOS.ts = Date.now();
    if (!HORAS_FOTOS.avisado) { HORAS_FOTOS.avisado = true; showToast('No se pudo leer la hora de las fotos (hace falta permiso de «Actividad»)', 'warning'); }
  } finally {
    HORAS_FOTOS.cargando = false;
  }
}

function renderTablaFamilias() {
  const q = (document.getElementById('search-familias')?.value || '').trim();
  const fEntrada = document.getElementById('filtro-censo-entrada')?.value || 'todos';
  const fFotos = document.getElementById('filtro-censo-fotos')?.value || 'todos';
  const fObs = document.getElementById('filtro-censo-obs')?.value || 'todos';
  const canEdit = puedeEditarFichas();

  const hayFiltro = Boolean(q || fEntrada !== 'todos' || fFotos !== 'todos' || fObs !== 'todos' || (document.getElementById('orden-censo')?.value || 'codigo') !== 'codigo');
  document.getElementById('btn-limpiar-filtros-censo')?.classList.toggle('hidden', !hayFiltro);

  const lista = APP.familias.filter(f => {
    const entro = Boolean(APP.estado.entradas[f.id]);
    const nf = Number(APP.estado.nfotos[f.id] || 0);
    const tieneObs = Boolean(String(f.obs || '').trim());

    if (fEntrada === 'si' && !entro) return false;
    if (fEntrada === 'no' && entro) return false;

    if (fFotos === 'si' && nf === 0) return false;
    if (fFotos === 'no' && nf > 0) return false;

    if (fObs === 'si' && !tieneObs) return false;
    if (fObs === 'no' && tieneObs) return false;

    if (!q) return true;
    return familiaCoincide(f, q, [f.email, f.movil, f.obs]);
  });

  // Orden: por código (el de siempre), por la hora REAL de la última foto
  // (sale del registro de actividad) o por la hora de entrada.
  const orden = document.getElementById('orden-censo')?.value || 'codigo';
  const porFotos = orden.startsWith('fotos');
  if (porFotos) cargarHorasFotos_();
  if (orden !== 'codigo') {
    const recientes = orden.endsWith('recientes');
    const clave = f => {
      if (porFotos) return Number(APP.estado.nfotos?.[f.id] || 0) ? (HORAS_FOTOS.mapa[f.id] || 0) : 0;
      const h = String(APP.estado.entradas?.[f.id] || '');
      return h ? h : 0;
    };
    lista.sort((a, b) => {
      const ka = clave(a), kb = clave(b);
      if (!ka || !kb) return ka ? -1 : kb ? 1 : 0;        // los que no tienen hora, al final
      if (ka === kb) return 0;
      return recientes ? (ka < kb ? 1 : -1) : (ka < kb ? -1 : 1);
    });
  }
  const etqHora = id => {
    if (!porFotos || !Number(APP.estado.nfotos?.[id] || 0)) return '';
    const t = HORAS_FOTOS.mapa[id];
    return t ? ` · ${escapeHtml(horaCortaFoto_(t))}` : '';
  };

  APP.listaCensoIds = lista.map(f => f.id);
  const badgeCount = document.getElementById('censo-count-badge');
  if (badgeCount) badgeCount.textContent = `Mostrando ${lista.length} de ${APP.familias.length}`;

  const tbody = document.getElementById('familias-table-body');
  const mobCards = document.getElementById('familias-cards-mobile');
  if (!tbody || !mobCards) return;

  tbody.innerHTML = lista.map(f => {
    const entro = APP.estado.entradas[f.id];
    const nf = APP.estado.nfotos[f.id] || 0;
    const kids = f.kids || [];
    const extA = Number(f.extraAdultos || 0);
    const extN = Number(f.extraNinos || 0);
    return `
      <tr onclick="abrirPerfilFamilia('${f.id}')" class="hover:bg-hielo-100/70 transition-colors cursor-pointer">
        <td class="py-3.5 px-4">
          <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
          <div class="text-xs text-slate-600 font-bold mt-0.5">${f.num ? 'Col. ' + escapeHtml(f.num) : '—'}</div>
        </td>
        <td class="py-3.5 px-4">
          <p class="font-bold text-codegra-900 hover:text-navidad-600 transition-colors">${escapeHtml(nombreCompletoFam(f))}</p>
          ${extA > 0 ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-codegra-50 text-codegra-800 text-[10px] font-bold">+${extA} adultos extra</span>` : ''}
          ${f.obs ? `<p class="text-[11px] text-estrella-600 font-semibold mt-0.5">📝 ${escapeHtml(f.obs)}</p>` : ''}
        </td>
        <td class="py-3.5 px-4">
          <div class="flex items-center gap-1.5 mb-0.5">
            <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-[10px] font-extrabold">Total niños: ${kids.length + extN}</span>
            ${extN > 0 ? `<span class="text-[10px] font-bold text-navidad-600">(+${extN} extra)</span>` : ''}
          </div>
          <span class="text-xs font-semibold text-slate-700">${kids.length ? escapeHtml(kids.join(', ')) : '—'}</span>
        </td>
        <td class="py-3.5 px-4 text-xs text-slate-600">
          ${f.movil ? `<div class="font-semibold text-codegra-800">📱 ${escapeHtml(f.movil)}</div>` : ''}
          ${f.email ? `<div class="truncate max-w-[200px]">${escapeHtml(f.email)}</div>` : (!f.movil ? '<span class="text-slate-300">Oculto</span>' : '')}
        </td>
        <td class="py-3.5 px-4 whitespace-nowrap">
          <div class="flex flex-col gap-1 items-start">
            ${entro
              ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full bg-elfo-100 text-elfo-700 text-[11px] leading-none font-bold whitespace-nowrap">Entró ${escapeHtml(entro)}</span>`
              : `<span class="inline-flex items-center px-2.5 py-1 rounded-full bg-hielo-100 text-slate-500 text-[11px] leading-none font-semibold whitespace-nowrap">Pendiente</span>`}
            <span class="inline-flex items-center gap-1 px-2.5 py-1 leading-none whitespace-nowrap rounded-full ${nf > 0 ? 'bg-navidad-100 text-navidad-700 font-bold' : 'bg-slate-100 text-slate-400'} text-[11px]">
              📸 ${nf} ${nf === 1 ? 'foto' : 'fotos'}${etqHora(f.id)}
            </span>
          </div>
        </td>
        <td class="py-3.5 px-4 text-right space-x-1" onclick="event.stopPropagation()">
          <button onclick="abrirPerfilFamilia('${f.id}')" class="p-2 rounded-xl bg-navidad-50 hover:bg-navidad-100 text-navidad-600 cursor-pointer" title="Ver Perfil y Fotos">
            <i data-lucide="images" class="w-4 h-4"></i>
          </button>
          <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver Tarjeta QR">
            <i data-lucide="qr-code" class="w-4 h-4"></i>
          </button>
          ${canEdit ? `
            <button onclick="abrirModalFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-estrella-100 text-codegra-800 cursor-pointer" title="Editar">
              <i data-lucide="pencil" class="w-4 h-4"></i>
            </button>
            <button onclick="eliminarFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer" title="Borrar">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>` : ''}
        </td>
      </tr>`;
  }).join('');

  mobCards.innerHTML = lista.map(f => {
    const entro = APP.estado.entradas[f.id];
    const nf = APP.estado.nfotos[f.id] || 0;
    const kids = f.kids || [];
    const extA = Number(f.extraAdultos || 0);
    const extN = Number(f.extraNinos || 0);
    return `
      <div onclick="abrirPerfilFamilia('${f.id}')" class="p-4 rounded-2xl border border-hielo-200 bg-white space-y-2.5 cursor-pointer active:scale-[0.99] transition-all">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-xs font-bold">${escapeHtml(f.id)}</span>
              ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 text-[10px] font-extrabold">${kids.length + extN} ${kids.length + extN === 1 ? 'niño' : 'niños'}</span>
              ${extA > 0 ? `<span class="px-2 py-0.5 rounded-full bg-codegra-100 text-codegra-800 text-[10px] font-extrabold">+${extA} ad.</span>` : ''}
              ${entro ? `<span class="px-2 py-0.5 rounded-full bg-elfo-100 text-elfo-700 text-[11px] font-bold">✓ ${escapeHtml(entro)}</span>` : ''}
              <span class="inline-flex items-center gap-1 px-2.5 py-1 leading-none whitespace-nowrap rounded-full ${nf > 0 ? 'bg-navidad-100 text-navidad-700 font-bold' : 'bg-slate-100 text-slate-400'} text-[11px]">📸 ${nf}${etqHora(f.id)}</span>
            </div>
            <p class="font-bold text-codegra-900 mt-1">${escapeHtml(nombreCompletoFam(f))}</p>
            ${f.obs ? `<p class="text-[11px] text-estrella-600 font-semibold mt-0.5">📝 ${escapeHtml(f.obs)}</p>` : ''}
          </div>
          <div class="flex gap-1" onclick="event.stopPropagation()">
            <button onclick="abrirPerfilFamilia('${f.id}')" class="p-2 rounded-xl bg-navidad-50 text-navidad-600"><i data-lucide="images" class="w-4 h-4"></i></button>
            <button onclick="verTarjetaQR('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="qr-code" class="w-4 h-4"></i></button>
            ${canEdit ? `<button onclick="abrirModalFamilia('${f.id}')" class="p-2 rounded-xl bg-hielo-100 text-codegra-800"><i data-lucide="pencil" class="w-4 h-4"></i></button>` : ''}
          </div>
        </div>
        <p class="text-xs text-slate-600">${kids.length ? `🎄 ${escapeHtml(kids.join(', '))}` : 'Sin menores registrados'}</p>
      </div>`;
  }).join('');

  refreshIcons();
}

/* Flechas «anterior / siguiente» de la ficha: siguen el orden y los filtros
   de la lista desde la que se abrió (Censo o Tarjetas QR). */
function listaNavPerfil_() {
  const l = APP.tabActual === 'correos' ? APP.listaCorreosIds : APP.listaCensoIds;
  return Array.isArray(l) && l.length ? l : APP.familias.map(f => f.id);
}
function pintarNavPerfil_(id) {
  const l = listaNavPerfil_();
  const i = l.indexOf(id);
  const ant = document.getElementById('pf-anterior');
  const sig = document.getElementById('pf-siguiente');
  const pos = document.getElementById('pf-posicion');
  if (ant) ant.disabled = i <= 0;
  if (sig) sig.disabled = i < 0 || i >= l.length - 1;
  if (pos) pos.textContent = i >= 0 ? `${i + 1} de ${l.length}` : '';
}
function navegarPerfil(paso) {
  const l = listaNavPerfil_();
  const i = l.indexOf(APP.perfilFamiliaId);
  const j = i + paso;
  if (i < 0 || j < 0 || j >= l.length) return;
  abrirPerfilFamilia(l[j]);
  const cuerpo = document.querySelector('#modal-perfil-familia .overflow-y-auto');
  if (cuerpo) cuerpo.scrollTop = 0;
}
document.addEventListener('keydown', e => {
  const m = document.getElementById('modal-perfil-familia');
  if (!m || m.classList.contains('hidden')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
  if (document.querySelector('#modal-foto-zoom:not(.hidden)')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); navegarPerfil(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); navegarPerfil(-1); }
});

async function abrirPerfilFamilia(id) {
  const f = APP.familias.find(x => x.id === id);
  if (!f) return;
  APP.perfilFamiliaId = id;
  pintarNavPerfil_(id);
  const kids = f.kids || [];

  const pfId = document.getElementById('pf-id');
  const pfNom = document.getElementById('pf-nombre');
  const pfSub = document.getElementById('pf-sub');
  const pfKids = document.getElementById('pf-kids');
  if (pfId) pfId.textContent = f.id;
  if (pfNom) pfNom.textContent = nombreCompletoFam(f);
  if (pfSub) pfSub.textContent = `${f.num ? 'Colegiado/a Nº ' + f.num : 'Sin nº colegiado'} · Total niños: ${kids.length + Number(f.extraNinos || 0)}`;
  if (pfKids) pfKids.textContent = kids.length ? `${kids.join(', ')} (${kids.length})` : 'Sin menores inscritos';

  const horaEnt = APP.estado.entradas[f.id];
  const entEl = document.getElementById('pf-entrada');
  if (entEl) {
    if (horaEnt) {
      entEl.textContent = `✓ Dentro desde las ${horaEnt}`;
      entEl.className = 'text-xs font-bold text-elfo-700 mt-1';
    } else {
      entEl.textContent = 'Aún no ha entrado';
      entEl.className = 'text-xs font-semibold text-slate-400 mt-1';
    }
  }

  const pfContacto = document.getElementById('pf-contacto');
  if (pfContacto) pfContacto.textContent = [f.movil, f.email].filter(Boolean).join(' · ') || 'No visible';

  pintarDatosPerfil_(f);

  const btnFoto = document.getElementById('pf-btn-ir-fotomaton');
  if (btnFoto) {
    if (tienePermiso('foto') && horaEnt) btnFoto.classList.remove('hidden');
    else btnFoto.classList.add('hidden');
  }

  const grid = document.getElementById('pf-galeria-grid');
  const countEl = document.getElementById('pf-fotos-count');
  if (countEl) countEl.textContent = APP.estado.nfotos[f.id] || 0;

  if (grid) {
    grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
      <i data-lucide="loader-2" class="w-5 h-5 animate-spin text-codegra-700"></i>
      <span>Cargando galería del colegiado desde Drive...</span>
    </div>`;
  }

  document.getElementById('modal-perfil-familia')?.classList.remove('hidden');
  refreshIcons();

  // Si ya habíamos visto esta galería, la mostramos al instante y la refrescamos detrás.
  const vista = APP.galeriasVistas[id];
  if (vista) renderGaleriaPerfil(vista);

  try {
    let fotos = await apiCall('fotosFamilia', id);
    if ((!fotos || fotos.length === 0) && APP.fotosPorFamiliaCache[id]) {
      fotos = APP.fotosPorFamiliaCache[id];
    }
    fotos = fotos || [];
    // Conservamos las fotos grandes que ya se habían descargado.
    (vista || []).forEach(v => {
      const n = fotos.find(x => x.id && x.id === v.id);
      if (n && v.full) n.full = v.full;
    });
    APP.galeriasVistas[id] = fotos;
    if (APP.perfilFamiliaId === id) renderGaleriaPerfil(fotos);
  } catch (e) {
    if (APP.perfilFamiliaId === id && !vista) renderGaleriaPerfil(APP.fotosPorFamiliaCache[id] || [], e.message);
    else if (vista) showToast('No se pudo actualizar la galería: ' + e.message, 'warning');
  }
}

/** Ficha con todos los datos del inscrito (se abre desde Censo y desde Tarjetas QR). */
function pintarDatosPerfil_(f) {
  const dl = document.getElementById('pf-datos');
  if (!dl) return;
  const kids = f.kids || [];
  const en = Number(f.extraNinos || 0), ea = Number(f.extraAdultos || 0);
  const cfg = APP.correoCfg || {};
  const sent = APP.estado.sent?.[f.id], sentF = APP.estado.sentFotos?.[f.id];
  const conf = cfg.confirmados?.[f.id], reb = cfg.rebotes?.[f.id];
  const nada = '<span class="text-slate-400">—</span>';
  const esc = v => (v === undefined || v === null || String(v).trim() === '') ? nada : escapeHtml(String(v));
  const enlace = (v, tipo) => v ? `<a href="${tipo}:${escapeHtml(String(v).replace(/\s+/g, ''))}" onclick="event.stopPropagation()" class="text-codegra-700 underline decoration-codegra-200 underline-offset-2 break-all">${escapeHtml(v)}</a>` : nada;
  const correo = [
    sent ? `<span class="text-elfo-700 font-bold">✓ Invitación enviada: ${escapeHtml(sent)}</span>` : '<span class="text-slate-500">Invitación sin enviar</span>',
    conf ? `<span class="text-elfo-700 font-extrabold">✔ Recepción confirmada: ${escapeHtml(conf)}</span>` : '',
    reb ? `<span class="text-navidad-700 font-extrabold">❌ No le ha llegado: ${escapeHtml(reb.motivo || '')}</span>` : '',
    sentF ? `<span class="text-codegra-700 font-bold">✓ Fotos enviadas: ${escapeHtml(sentF)}</span>` : ''
  ].filter(Boolean).join('<br>');
  const filas = [
    ['Código', `<span class="font-mono font-bold">${escapeHtml(f.id)}</span>`],
    ['Nº colegiado/a', esc(f.num)],
    ['Nombre', esc(f.nombre)],
    ['Apellidos', esc(f.apellidos)],
    ['Email', enlace(f.email, 'mailto')],
    ['Móvil', enlace(f.movil, 'tel')],
    ['Menores', kids.length ? kids.map((k, i) => `${i + 1}. ${escapeHtml(k)}`).join('<br>') : nada],
    ['Extras', (en || ea) ? `${en ? `${en} niño/a${en > 1 ? 's' : ''} extra` : ''}${en && ea ? ' · ' : ''}${ea ? `${ea} adulto${ea > 1 ? 's' : ''} extra` : ''}` : nada],
    ['Total niños/as', String(kids.length + en)],
    ['Entrada', APP.estado.entradas[f.id] ? `<span class="text-elfo-700 font-bold">✓ Dentro desde las ${escapeHtml(APP.estado.entradas[f.id])}</span>` : '<span class="text-slate-500">Aún no ha entrado</span>'],
    ['Observaciones', f.obs ? `<span class="whitespace-pre-line">${escapeHtml(f.obs)}</span>` : nada],
    ['Correo', correo]
  ];
  dl.innerHTML = filas.map(([k, v]) => `<div class="px-4 py-2 grid grid-cols-[7.5rem_1fr] gap-3 items-start">
      <dt class="text-[11px] font-bold text-slate-500 uppercase pt-0.5">${k}</dt>
      <dd class="text-codegra-900 font-semibold min-w-0 break-words">${v}</dd>
    </div>`).join('');
  document.getElementById('pf-btn-editar')?.classList.toggle('hidden', !puedeEditarFichas());
}

function editarDesdePerfil() {
  const id = APP.perfilFamiliaId;
  if (!id) return;
  cerrarModal('modal-perfil-familia');
  abrirModalFamilia(id);
}

/** Devuelve la foto a tamaño completo. El servidor nuevo manda miniaturas en la galería
 *  (completa === false) y la grande se pide solo al ampliar o descargar.
 *  Con el servidor antiguo la galería ya trae la foto grande y no se pide nada. */
async function fotoGrande(ft, famId = APP.perfilFamiliaId) {
  if (!ft) return '';
  if (ft.completa !== false) return ft.dataUrl;
  if (ft.full) return ft.full;
  try {
    const r = await apiCall('fotoCompleta', famId, ft.id);
    ft.full = r && r.dataUrl ? r.dataUrl : ft.dataUrl;
  } catch (e) {
    showToast('No se pudo cargar la foto grande: ' + e.message, 'warning');
    return ft.dataUrl;
  }
  return ft.full;
}

async function descargarFotoGaleria(idx) {
  const ft = GALERIA_ACTUAL[idx];
  if (!ft) return;
  showToast('Preparando descarga...', 'info');
  const src = await fotoGrande(ft);
  const a = document.createElement('a');
  a.href = src;
  a.download = ft.nombre || 'foto_navidad.jpg';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function renderGaleriaPerfil(fotos, errorMsg = '') {
  GALERIA_ACTUAL = fotos || [];
  const grid = document.getElementById('pf-galeria-grid');
  const btnTodas = document.getElementById('pf-btn-borrar-todas');
  const countEl = document.getElementById('pf-fotos-count');
  if (countEl) countEl.textContent = GALERIA_ACTUAL.length;

  if (btnTodas) {
    if (GALERIA_ACTUAL.length > 0 && tienePermiso(['foto', 'familias_editar'])) btnTodas.classList.remove('hidden');
    else btnTodas.classList.add('hidden');
  }

  if (!grid) return;
  if (GALERIA_ACTUAL.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full py-8 px-4 text-center rounded-2xl border-2 border-dashed border-hielo-200 bg-hielo-50/70">
        <p class="text-xs font-bold text-codegra-800">Este colegiado aún no tiene retratos en su carpeta</p>
        <p class="text-[11px] text-slate-500 mt-1">${errorMsg ? escapeHtml(errorMsg) : 'Cuando se hagan la foto aparecerán aquí automáticamente.'}</p>
      </div>`;
    return;
  }

  grid.innerHTML = GALERIA_ACTUAL.map((ft, idx) => `
    <div class="group relative rounded-2xl overflow-hidden border-2 border-hielo-200 bg-hielo-50 aspect-[3/4] shadow-xs">
      <img src="${ft.dataUrl}" alt="Retrato ${idx + 1}" loading="lazy" decoding="async" onclick="abrirZoomIndex(${idx})"
        class="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300" />
      <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-2 flex items-center justify-between text-white">
        <span class="text-[11px] font-bold">#${idx + 1} · ${escapeHtml(ft.fecha || '')}</span>
        <div class="flex items-center gap-1">
          <a href="#" onclick="event.preventDefault(); event.stopPropagation(); descargarFotoGaleria(${idx})"
            class="p-1.5 rounded-lg bg-white/20 hover:bg-white/40 text-white" title="Descargar">
            <i data-lucide="download" class="w-3.5 h-3.5"></i>
          </a>
          <button onclick="event.stopPropagation(); confirmarBorrarFoto('${APP.perfilFamiliaId}', '${escapeHtml(ft.id || '')}')"
            class="p-1.5 rounded-lg bg-navidad-600/85 hover:bg-navidad-600 text-white cursor-pointer" title="Borrar foto">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </div>`).join('');
  refreshIcons();
}

function abrirZoomIndex(idx) {
  if (!GALERIA_ACTUAL.length) return;
  ZOOM_IDX = Math.max(0, Math.min(idx, GALERIA_ACTUAL.length - 1));
  const ft = GALERIA_ACTUAL[ZOOM_IDX];
  const img = document.getElementById('zoom-img-src');
  const dl = document.getElementById('zoom-img-dl');
  const cnt = document.getElementById('zoom-counter');
  // Primero la miniatura (al instante) y después la foto grande cuando llegue.
  if (img) img.src = ft.full || ft.dataUrl;
  const listo = ft.completa !== false || !!ft.full;
  if (dl) {
    dl.href = ft.full || ft.dataUrl;
    dl.download = ft.nombre || 'foto_navidad.jpg';
    dl.classList.toggle('pointer-events-none', !listo);
    dl.classList.toggle('opacity-50', !listo);
  }
  if (!listo) {
    const pedida = ZOOM_IDX;
    fotoGrande(ft).then(src => {
      if (ZOOM_IDX !== pedida || GALERIA_ACTUAL[pedida] !== ft) return;
      if (img) img.src = src;
      if (dl) { dl.href = src; dl.classList.remove('pointer-events-none', 'opacity-50'); }
    });
  }
  if (cnt) cnt.textContent = `${ZOOM_IDX + 1} / ${GALERIA_ACTUAL.length}`;
  document.getElementById('zoom-prev')?.classList.toggle('hidden', GALERIA_ACTUAL.length <= 1);
  document.getElementById('zoom-next')?.classList.toggle('hidden', GALERIA_ACTUAL.length <= 1);
  document.getElementById('modal-foto-zoom')?.classList.remove('hidden');
  refreshIcons();
}

function navegarFotoZoom(dir) {
  if (GALERIA_ACTUAL.length <= 1) return;
  ZOOM_IDX = (ZOOM_IDX + dir + GALERIA_ACTUAL.length) % GALERIA_ACTUAL.length;
  abrirZoomIndex(ZOOM_IDX);
}

function ampliarImagenModal(src) {
  if (!src) return;
  GALERIA_ACTUAL = [{ id: '', dataUrl: src, nombre: 'foto_navidad.jpg' }];
  abrirZoomIndex(0);
}

async function confirmarBorrarFoto(famId, fileId) {
  if (!confirm('¿Seguro que quieres borrar esta foto?')) return;
  try {
    const r = await apiCall('borrarFoto', famId, fileId);
    APP.estado.nfotos[famId] = r.n;
    if (APP.fotosPorFamiliaCache[famId]) {
      APP.fotosPorFamiliaCache[famId] = APP.fotosPorFamiliaCache[famId].filter(ft => ft.id !== fileId);
    }
    const nuevas = GALERIA_ACTUAL.filter(ft => ft.id !== fileId);
    APP.galeriasVistas[famId] = nuevas;
    cerrarModal('modal-foto-zoom');
    renderGaleriaPerfil(nuevas);
    actualizarKPIs();
    renderTablaFamilias();
    showToast('Foto eliminada correctamente', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function confirmarBorrarFotoActualZoom() {
  const ft = GALERIA_ACTUAL[ZOOM_IDX];
  if (!ft || !APP.perfilFamiliaId) return;
  await confirmarBorrarFoto(APP.perfilFamiliaId, ft.id);
}

async function confirmarBorrarTodasFotos() {
  const famId = APP.perfilFamiliaId;
  if (!famId) return;
  if (!confirm(`¿Seguro que quieres borrar TODAS las fotos (${GALERIA_ACTUAL.length}) de este colegiado?`)) return;
  try {
    await apiCall('borrarTodasFotos', famId);
    APP.estado.nfotos[famId] = 0;
    APP.fotosPorFamiliaCache[famId] = [];
    APP.galeriasVistas[famId] = [];
    renderGaleriaPerfil([]);
    actualizarKPIs();
    renderTablaFamilias();
    showToast('Todas las fotos han sido eliminadas', 'info');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function irAFotomatonDesdePerfil() {
  const id = APP.perfilFamiliaId;
  cerrarModal('modal-perfil-familia');
  cambiarTab('fotos');
  if (id && typeof procesarLecturaFoto === 'function') await procesarLecturaFoto(id);
}

/** Añade un campo más de menor en la ficha (para familias con más de 4). */
function anadirCampoMenor_(valor) {
  const cont = document.getElementById('fam-menores');
  if (!cont) return null;
  const n = cont.querySelectorAll('input').length + 1;
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.id = 'fam-menor' + n;
  inp.dataset.extra = '1';
  inp.placeholder = 'Nombre menor ' + n;
  inp.className = 'w-full px-3 py-2 rounded-xl bg-hielo-50 border-2 border-hielo-200 text-xs';
  inp.value = valor || '';
  cont.appendChild(inp);
  if (!valor) inp.focus();
  return inp;
}
function camposMenores_() {
  return [...document.querySelectorAll('#fam-menores input')];
}

function abrirModalFamilia(id) {
  const isNew = !id;
  if (!isNew && !puedeEditarFichas()) return showToast('Solo el administrador puede editar las fichas', 'error');
  document.querySelectorAll('#fam-menores input[data-extra]').forEach(el => el.remove());
  document.getElementById('fam-id-nota')?.classList.toggle('hidden', isNew);
  const bloqueEnt = document.getElementById('fam-bloque-entrada');
  if (bloqueEnt) bloqueEnt.classList.toggle('hidden', isNew || !puedeEditarFichas());
  const elNew = document.getElementById('fam-is-new');
  const elTitle = document.getElementById('modal-fam-title');
  if (elNew) elNew.value = isNew ? '1' : '0';
  if (elTitle) elTitle.textContent = isNew ? 'Alta Manual de Colegiado/a' : `Editar Colegiado/a ${id}`;

  if (isNew) {
    const maxM = maxCodigoUsado('M');   // nunca un código que ya tuvo otra persona
    const elId = document.getElementById('fam-id');
    if (elId) { elId.value = 'M' + String(maxM + 1).padStart(3, '0'); elId.readOnly = false; }
    ['fam-num', 'fam-nombre', 'fam-apellidos', 'fam-email', 'fam-movil', 'fam-menor1', 'fam-menor2', 'fam-menor3', 'fam-menor4', 'fam-obs']
      .forEach(elId2 => { const el = document.getElementById(elId2); if (el) el.value = ''; });
    const ea = document.getElementById('fam-extra-adultos');
    const en = document.getElementById('fam-extra-ninos');
    if (ea) ea.value = '0';
    if (en) en.value = '0';
  } else {
    const f = APP.familias.find(x => x.id === id);
    if (!f) return;
    const setVal = (elId2, v) => { const el = document.getElementById(elId2); if (el) el.value = v; };
    const elId = document.getElementById('fam-id');
    if (elId) { elId.value = f.id; elId.readOnly = true; }
    setVal('fam-num', f.num || '');
    setVal('fam-nombre', f.nombre || '');
    setVal('fam-apellidos', f.apellidos || '');
    setVal('fam-email', f.email || '');
    setVal('fam-movil', f.movil || '');
    const k = f.kids || [];
    setVal('fam-menor1', k[0] || '');
    setVal('fam-menor2', k[1] || '');
    setVal('fam-menor3', k[2] || '');
    setVal('fam-menor4', k[3] || '');
    k.slice(4).forEach(n => anadirCampoMenor_(n));
    const horaEnt = APP.estado.entradas?.[f.id] || '';
    const chk = document.getElementById('fam-ha-entrado');
    const hora = document.getElementById('fam-hora-entrada');
    if (chk) chk.checked = !!horaEnt;
    if (hora) { hora.value = (String(horaEnt).match(/\d{1,2}:\d{2}/) || [''])[0].padStart(5, '0'); hora.disabled = !horaEnt; }
    setVal('fam-extra-adultos', Number(f.extraAdultos || 0));
    setVal('fam-extra-ninos', Number(f.extraNinos || 0));
    setVal('fam-obs', f.obs || '');
  }

  document.getElementById('modal-familia')?.classList.remove('hidden');
  refreshIcons();
}

async function guardarFamiliaForm(e) {
  e.preventDefault();
  const nueva = document.getElementById('fam-is-new')?.value === '1';
  const getVal = elId => (document.getElementById(elId)?.value || '').trim();
  const kids = camposMenores_().map(el => el.value.trim()).filter(Boolean);
  if (!nueva && !puedeEditarFichas()) return showToast('Solo el administrador puede editar las fichas', 'error');

  const payload = {
    id: getVal('fam-id').toUpperCase(),
    num: getVal('fam-num').toUpperCase(),
    nombre: getVal('fam-nombre'),
    apellidos: getVal('fam-apellidos'),
    email: getVal('fam-email'),
    movil: getVal('fam-movil'),
    kids,
    extraAdultos: Math.max(0, Number(getVal('fam-extra-adultos') || 0)),
    extraNinos: Math.max(0, Number(getVal('fam-extra-ninos') || 0)),
    obs: getVal('fam-obs')
  };

  const pe = problemaEmail(payload.email);
  if (pe) {
    if (pe.sugerencia && confirm(`⚠️ El email ${textoProblemaEmail(payload.email, pe)}\n\nAsí no le llegaría ningún correo.\n\nAceptar = guardarlo como «${pe.sugerencia}»\nCancelar = volver para corregirlo a mano`)) {
      payload.email = pe.sugerencia;
      const campo = document.getElementById('fam-email');
      if (campo) campo.value = pe.sugerencia;
    } else {
      if (!pe.sugerencia) alert(`⚠️ El email ${textoProblemaEmail(payload.email, pe)}\n\nCorrígelo antes de guardar.`);
      document.getElementById('fam-email')?.focus();
      return;
    }
  }

  try {
    const res = await apiCall('familiaGuardar', payload, nueva);
    // Hora de entrada (solo al editar): marcar, cambiar o anular
    if (!nueva && !document.getElementById('fam-bloque-entrada')?.classList.contains('hidden')) {
      const antes = APP.estado.entradas?.[payload.id] || '';
      const marcar = !!document.getElementById('fam-ha-entrado')?.checked;
      const hora = document.getElementById('fam-hora-entrada')?.value || horaActual();
      if (marcar && hora !== antes) await apiCall('entrada', payload.id, true, hora);
      else if (!marcar && antes) await apiCall('entrada', payload.id, false, '');
    }
    cerrarModal('modal-familia');
    await sincronizarTodo(false);
    showToast(`Colegiado/a ${res.id} guardado (${kids.length + payload.extraNinos} niños)`, 'success');
    avisarCodigosReasignados(res);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function eliminarFamilia(id) {
  if (!puedeEditarFichas()) return showToast('Solo el administrador puede borrar fichas', 'error');
  if (!confirm(`¿Seguro que quieres borrar el registro ${id}?`)) return;
  try {
    await apiCall('familiaBorrar', id);
    await sincronizarTodo(false);
    showToast(`Registro ${id} eliminado`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------- Vaciar Censo Completo (Solo Admin + Contraseña) ---------- */
function abrirModalVaciarCenso() {
  if (!esAdmin()) return showToast('Solo el administrador puede vaciar el censo', 'error');
  const lbl = document.getElementById('vaciar-count-label');
  const pass = document.getElementById('vaciar-censo-pass');
  if (lbl) lbl.textContent = APP.familias.length;
  if (pass) pass.value = '';
  document.getElementById('modal-vaciar-censo')?.classList.remove('hidden');
  refreshIcons();
}

async function ejecutarVaciarCenso(e) {
  e.preventDefault();
  if (!esAdmin()) return;

  const clave = document.getElementById('vaciar-censo-pass')?.value || '';
  if (!clave) return;

  const btn = document.getElementById('btn-confirm-vaciar');
  if (btn) { btn.disabled = true; btn.textContent = 'Vaciando censo...'; }

  try {
    await apiCall('vaciarCenso', clave);
    APP.firmasCache = {};
    APP.fotosPorFamiliaCache = {};
    APP.galeriasVistas = {};
    cerrarModal('modal-vaciar-censo');
    await sincronizarTodo(false);
    showToast('Censo vaciado correctamente (0 colegiados)', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Eliminar Todo (Dejar a 0)'; }
  }
}
