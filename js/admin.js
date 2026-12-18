/* =====================================================================
 * ADMINISTRACIÓN: LOG DE AUDITORÍA Y GESTIÓN DE USUARIOS
 * ===================================================================== */
async function cargarUsuariosActivosSidebar() {
  if (typeof esSuperAdmin !== 'function' || !esSuperAdmin()) {
    document.getElementById('desk-usuarios-activos-box')?.classList.add('hidden');
    document.getElementById('mob-usuarios-activos-box')?.classList.add('hidden');
    return;
  }
  try {
    const lista = (await apiCall('usuarios')) || [];
    const activos = lista.filter(u => u.activo !== false);

    const deskBox = document.getElementById('desk-usuarios-activos-box');
    const deskList = document.getElementById('desk-usuarios-activos-list');
    const mobBox = document.getElementById('mob-usuarios-activos-box');
    const mobList = document.getElementById('mob-usuarios-activos-list');

    if (deskBox && deskList) {
      deskBox.classList.remove('hidden');
      deskList.innerHTML = activos.map(u => `
        <button onclick="filtrarLogPorUsuario('${escapeHtml(u.u)}')"
          class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-left transition-colors cursor-pointer">
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-1.5 h-1.5 rounded-full bg-elfo-600 shrink-0"></span>
            <span class="text-xs font-semibold text-white truncate">${escapeHtml(u.nombre || u.u)}</span>
          </span>
          <span class="text-[10px] font-mono text-codegra-200 shrink-0">${escapeHtml(u.u)}</span>
        </button>`).join('');
    }

    if (mobBox && mobList) {
      mobBox.classList.remove('hidden');
      mobList.innerHTML = activos.map(u => `
        <button onclick="cerrarModal('modal-perfil-movil'); filtrarLogPorUsuario('${escapeHtml(u.u)}')"
          class="px-3 py-1.5 rounded-full bg-hielo-50 hover:bg-navidad-50 border border-hielo-200 text-xs font-bold text-codegra-800 flex items-center gap-1.5">
          <span class="w-1.5 h-1.5 rounded-full bg-elfo-600"></span>
          ${escapeHtml(u.nombre || u.u)}
        </button>`).join('');
    }
  } catch (e) {}
}

async function filtrarLogPorUsuario(usuario) {
  LOG_FILTRO_USUARIO = usuario || '';
  if (APP.tabActual !== 'admin') cambiarTab('admin');
  await cargarLog();
}

async function cargarLog() {
  try {
    const data = await apiCall('verLog', 200);
    const link = document.getElementById('link-log-sheet');
    if (link && data.url) {
      link.href = data.url;
      link.classList.remove('hidden');
      link.classList.add('inline-flex');
    }

    const banner = document.getElementById('log-filter-banner');
    const lblUser = document.getElementById('log-filter-user');
    if (banner && lblUser) {
      banner.classList.toggle('hidden', !LOG_FILTRO_USUARIO);
      lblUser.textContent = LOG_FILTRO_USUARIO;
    }

    const filas = (data.filas || []).filter(row =>
      !LOG_FILTRO_USUARIO || String(row[1] || '').toLowerCase() === LOG_FILTRO_USUARIO.toLowerCase()
    );

    const tbody = document.getElementById('log-table-body');
    if (!tbody) return;
    tbody.innerHTML = filas.map(row => `
      <tr class="hover:bg-hielo-50">
        <td class="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">${escapeHtml(row[0])}</td>
        <td class="py-2.5 px-3 font-bold text-codegra-800">${escapeHtml(row[1])}</td>
        <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-md bg-hielo-100 text-codegra-800 font-mono text-[11px] font-bold">${escapeHtml(row[2])}</span></td>
        <td class="py-2.5 px-3 text-slate-600">${escapeHtml([row[3], row[5], row[6]].filter(Boolean).join(' · '))}</td>
      </tr>`).join('') || `<tr><td colspan="4" class="py-8 text-center text-slate-400">Sin registros ${LOG_FILTRO_USUARIO ? 'para ' + escapeHtml(LOG_FILTRO_USUARIO) : 'todavía'}</td></tr>`;
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function abrirModalBorrarLog() {
  if (!esAdmin()) return showToast('Solo el administrador puede vaciar el registro', 'error');
  const pass = document.getElementById('borrar-log-pass');
  if (pass) pass.value = '';
  document.getElementById('modal-borrar-log')?.classList.remove('hidden');
  refreshIcons();
}

async function ejecutarBorrarLog(e) {
  e.preventDefault();
  if (!esAdmin()) return;
  const clave = document.getElementById('borrar-log-pass')?.value || '';
  if (!clave) return;

  const btn = document.getElementById('btn-confirm-borrar-log');
  if (btn) { btn.disabled = true; btn.textContent = 'Vaciando...'; }

  try {
    await apiCall('borrarLog', clave);
    cerrarModal('modal-borrar-log');

    const tbody = document.getElementById('log-table-body');
    if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="py-8 text-center text-slate-400">Sin registros todavía</td></tr>';

    await cargarLog();
    showToast('Registro de actividad vaciado correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Vaciar Registro'; }
  }
}

async function cargarUsuariosAdmin() {
  try {
    const lista = await apiCall('usuarios');
    const cont = document.getElementById('lista-usuarios');
    if (!cont) return;
    cont.innerHTML = lista.map(u => `
      <div class="p-3.5 rounded-2xl border border-hielo-200 bg-white flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-mono text-xs font-bold text-codegra-900">${escapeHtml(u.u)}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${u.rol === 'superadmin' ? 'bg-estrella-100 text-amber-900' : (u.rol === 'admin' ? 'bg-navidad-100 text-navidad-700' : 'bg-codegra-100 text-codegra-800')}">${escapeHtml(u.rol)}</span>
            ${u.activo === false ? '<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">Inactivo</span>' : ''}
          </div>
          <p class="text-xs text-slate-500 truncate mt-0.5">${escapeHtml(u.nombre)} ${u.perm?.length ? '· ' + escapeHtml(u.perm.join(', ')) : ''}</p>
        </div>
        <div class="flex gap-1 shrink-0">
          <button onclick='abrirModalUsuario(${JSON.stringify(u)})' class="p-2 rounded-xl bg-hielo-100 hover:bg-codegra-100 text-codegra-800 cursor-pointer"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          ${u.u !== APP.user?.u ? `<button onclick="eliminarUsuarioAdmin('${u.u}')" class="p-2 rounded-xl bg-hielo-100 hover:bg-navidad-100 text-navidad-600 cursor-pointer"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
        </div>
      </div>`).join('');
    refreshIcons();
    if (typeof esSuperAdmin === 'function' && esSuperAdmin()) {
      cargarUsuariosActivosSidebar();
    }
  } catch (e) {
    showToast(e.message, 'error');
  }
}

function abrirModalUsuario(u) {
  const isNew = !u;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const elTitle = document.getElementById('modal-usr-title');
  const elU = document.getElementById('usr-u');
  const elClave = document.getElementById('usr-clave');
  const elAct = document.getElementById('usr-activo');

  if (elTitle) elTitle.textContent = isNew ? 'Nuevo Usuario del Equipo' : `Editar ${u.u}`;
  if (elU) { elU.value = isNew ? '' : u.u; elU.readOnly = !isNew; }
  setVal('usr-rol', isNew ? 'user' : u.rol);
  setVal('usr-nombre', isNew ? '' : (u.nombre || ''));
  if (elClave) { elClave.value = ''; elClave.required = isNew; }
  if (elAct) elAct.checked = isNew ? true : u.activo !== false;

  const perms = isNew ? ['entrada'] : (u.perm || []);
  document.querySelectorAll('input[name="usr-perm"]').forEach(cb => cb.checked = perms.includes(cb.value));
  togglePermisosBox();
  document.getElementById('modal-usuario')?.classList.remove('hidden');
}

function togglePermisosBox() {
  const rol = document.getElementById('usr-rol')?.value;
  const esAdm = rol === 'admin' || rol === 'superadmin';
  document.getElementById('usr-permisos-box')?.classList.toggle('opacity-40', esAdm);
}

async function guardarUsuarioForm(e) {
  e.preventDefault();
  const perm = [];
  document.querySelectorAll('input[name="usr-perm"]:checked').forEach(cb => perm.push(cb.value));
  const payload = {
    u: (document.getElementById('usr-u')?.value || '').trim().toLowerCase(),
    rol: document.getElementById('usr-rol')?.value || 'user',
    nombre: (document.getElementById('usr-nombre')?.value || '').trim(),
    clave: document.getElementById('usr-clave')?.value || '',
    perm,
    activo: document.getElementById('usr-activo')?.checked !== false
  };
  try {
    await apiCall('guardarUsuario', payload);
    cerrarModal('modal-usuario');
    cargarUsuariosAdmin();
    showToast('Usuario guardado correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function eliminarUsuarioAdmin(u) {
  if (!confirm(`¿Eliminar definitivamente al usuario ${u}?`)) return;
  try {
    await apiCall('borrarUsuario', u);
    cargarUsuariosAdmin();
    showToast(`Usuario ${u} eliminado`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}
