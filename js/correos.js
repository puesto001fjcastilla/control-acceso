/* =====================================================================
 * INICIO MÓDULO: js/correos.js
 * INVITACIONES, TARJETAS QR Y CORREOS @CODEGRA.ES
 * ===================================================================== */

/* ---------- INICIO BLOQUE: Vista Previa de Tarjeta QR ---------- */
async function verTarjetaQR(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam) return;
  try {
    const { dataUrl } = await generarTarjetaInvitacionBase64(fam);
    const img = document.getElementById('qr-card-img');
    const dl = document.getElementById('qr-card-download');
    if (img) img.src = dataUrl;
    if (dl) { dl.href = dataUrl; dl.download = `tarjeta_qr_${fam.id}_${fam.num || 'codegra'}.png`; }
    document.getElementById('modal-qr-preview')?.classList.remove('hidden');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
/* ---------- FIN BLOQUE: Vista Previa de Tarjeta QR ---------- */

/* ---------- INICIO BLOQUE: Configuración de Remitente y Cuota ---------- */
async function cargarEstadoCorreo() {
  try {
    const c = await apiCall('estadoCorreo');
    APP.correoCfg = c;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('cfg-remitente', c.remitente || '');
    setVal('cfg-nombre', c.nombre || '');
    setVal('cfg-responder', c.responder || '');
    const badge = document.getElementById('correo-cuota-badge');
    if (badge) badge.textContent = `Cuota: ${c.cuota} hoy`;
    if (c.sent) Object.assign(APP.estado.sent, c.sent);
    renderListaCorreos();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function guardarConfigCorreo() {
  try {
    const payload = {
      remitente: (document.getElementById('cfg-remitente')?.value || '').trim(),
      nombre: (document.getElementById('cfg-nombre')?.value || '').trim(),
      responder: (document.getElementById('cfg-responder')?.value || '').trim()
    };
    const c = await apiCall('guardarRemitente', payload);
    APP.correoCfg = c;
    showToast('Remitente @codegra.es guardado', 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
/* ---------- FIN BLOQUE: Configuración de Remitente y Cuota ---------- */

/* ---------- INICIO BLOQUE: Listado y Filtrado de Familias ---------- */
function renderListaCorreos() {
  const q = (document.getElementById('search-correos')?.value || '').toLowerCase().trim();
  const cont = document.getElementById('lista-correos');
  if (!cont) return;

  const filtradas = APP.familias.filter(f => {
    if (!q) return true;
    return `${f.id} ${f.num} ${nombreCompletoFam(f)} ${f.email || ''} ${(f.kids || []).join(' ')}`.toLowerCase().includes(q);
  });

  cont.innerHTML = filtradas.map(f => {
    const enviado = APP.estado.sent?.[f.id];
    const kids = f.kids || [];
    return `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-3">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-codegra-800 text-white font-mono text-[11px] font-bold">${escapeHtml(f.id)}</span>
            ${f.num ? `<span class="text-xs font-bold text-codegra-600">Col. ${escapeHtml(f.num)}</span>` : ''}
            <span class="text-sm font-bold text-codegra-900 truncate">${escapeHtml(nombreCompletoFam(f))}</span>
          </div>
          <p class="text-xs text-slate-600 truncate mt-0.5">
            ${f.email ? escapeHtml(f.email) : '<span class="text-navidad-600 font-semibold">Sin email</span>'}
            ${kids.length ? ` · 🎄 ${escapeHtml(kids.join(', '))}` : ''}
          </p>
          ${enviado ? `<p class="text-[11px] text-elfo-600 font-bold mt-1">✓ Enviado el ${escapeHtml(enviado)}</p>` : ''}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="verTarjetaQR('${f.id}')" class="p-2.5 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer" title="Ver Tarjeta QR">
            <i data-lucide="eye" class="w-4 h-4"></i>
          </button>
          <button ${!f.email ? 'disabled' : ''} onclick="enviarInvitacionFamilia('${f.id}')"
            class="px-3.5 py-2.5 rounded-xl ${f.email ? 'bg-navidad-600 hover:bg-navidad-700 text-white cursor-pointer' : 'bg-hielo-100 text-slate-400 cursor-not-allowed'} text-xs font-bold flex items-center gap-1.5 transition-all">
            <i data-lucide="send" class="w-3.5 h-3.5"></i> ${enviado ? 'Reenviar' : 'Enviar'}
          </button>
        </div>
      </div>`;
  }).join('');
  refreshIcons();
}
/* ---------- FIN BLOQUE: Listado y Filtrado de Familias ---------- */

/* ---------- INICIO BLOQUE: Envío Individual y de Prueba ---------- */
async function enviarInvitacionFamilia(id) {
  const fam = APP.familias.find(f => f.id === id);
  if (!fam || !fam.email) return;

  showToast(`Generando tarjeta QR y enviando a ${fam.email}...`, 'info');
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(fam);
    const asunto = (document.getElementById('mail-asunto')?.value || '').trim();
    const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
    const r = await apiCall('enviarCodegra', { id: fam.id, to: fam.email, asunto, cuerpo, png: base64, prueba: false });
    APP.estado.sent[fam.id] = r.fecha;
    renderListaCorreos();
    showToast(`Invitación enviada a ${fam.email}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}

async function enviarCorreoPrueba() {
  const destino = prompt('Introduce el email donde quieres recibir la invitación de prueba:');
  if (!destino || !destino.includes('@')) return;
  const famEjemplo = APP.familias[0] || { id: 'F001', num: 'C03577', nombre: 'Maravillas', apellidos: 'García Perez', kids: ['Joel', 'Enzo'] };
  try {
    const { base64 } = await generarTarjetaInvitacionBase64(famEjemplo);
    const asunto = '[PRUEBA] ' + (document.getElementById('mail-asunto')?.value || '').trim();
    const cuerpo = document.getElementById('mail-cuerpo')?.value || '';
    await apiCall('enviarCodegra', { id: famEjemplo.id, to: destino.trim(), asunto, cuerpo, png: base64, prueba: true });
    showToast(`Correo de prueba enviado a ${destino}`, 'success');
  } catch (e) {
    showToast(e.message, 'error');
  }
}
/* ---------- FIN BLOQUE: Envío Individual y de Prueba ---------- */

/* =====================================================================
 * FIN MÓDULO: js/correos.js
 * ===================================================================== */
