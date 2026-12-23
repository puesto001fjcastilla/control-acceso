/* =====================================================================
 * IMPORTADOR CSV / JSON (1 FILA = 1 COLEGIADO, AGRUPADO POR Nº)
 * ===================================================================== */
const IMPORT_STATE = {
  rawText: '',
  isJson: false,
  headers: [],
  rows: [],
  mapping: [],
  mappedRecords: []
};

const CAMPOS_DESTINO_IMPORT = [
  { value: '', label: '— Ignorar columna —' },
  { value: 'num', label: 'Nº Colegiado/a' },
  { value: 'movil', label: 'Móvil' },
  { value: 'nombre', label: 'Nombre colegiada/o *' },
  { value: 'apellidos', label: 'Apellidos colegiada/o' },
  { value: 'email', label: 'Email colegiada/o' },
  { value: 'menor1', label: 'Nombre menor 1' },
  { value: 'menor2', label: 'Nombre menor 2' },
  { value: 'menor3', label: 'Nombre menor 3' },
  { value: 'menor4', label: 'Nombre menor 4' },
  { value: 'kids', label: 'Otro menor (añadir a lista)' },
  { value: 'obs', label: 'Observaciones' }
];

function abrirModalImportar() {
  IMPORT_STATE.rawText = '';
  IMPORT_STATE.isJson = false;
  IMPORT_STATE.headers = [];
  IMPORT_STATE.rows = [];
  IMPORT_STATE.mapping = [];
  IMPORT_STATE.mappedRecords = [];

  const fi = document.getElementById('import-file-input');
  const jt = document.getElementById('import-json-text');
  if (fi) fi.value = '';
  if (jt) jt.value = '';
  document.getElementById('import-mapper-box')?.classList.add('hidden');
  document.getElementById('import-preview-box')?.classList.add('hidden');
  const btnImp = document.getElementById('btn-ejecutar-import');
  if (btnImp) btnImp.textContent = textoBotonImportar_(0);
  document.getElementById('modal-importar')?.classList.remove('hidden');
  refreshIcons();
}

function leerArchivoImportacion(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    IMPORT_STATE.rawText = String(ev.target.result || '').replace(/^\uFEFF/, '');
    const jt = document.getElementById('import-json-text');
    if (jt) jt.value = IMPORT_STATE.rawText;
    reprocesarImportacionRaw();
  };
  reader.readAsText(file, 'UTF-8');
}

function onManualTextImportInput() {
  IMPORT_STATE.rawText = document.getElementById('import-json-text')?.value || '';
  reprocesarImportacionRaw();
}

function detectarDelimitadorCSV(texto) {
  const firstLines = texto.split(/\r?\n/).slice(0, 5).join('\n');
  const candidatos = [';', ',', '\t'];
  let mejor = ';', maxCols = 0;
  candidatos.forEach(sep => {
    const cols = parsearCSV(firstLines, sep)[0]?.length || 0;
    if (cols > maxCols) { maxCols = cols; mejor = sep; }
  });
  return mejor;
}

function parsearCSV(texto, sep) {
  const filas = [];
  let fila = [], campo = '', enComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    const sig = texto[i + 1];

    if (enComillas) {
      if (c === '"' && sig === '"') { campo += '"'; i++; }
      else if (c === '"') { enComillas = false; }
      else { campo += c; }
    } else {
      if (c === '"') { enComillas = true; }
      else if (c === sep) { fila.push(campo.trim()); campo = ''; }
      else if (c === '\r' && sig === '\n') { fila.push(campo.trim()); filas.push(fila); fila = []; campo = ''; i++; }
      else if (c === '\n' || c === '\r') { fila.push(campo.trim()); filas.push(fila); fila = []; campo = ''; }
      else { campo += c; }
    }
  }
  if (campo.length > 0 || fila.length > 0) {
    fila.push(campo.trim());
    filas.push(fila);
  }
  return filas.filter(r => r.some(cell => cell !== ''));
}

function adivinarCampoPorCabecera(header) {
  const h = String(header || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (!h) return '';
  if (/menor\s*1/.test(h)) return 'menor1';
  if (/menor\s*2/.test(h)) return 'menor2';
  if (/menor\s*3/.test(h)) return 'menor3';
  if (/menor\s*4/.test(h)) return 'menor4';
  if (/(nino|niña|hijo|hija|menor|peque|infantil|kid)/.test(h)) return 'kids';
  if (/^(nº|n°|no|num|numero|colegiado|colegiada)$/.test(h) ||
      /^(nº|n°|n\.?\s*º|no\.|num\.?|numero)\s*(de\s*)?colegiad[oa]s?$/.test(h)) return 'num';
  if (/(movil|telefono|tfno|tel)/.test(h)) return 'movil';
  if (/(apellido)/.test(h)) return 'apellidos';
  if (/(email|correo|mail)/.test(h)) return 'email';
  if (/(nombre)/.test(h)) return 'nombre';
  if (/(obs|nota|comentario)/.test(h)) return 'obs';
  return '';
}

function reprocesarImportacionRaw() {
  const raw = (IMPORT_STATE.rawText || '').trim();
  if (!raw) {
    document.getElementById('import-mapper-box')?.classList.add('hidden');
    document.getElementById('import-preview-box')?.classList.add('hidden');
    return;
  }

  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      IMPORT_STATE.isJson = true;
      IMPORT_STATE.mappedRecords = arr;
      document.getElementById('import-mapper-box')?.classList.add('hidden');
      renderPreviewImportacion();
      return;
    } catch (e) {}
  }

  IMPORT_STATE.isJson = false;
  const selSep = document.getElementById('import-delimiter')?.value || 'auto';
  const sep = selSep === 'auto' ? detectarDelimitadorCSV(raw) : (selSep === '\\t' ? '\t' : selSep);
  const hasHeader = document.getElementById('import-has-header')?.checked !== false;

  const matrix = parsearCSV(raw, sep);
  if (matrix.length === 0) return;

  const maxCols = Math.max(...matrix.map(r => r.length));
  if (hasHeader) {
    IMPORT_STATE.headers = Array.from({ length: maxCols }, (_, i) => matrix[0][i] || `Columna ${i + 1}`);
    IMPORT_STATE.rows = matrix.slice(1);
  } else {
    IMPORT_STATE.headers = Array.from({ length: maxCols }, (_, i) => `Columna ${i + 1}`);
    IMPORT_STATE.rows = matrix;
  }

  IMPORT_STATE.mapping = IMPORT_STATE.headers.map(h => adivinarCampoPorCabecera(h));

  renderControlesMapeo();
  construirRegistrosMapeados();
  renderPreviewImportacion();
}

function renderControlesMapeo() {
  const box = document.getElementById('import-mapper-box');
  const grid = document.getElementById('import-mapping-grid');
  const cnt = document.getElementById('import-rows-count');
  if (cnt) cnt.textContent = IMPORT_STATE.rows.length;
  if (!grid || !box) return;

  grid.innerHTML = IMPORT_STATE.headers.map((h, idx) => {
    const sample = IMPORT_STATE.rows[0]?.[idx] || '';
    const currentVal = IMPORT_STATE.mapping[idx] || '';
    const optionsHtml = CAMPOS_DESTINO_IMPORT.map(op =>
      `<option value="${op.value}" ${op.value === currentVal ? 'selected' : ''}>${op.label}</option>`
    ).join('');

    return `
      <div class="p-2.5 rounded-xl bg-white border ${currentVal ? 'border-codegra-400' : 'border-hielo-200'} space-y-1">
        <div class="flex items-center justify-between gap-1">
          <span class="text-[11px] font-extrabold text-codegra-900 truncate" title="${escapeHtml(h)}">${escapeHtml(h)}</span>
          <span class="text-[10px] font-mono text-slate-400">Col ${idx + 1}</span>
        </div>
        <p class="text-[10px] text-slate-500 truncate" title="${escapeHtml(sample)}">Ej: ${sample ? escapeHtml(sample) : '<em>vacío</em>'}</p>
        <select onchange="cambiarMapeoColumna(${idx}, this.value)"
          class="w-full mt-1 px-2 py-1.5 rounded-lg bg-hielo-50 border border-hielo-200 text-xs font-bold text-codegra-800 focus:outline-none focus:border-codegra-700">
          ${optionsHtml}
        </select>
      </div>`;
  }).join('');

  box.classList.remove('hidden');
  refreshIcons();
}

function cambiarMapeoColumna(colIdx, targetField) {
  IMPORT_STATE.mapping[colIdx] = targetField;
  renderControlesMapeo();
  construirRegistrosMapeados();
  renderPreviewImportacion();
}

function construirRegistrosMapeados() {
  const porColegiado = new Map();
  const registros = [];

  IMPORT_STATE.rows.forEach((row, rIdx) => {
    const obj = {
      num: '', movil: '', nombre: '', apellidos: '', email: '',
      menor1: '', menor2: '', menor3: '', menor4: '', extraKids: [], obs: ''
    };

    IMPORT_STATE.mapping.forEach((field, cIdx) => {
      const val = (row[cIdx] || '').trim();
      if (!field || !val) return;
      if (field === 'kids') {
        val.split(/[|;\/]/).map(s => s.trim()).filter(Boolean).forEach(k => obj.extraKids.push(k));
      } else if (field === 'obs') {
        obj.obs = obj.obs ? `${obj.obs} · ${val}` : val;
      } else {
        obj[field] = val;
      }
    });

    const kidsFila = [obj.menor1, obj.menor2, obj.menor3, obj.menor4, ...obj.extraKids]
      .map(s => String(s || '').trim())
      .filter(Boolean);

    const numClean = obj.num.toUpperCase().trim();
    const claveAgrupacion = numClean || `${obj.nombre}_${obj.apellidos}_${rIdx}`.toLowerCase();

    if (numClean && porColegiado.has(claveAgrupacion)) {
      const existente = porColegiado.get(claveAgrupacion);
      kidsFila.forEach(k => {
        if (!existente.kids.some(ex => ex.toLowerCase() === k.toLowerCase())) {
          existente.kids.push(k);
        }
      });
      if (obj.obs && !existente.obs.includes(obj.obs)) {
        existente.obs = existente.obs ? `${existente.obs} · ${obj.obs}` : obj.obs;
      }
      return;
    }

    const registroColegiado = {
      id: 'F' + String(registros.length + 1).padStart(3, '0'),
      num: numClean,
      movil: obj.movil.replace(/\s+/g, ''),
      nombre: obj.nombre || `Colegiado ${registros.length + 1}`,
      apellidos: obj.apellidos,
      email: obj.email,
      kids: kidsFila,
      extraAdultos: 0,
      extraNinos: 0,
      obs: obj.obs
    };

    if (numClean) porColegiado.set(claveAgrupacion, registroColegiado);
    registros.push(registroColegiado);
  });

  IMPORT_STATE.mappedRecords = registros;
  const jt = document.getElementById('import-json-text');
  if (jt) jt.value = JSON.stringify(IMPORT_STATE.mappedRecords, null, 2);
}

/* Separa los registros del archivo: los NUEVOS (con el ID que tendrán) y los que
 * ya están en el censo (mismo nº de colegiado o, sin nº, mismo nombre), que no se tocan. */
function separarNuevosImportacion() {
  const normNom = f => `${f.nombre || ''} ${f.apellidos || ''}`.toLowerCase().replace(/\s+/g, ' ').trim();
  const numsExistentes = new Set(APP.familias.map(f => String(f.num || '').trim().toUpperCase()).filter(Boolean));
  const nombresExistentes = new Set(APP.familias.map(normNom));
  let maxF = maxCodigoUsado('F');   // nunca un código que ya tuvo otra persona

  const nuevos = [];
  let omitidos = 0;
  (IMPORT_STATE.mappedRecords || []).forEach(reg => {
    const numClean = String(reg.num || '').trim().toUpperCase();
    const nomClean = normNom(reg);
    if ((numClean && numsExistentes.has(numClean)) || (!numClean && nomClean && nombresExistentes.has(nomClean))) {
      omitidos++;
      return;
    }
    maxF++;
    nuevos.push({
      ...reg,
      id: 'F' + String(maxF).padStart(3, '0'),
      num: numClean,
      extraAdultos: Number(reg.extraAdultos || 0),
      extraNinos: Number(reg.extraNinos || 0)
    });
    if (numClean) numsExistentes.add(numClean);
    if (nomClean) nombresExistentes.add(nomClean);
  });
  return { nuevos, omitidos };
}

function textoBotonImportar_(n) {
  return n ? `Añadir ${n} nuevo${n === 1 ? '' : 's'}` : 'Importar Colegiados';
}

function renderPreviewImportacion() {
  const box = document.getElementById('import-preview-box');
  const tbody = document.getElementById('import-preview-body');
  if (!box || !tbody) return;

  const total = (IMPORT_STATE.mappedRecords || []).length;
  const btn = document.getElementById('btn-ejecutar-import');
  if (total === 0) {
    box.classList.add('hidden');
    if (btn) btn.textContent = textoBotonImportar_(0);
    return;
  }

  const { nuevos, omitidos } = separarNuevosImportacion();
  const cont = document.getElementById('import-nuevos-count');
  if (cont) cont.textContent = nuevos.length;
  const resumen = document.getElementById('import-resumen');
  if (resumen) {
    resumen.textContent = `El archivo tiene ${total} colegiado(s): ${nuevos.length} nuevo(s)` +
      (omitidos ? ` y ${omitidos} que ya están en el censo (no se tocan y no aparecen aquí).` : '.');
  }
  document.getElementById('import-tabla-nuevos')?.classList.toggle('hidden', !nuevos.length);
  if (btn) btn.textContent = textoBotonImportar_(nuevos.length);

  tbody.innerHTML = nuevos.map(f => `
    <tr>
      <td class="py-2 px-3 font-mono font-bold text-codegra-800">${escapeHtml(f.id)}</td>
      <td class="py-2 px-3 font-mono text-slate-600">${escapeHtml(f.num || '—')}</td>
      <td class="py-2 px-3 font-bold text-codegra-900">${escapeHtml(nombreCompletoFam(f))}</td>
      <td class="py-2 px-3 text-center">
        <span class="px-2 py-0.5 rounded-full bg-estrella-100 text-amber-900 font-extrabold">${f.kids.length}</span>
      </td>
      <td class="py-2 px-3 text-elfo-700 font-semibold">${f.kids.length ? escapeHtml(f.kids.join(', ')) : '—'}</td>
      <td class="py-2 px-3 text-slate-500">${escapeHtml([f.movil, f.email].filter(Boolean).join(' · ') || '—')}${(() => { const pe = problemaEmail(f.email); return pe ? `<div class="text-navidad-700 font-bold">⚠️ Email ${escapeHtml(pe.texto)}${pe.sugerencia ? ` → se guardará como ${escapeHtml(pe.sugerencia)}` : ''}</div>` : ''; })()}</td>
    </tr>`).join('');

  box.classList.remove('hidden');
}

async function ejecutarImportacion() {
  if (!Array.isArray(IMPORT_STATE.mappedRecords) || IMPORT_STATE.mappedRecords.length === 0) {
    return showToast('Carga primero un archivo CSV o JSON válido', 'warning');
  }
  // Emails con tildes, espacios o dominios mal escritos: se corrigen antes de guardar
  const malos = IMPORT_STATE.mappedRecords.map(f => ({ f, pe: problemaEmail(f.email) })).filter(x => x.pe);
  if (malos.length) {
    const arreglables = malos.filter(x => x.pe.sugerencia);
    const sinArreglo = malos.filter(x => !x.pe.sugerencia);
    const lista = malos.slice(0, 10).map(x => `• ${nombreCompletoFam(x.f)}: ${textoProblemaEmail(x.f.email, x.pe)}`).join('\n');
    if (!confirm(`⚠️ ${malos.length} email(s) tienen errores y no recibirían correos:\n\n${lista}${malos.length > 10 ? '\n…' : ''}\n\n` +
      (arreglables.length ? `Aceptar = corregir automáticamente ${arreglables.length} y seguir con la importación.\n` : 'Aceptar = importar igualmente.\n') +
      (sinArreglo.length ? `(${sinArreglo.length} no se pueden corregir solos: revísalos después con «Revisar».)\n` : '') +
      'Cancelar = no importar todavía.')) return;
    arreglables.forEach(x => { x.f.email = x.pe.sugerencia; });
  }


  const btn = document.getElementById('btn-ejecutar-import');
  if (btn) { btn.disabled = true; btn.textContent = 'Añadiendo nuevos...'; }

  try {
    const { nuevos, omitidos } = separarNuevosImportacion();
    const anadidos = nuevos.length;
    const fusionados = [...APP.familias, ...nuevos];

    if (anadidos === 0) {
      cerrarModal('modal-importar');
      showToast(`Sin cambios: los ${omitidos} registros del archivo ya existían en el censo`, 'info');
      return;
    }

    const res = await apiCall('guardar', JSON.stringify(fusionados));
    cerrarModal('modal-importar');
    await sincronizarTodo(false);
    showToast(`✓ ${anadidos} nuevos añadidos (${omitidos} ya existentes conservados sin cambios)`, 'success');
    avisarCodigosReasignados(res);
  } catch (e) {
    showToast('Error al importar: ' + e.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = textoBotonImportar_(0); }
  }
}
