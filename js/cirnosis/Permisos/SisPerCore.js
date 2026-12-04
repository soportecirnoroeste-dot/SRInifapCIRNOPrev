// ==========================================
// MÓDULO DE PERMISOS - SISPER CORE
// ==========================================
async function invocarBackendSis(action, payload = {}) {
    try {
        if (typeof window.callAppsScript === 'function') {
            return await window.callAppsScript(action, payload);
        }
        throw new Error("La función global callAppsScript no está disponible.");
    } catch (err) {
        console.error(`❌ Error en invocarBackendSis [${action}]:`, err);
        throw err;
    }
}

function obtenerSesionOperadorSis_() {
    if (typeof obtenerUsuarioSesion === 'function') {
        const u = obtenerUsuarioSesion();
        const emp = String(u?.SRIEmpNum || u?.SRIPerNumE || u?.noEmpleado || '').trim();
        const reg = String(u?.SRIRegId || localStorage.getItem('session_regId') || '').trim();
        return { emp, reg };
    }
    let usr = {};
    try {
        usr = JSON.parse(localStorage.getItem('usuarioActivo') || sessionStorage.getItem('usuarioActivo') || '{}');
    } catch (e) {}
    const emp = String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || usr.SRIEmpNum || '').trim();
    const reg = String(usr.SRIRegId || localStorage.getItem('session_regId') || '').trim();
    return { emp, reg };
}

function filtrarEmpleadosPorRegionSis_(empleados) {
    const lista = Array.isArray(empleados) ? empleados : [];
    const { reg } = obtenerSesionOperadorSis_();
    if (!reg) return lista;
    return lista.filter(emp => {
        const regEmp = String(emp.SRIRegId || emp.regId || '').trim();
        if (!regEmp) return true;
        if (typeof matchClave === 'function') return matchClave(regEmp, reg);
        return regEmp === reg;
    });
}

// Variable de control para evitar llamadas simultáneas duplicadas
let _cargandoPermisosEnCurso = false;

// Estado de expansión por departamento en la matriz de permisos
window._deptosPermisosExpandidos = window._deptosPermisosExpandidos || new Set();

function actualizarFlechaDeptoPermisos_(idMod, expandido) {
    const flecha = document.getElementById(`flecha-depto-perm-${idMod}`);
    if (flecha) {
        flecha.textContent = expandido ? '▾' : '▸';
    }
}

function toggleDeptoPermisosSis(idMod) {
    const clave = String(idMod || '').trim();
    if (!clave) return;

    const expandidos = window._deptosPermisosExpandidos;
    const abrir = !expandidos.has(clave);
    if (abrir) {
        expandidos.add(clave);
    } else {
        expandidos.delete(clave);
    }

    document.querySelectorAll(`.fila-sub-permiso[data-depto-grupo="${clave}"]`).forEach(tr => {
        tr.classList.toggle('hidden', !abrir);
    });
    actualizarFlechaDeptoPermisos_(clave, abrir);
}

function alternarTodosDeptosPermisosSis() {
    const grupos = Array.from(document.querySelectorAll('[data-depto-toggle]'));
    if (grupos.length === 0) return;

    const ids = grupos.map(el => String(el.getAttribute('data-depto-toggle') || '').trim()).filter(Boolean);
    const expandidos = window._deptosPermisosExpandidos;
    const todosAbiertos = ids.length > 0 && ids.every(id => expandidos.has(id));

    expandidos.clear();
    if (!todosAbiertos) {
        ids.forEach(id => expandidos.add(id));
    }

    ids.forEach(id => {
        const abrir = !todosAbiertos;
        document.querySelectorAll(`.fila-sub-permiso[data-depto-grupo="${id}"]`).forEach(tr => {
            tr.classList.toggle('hidden', !abrir);
        });
        actualizarFlechaDeptoPermisos_(id, abrir);
    });
}

window.toggleDeptoPermisosSis = toggleDeptoPermisosSis;
window.alternarTodosDeptosPermisosSis = alternarTodosDeptosPermisosSis;

async function cargarDatosPermisosConCatalogos() {
    if (_cargandoPermisosEnCurso) {
        return;
    }

    _cargandoPermisosEnCurso = true;
    const tbody = document.getElementById('tabla-personal-body');
    if (tbody) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-stone-400 italic">Sincronizando datos...</td></tr>`;
    }

    const { emp } = obtenerSesionOperadorSis_();
    const payloadSesion = emp ? { empAutor: emp, noEmpleadoSesion: emp, usuario: emp } : {};

    try {
        if (!window._catPuestos || window._catPuestos.length === 0 || !window._catDepartamentos || window._catDepartamentos.length === 0) {
            const dataSys = await invocarBackendSis('obtenerDatosSistema', payloadSesion);
            window._catDepartamentos = dataSys?.departamentos || dataSys?.deptos || [];
            window._catPuestos = dataSys?.puestos || dataSys?.catPuestos || [];
            window._catRegs = dataSys?.regionales || dataSys?.regiones || dataSys?.regs || [];
            window._catCentros = dataSys?.campos || dataSys?.centros || dataSys?.catCentros || [];
            window.datosSistema = dataSys;
        }

        let data = window._empleadosCache || [];
        if (!data || data.length === 0) {
            let resEmp = null;
            try {
                resEmp = await invocarBackendSis('obtenerPersonalSQL', payloadSesion);
            } catch (e1) {
                resEmp = await invocarBackendSis('obtenerPersonal', payloadSesion);
            }

            const crudos = Array.isArray(resEmp) ? resEmp : (resEmp?.empleados || resEmp?.data || resEmp?.resultado || []);
            window._empleadosCache = filtrarEmpleadosPorRegionSis_(crudos);
            data = window._empleadosCache;
        } else {
            data = filtrarEmpleadosPorRegionSis_(data);
            window._empleadosCache = data;
        }

        window.listaEmpleadosPermisosCache = data;

        if (window.listaEmpleadosPermisosCache && window.listaEmpleadosPermisosCache.length > 0) {
            if (typeof window.renderizarTarjetasPermisosSis === 'function') {
                window.renderizarTarjetasPermisosSis(window.listaEmpleadosPermisosCache);
            } else {
                throw new Error("La función renderizarTarjetasPermisosSis no está disponible en window.");
            }
        } else {
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-stone-400 italic text-xs">No se encontraron registros para mostrar.</td></tr>`;
            }
        }
    } catch (err) {
        console.error("❌ Error crítico en cargarDatosPermisosConCatalogos:", err);
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-red-500 text-xs font-bold">Error al procesar los datos: ${err.message || 'Error desconocido'}</td></tr>`;
        }
    } finally {
        _cargandoPermisosEnCurso = false;
    }
}

function filtrarTarjetasPermisosSis() {
    const inputBusqueda = document.getElementById('input-buscar-permisos');
    if (!inputBusqueda) return;

    const filtro = inputBusqueda.value.toUpperCase().trim();
    const lista = filtrarEmpleadosPorRegionSis_(window.listaEmpleadosPermisosCache || []);

    if (!filtro) {
        renderizarTarjetasPermisosSis(lista);
        return;
    }

    const filtrados = lista.filter(emp => {
        const texto = `${emp.SRIRegId || ''} ${emp.SRICenId || ''} ${emp.SRIEmpNum || ''} ${emp.SRIEmpNom || ''} ${emp.SRIPtoId || ''} ${emp.SRIModNomC || ''}`.toUpperCase();
        return texto.includes(filtro);
    });

    renderizarTarjetasPermisosSis(filtrados);
}

function togglePermisosAdministrador(masterCheckbox) {
    const checkboxes = document.querySelectorAll('.chk-permiso');
    checkboxes.forEach(chk => {
        chk.checked = masterCheckbox.checked;
    });
}

function actualizarEstadoCheckboxAdminGeneral() {
    const chkAdmin = document.getElementById('chk-admin-general');
    if (!chkAdmin) return;

    if (window._esAdminGeneralGlobal === true) {
        chkAdmin.checked = true;
    } else {
        chkAdmin.checked = false;
    }
}

async function guardarMatrizPermisosSis(noEmp) {
    const btnGuardar = document.querySelector(`button[onclick*="guardarMatrizPermisosSis('${noEmp}')"]`);
    let contenidoOriginalBtn = "";

    if (btnGuardar) {
        contenidoOriginalBtn = btnGuardar.innerHTML;
        btnGuardar.disabled = true;
        btnGuardar.className = "bg-[#249444]/70 text-white text-xs font-bold px-6 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-not-allowed";
        btnGuardar.innerHTML = `
            <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Guardando...
        `;
    }

    const chkAdminGeneral = document.getElementById('chk-admin-general');
    const esAdminActivo = chkAdminGeneral && chkAdminGeneral.checked;

    const checkboxes = document.querySelectorAll('.chk-permiso');
    const permisosEstructura = {};

    checkboxes.forEach(chk => {
        const depto = chk.getAttribute('data-depto');
        const submodulo = chk.getAttribute('data-submodulo');
        const tipo = chk.getAttribute('data-tipo');

        if (!permisosEstructura[depto]) permisosEstructura[depto] = {};
        if (!permisosEstructura[depto][submodulo]) {
            permisosEstructura[depto][submodulo] = { ver: 0, agregar: 0, editar: 0, eliminar: 0, nivper: 0 };
        }

        permisosEstructura[depto][submodulo][tipo] = chk.checked ? 1 : 0;
    });

    Object.keys(permisosEstructura).forEach(depto => {
        Object.keys(permisosEstructura[depto]).forEach(submodulo => {
            if (esAdminActivo) {
                permisosEstructura[depto][submodulo].nivper = 5;
            } else {
                const v = permisosEstructura[depto][submodulo].ver;
                const ag = permisosEstructura[depto][submodulo].agregar;
                const ed = permisosEstructura[depto][submodulo].editar;
                const el = permisosEstructura[depto][submodulo].eliminar;

                if (el === 1) permisosEstructura[depto][submodulo].nivper = 4;
                else if (ed === 1) permisosEstructura[depto][submodulo].nivper = 3;
                else if (ag === 1) permisosEstructura[depto][submodulo].nivper = 2;
                else if (v === 1) permisosEstructura[depto][submodulo].nivper = 1;
                else permisosEstructura[depto][submodulo].nivper = 0;
            }
        });
    });

    const { emp } = obtenerSesionOperadorSis_();
    const payload = {
        numEmp: noEmp,
        permisos: permisosEstructura,
        ...(emp ? { empAutor: emp, noEmpleadoSesion: emp, usuario: emp } : {})
    };

    try {
        const respuesta = await invocarBackendSis('guardarPermisos', payload);

        if (!respuesta || respuesta.success !== true) {
            throw new Error(respuesta?.message || "El servidor no pudo completar la actualización.");
        }

        mostrarAlertaSistema("¡Permisos actualizados correctamente!");
        if (typeof cargarPermisosSis === 'function') cargarPermisosSis();
    } catch (err) {
        console.error("❌ Error al guardar permisos:", err);
        mostrarAlertaSistema("Error al guardar los permisos: " + (err.message || err));
        if (btnGuardar) {
            btnGuardar.disabled = false;
            btnGuardar.className = "bg-[#249444] hover:bg-[#1e7a37] text-white text-xs font-bold px-6 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-2";
            btnGuardar.innerHTML = contenidoOriginalBtn;
        }
    }
}

document.addEventListener('change', function (e) {
    const chk = e.target;
    if (!chk.classList.contains('chk-permiso')) return;

    const fila = chk.closest('tr');
    if (fila) {
        const checkboxes = fila.querySelectorAll('input.chk-permiso');
        if (checkboxes.length >= 4) {
            const chkVer = checkboxes[0];
            const chkAgregar = checkboxes[1];
            const chkEditar = checkboxes[2];
            const chkEliminar = checkboxes[3];

            if (chk === chkEliminar && chk.checked) {
                chkEditar.checked = true;
                chkAgregar.checked = true;
                chkVer.checked = true;
            } else if (chk === chkEditar && chk.checked) {
                chkAgregar.checked = true;
                chkVer.checked = true;
            } else if (chk === chkAgregar && chk.checked) {
                chkVer.checked = true;
            } else if (chk === chkVer && !chk.checked) {
                chkAgregar.checked = false;
                chkEditar.checked = false;
                chkEliminar.checked = false;
            }
        }
    }
    actualizarEstadoCheckboxAdminGeneral();
});
```[cite: 19]

### Cambios en `SisPerForm.js`
En `abrirMatrizPermisosUsuario`, cada departamento muestra su ícono (`SRIModIcon` o ícono por defecto), flecha `▸` / `▾` para expandir o contraer, y los submódulos se muestran con `└` y su ícono (`SRISubMIco` o ícono por defecto), conservando exactamente los mismos checkboxes y columnas de niveles[cite: 20]:

```javascript
// ==========================================
// MÓDULO DE PERMISOS - SISPER FORM (VISTAS)
// ==========================================

function renderizarListadoPermisosSis() {
    const elementosPagina = document.querySelectorAll('h1, h2, h3, div, section');
    elementosPagina.forEach(el => {
        const texto = (el.innerText || "").trim().toUpperCase();
        if ((texto === "PERSONAL" || texto.includes("MENÚ DEL DEPARTAMENTO")) && el.id !== 'contenido-submodulo-dinamico') {
            const contenedorPadre = el.closest('div.flex, div.bg-white, section') || el;
            contenedorPadre.style.display = 'none';
        }
    });

    let contenedorDinamico = document.getElementById('contenido-submodulo-dinamico');

    if (!contenedorDinamico) {
        const areaTrabajo = document.getElementById('app-container') || document.querySelector('main') || document.body;
        if (areaTrabajo) {
            contenedorDinamico = document.createElement('div');
            contenedorDinamico.id = 'contenido-submodulo-dinamico';
            areaTrabajo.appendChild(contenedorDinamico);
        }
    }

    if (contenedorDinamico) {
        contenedorDinamico.style.display = 'block';
        contenedorDinamico.className = "w-full space-y-6 bg-white p-6 md:p-8 rounded-2xl soft-shadow border border-[#249444]/10 mb-8 animate-fade-in";
        contenedorDinamico.innerHTML = `
            <div class="flex items-center gap-3 pb-4 border-b border-stone-100">
                <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center">
                    <svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' class='lucide lucide-user-round-key'><path d='M19 11v6'/><path d='M19 13h2'/><path d='M2 21a8 8 0 0 1 12.868-6.349'/><circle cx='10' cy='8' r='5'/><circle cx='19' cy='19' r='2'/></svg>
                </div>
                <div><h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">Permisos</h3></div>
            </div>

            <div id="contenedor-gestion-permisos" class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
                <div><h4 class="font-bold text-stone-800 text-sm">Gestión de Permisos</h4></div>
                <div class="flex gap-2">
                    <button type="button" onclick="actualizarDatosPermisosSis()" class="px-4 py-2 bg-stone-200 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-300 transition flex items-center gap-2 cursor-pointer">
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
                        Actualizar Datos
                    </button>
                </div>
            </div>

            <div id="contenedor-listado-permisos" class="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-sm">
                <div class="p-4 border-b border-stone-100 flex flex-wrap justify-between items-center gap-4 bg-white">
                    <div class="font-bold text-xs text-stone-700 uppercase tracking-wider">Listado General de Empleados</div>
                    
                    <div class="relative">
                        <span class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-stone-400">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                        </span>
                        <input type="text" id="input-buscar-permisos" oninput="filtrarTarjetasPermisosSis()" placeholder="Buscar por nombre, puesto, centro..." 
                            class="w-64 sm:w-72 pl-9 pr-4 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 transition-all shadow-xs uppercase">
                    </div>
                </div>
                
                <div class="rounded-xl bg-white">
                    <div class="max-h-[500px] overflow-y-auto overflow-x-auto custom-scrollbar">
                        <table class="w-full border-collapse text-xs min-w-[1000px] table-fixed">
                            <thead class="bg-stone-100 font-bold text-stone-700 sticky top-0 z-10 border-b border-stone-200">
                                <tr>
                                    <th class="p-3 w-[18%] text-left border-b border-stone-200">REGIÓN</th>
                                    <th class="p-3 w-[25%] text-left border-b border-stone-200">CENTRO</th>
                                    <th class="p-3 w-[10%] text-center border-b border-stone-200">NO. EMP</th>
                                    <th class="p-3 w-[20%] text-left border-b border-stone-200">NOMBRE</th>
                                    <th class="p-3 w-[15%] text-left border-b border-stone-200">PUESTO</th>
                                    <th class="p-3 w-[12%] text-left border-b border-stone-200">DEPARTAMENTO</th>
                                </tr>
                            </thead>
                            <tbody id="tabla-personal-body" class="divide-y divide-stone-100">
                                <tr><td colspan="6" class="p-6 text-center text-stone-400 italic">SINCRONIZANDO DATOS...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        cargarDatosPermisosConCatalogos();
    }
}

function renderizarTarjetasPermisosSis(empleados) {
    const tbody = document.getElementById('tabla-personal-body');
    if (!tbody) return;

    if (!empleados || empleados.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-stone-400">No se encontraron colaboradores registrados.</td></tr>`;
        return;
    }

    if ((!window._mapRegsCache || Object.keys(window._mapRegsCache).length === 0) && window._catRegs) {
        window._mapRegsCache = {};
        window._catRegs.forEach(r => {
            const k = String(r.SRIRegId || r.regId || r.RegId || r.id || '').trim();
            const v = r.SRIRegNom || r.SRIRegDesc || r.regNom || r.regDesc || r.NomReg || r.nombre || '';
            if (k) window._mapRegsCache[k] = v;
        });
    }

    if ((!window._mapCentrosCache || Object.keys(window._mapCentrosCache).length === 0) && window._catCentros) {
        window._mapCentrosCache = {};
        window._catCentros.forEach(c => {
            const k = String(c.SRICenId || c.cenId || c.CenId || c.id || '').trim();
            const v = c.SRICenNom || c.SRICenDesc || c.cenNom || c.cenDesc || c.NomCen || c.nombre || '';
            if (k) window._mapCentrosCache[k] = v;
        });
    }

    if ((!window._mapDeptosCache || Object.keys(window._mapDeptosCache).length === 0) && window._catDepartamentos) {
        window._mapDeptosCache = {};
        window._catDepartamentos.forEach(d => {
            const nomCor = String(d.SRIModNomC || d.claveDep || '').trim();
            const nomLargo = d.SRIModNom || d.SRIModNomL || d.nomDep || d.nombre || '';
            if (nomCor) window._mapDeptosCache[nomCor] = nomLargo;
        });
    }

    if ((!window._mapPuestosCache || Object.keys(window._mapPuestosCache).length === 0) && window._catPuestos) {
        window._mapPuestosCache = {};
        window._catPuestos.forEach(p => {
            const k = String(p.SRIPrtoId || p.SRIPtoId || p.NumPto || p.clave || '').trim();
            const v = p.SRIPrtoDesc || p.SRIPtoDesc || p.NomPto || p.nombre || '';
            if (k) window._mapPuestosCache[k] = v;
        });
    }

    let html = "";
    empleados.forEach(emp => {
        const cReg = String(emp.SRIRegId || emp.regId || '').trim();
        const cCentro = String(emp.SRICenId || emp.cenId || '').trim();
        const numEmp = String(emp.SRIEmpNum || emp.SRIPerNumE || '').trim();
        const nombre = emp.SRIEmpNom || emp.SRIPerNomE || "SIN NOMBRE";

        const nomReg = window._mapRegsCache?.[cReg] || emp.SRIRegNom || emp.SRIRegDesc || emp.regNom || '';
        const regTexto = nomReg ? `${cReg} - ${nomReg}` : cReg;

        const nomCentro = window._mapCentrosCache?.[cCentro] || emp.SRICenNom || emp.SRICenDesc || emp.cenNom || '';
        const centroTexto = nomCentro ? `${cCentro} - ${nomCentro}` : cCentro;

        const cNumPto = String(emp.SRIPtoId || emp.SRIPrtoId || '').trim();
        let puestoVisual = window._mapPuestosCache?.[cNumPto] || emp.SRIPtoDesc || emp.SRIPrtoDesc || cNumPto;

        const cDepto = String(emp.SRIModNomC || '').trim();
        let deptoVisual = window._mapDeptosCache?.[cDepto] || emp.SRIModNom || cDepto || 'N/A';

        html += `
            <tr class="hover:bg-stone-50/80 transition-all border-b border-stone-100">
                <td class="p-3 font-mono text-stone-600">${regTexto}</td>
                <td class="p-3 font-mono text-stone-600">${centroTexto}</td>
                <td class="p-3 font-mono text-stone-600 text-center">${numEmp}</td>
                <td class="p-3 font-bold text-[#249444] uppercase">
                    <button type="button" onclick="abrirMatrizPermisosUsuario('${nombre.replace(/'/g, "\\'")}', '${numEmp}')" class="hover:underline text-left cursor-pointer focus:outline-none">
                        ${nombre}
                    </button>
                </td>
                <td class="p-3 text-stone-600 uppercase">${puestoVisual}</td>
                <td class="p-3 text-stone-600 uppercase">${deptoVisual}</td>
            </tr>
        `;
    });

    tbody.innerHTML = html;
}

window.renderizarListadoPermisosSis = renderizarListadoPermisosSis;
window.renderizarTarjetasPermisosSis = renderizarTarjetasPermisosSis;
window.abrirMatrizPermisosUsuario = abrirMatrizPermisosUsuario;

async function abrirMatrizPermisosUsuario(nombreColaborador, noEmp) {
    const contenedorDinamico = document.getElementById('contenido-submodulo-dinamico');
    if (!contenedorDinamico) return;

    contenedorDinamico.className = "w-full space-y-6 bg-white p-6 md:p-8 rounded-2xl soft-shadow border border-[#249444]/10 mb-8 animate-fade-in";

    contenedorDinamico.innerHTML = `
        <div class="w-full space-y-6 text-center py-12 animate-fade-in">
            <div class="inline-block animate-spin rounded-full h-10 w-10 border-4 border-[#249444] border-t-transparent"></div>
            <p class="text-xs text-stone-500 font-bold mt-3 uppercase tracking-wider">Cargando matriz de permisos para ${nombreColaborador}...</p>
        </div>
    `;

    const { emp } = typeof obtenerSesionOperadorSis_ === 'function' ? obtenerSesionOperadorSis_() : { emp: '' };
    const payloadSesion = emp ? { empAutor: emp, noEmpleadoSesion: emp, usuario: emp } : {};

    try {
        if (!window.datosSistema || !window.datosSistema.departamentos || !window.datosSistema.submodulos) {
            const dataSys = await invocarBackendSis('obtenerDatosSistema', payloadSesion);
            window._catDepartamentos = dataSys?.departamentos || dataSys?.deptos || [];
            window.allSubModulosData = dataSys?.submodulos || dataSys?.subModulos || [];
            window.datosSistema = dataSys;
        }

        const resPermisos = await invocarBackendSis('obtenerMatrizSisPermisos', {
            numEmp: String(noEmp).trim(),
            ...payloadSesion
        });
        const permisosMap = resPermisos?.permisos || resPermisos || {};

        const deptos = window._catDepartamentos || [];
        const submodulos = window.allSubModulosData || [];
        const expandidos = window._deptosPermisosExpandidos || new Set();

        const iconoDeptoFallback = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`;
        const iconoSubFallback = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`;

        let filasHTML = "";
        let tieneNivel5Global = false;

        if (deptos.length > 0) {
            deptos.forEach(dep => {
                const idMod = String(dep.SRIModId || dep.claveDep || dep.id || '').trim();
                const nombreDep = dep.SRIModNom || dep.nomDep || dep.nombre || `Departamento ${idMod}`;
                const iconoDep = String(dep.SRIModIcon || dep.icono || '').trim() || iconoDeptoFallback;

                const subsDelDepto = submodulos.filter(sub => String(sub.SRIModId || sub.ClaveDep || sub.claveDep || '').trim() === idMod);
                const expandido = expandidos.has(idMod);

                filasHTML += `
                    <tr class="bg-amber-50/40 hover:bg-amber-50/80 font-bold text-stone-800 border-t border-stone-200 transition">
                        <td class="p-3 pl-4 uppercase tracking-wider" colspan="5">
                            <button type="button" data-depto-toggle="${idMod}" onclick="toggleDeptoPermisosSis('${idMod}')"
                                class="flex items-center gap-2.5 text-left font-extrabold text-amber-900 uppercase text-[11px] tracking-wide cursor-pointer w-full">
                                <span id="flecha-depto-perm-${idMod}" class="text-amber-700 font-mono text-xs w-3">${expandido ? '▾' : '▸'}</span>
                                <span class="w-6 h-6 rounded-md bg-white border border-amber-200/80 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5">
                                    ${iconoDep}
                                </span>
                                <span>DEPARTAMENTO: ${nombreDep}</span>
                                <span class="text-[10px] font-semibold text-stone-400 normal-case">(${subsDelDepto.length})</span>
                            </button>
                        </td>
                    </tr>
                `;

                if (subsDelDepto.length > 0) {
                    subsDelDepto.forEach(sub => {
                        const nombreSub = sub.SRISubMDes || sub.SModNom || sub.sModNom || sub.nombre || 'Submódulo';
                        const idSub = String(sub.SRISubMId || sub.SModClave || sub.sModClave || sub.id || '').trim();
                        const iconoSub = String(sub.SRISubMIco || sub.SModIcon || sub.icono || '').trim() || iconoSubFallback;

                        const pData = permisosMap?.[idMod]?.[idSub] || permisosMap?.[idSub] || null;

                        let nivPer = 0;
                        if (pData && typeof pData === 'object') {
                            nivPer = Number(pData.nivper !== undefined ? pData.nivper : pData.nivPer || pData.ver || 0);
                        } else if (pData !== null && pData !== undefined) {
                            nivPer = Number(pData) || 0;
                        }

                        if (nivPer >= 5) {
                            tieneNivel5Global = true;
                        }

                        const chkVer = nivPer >= 1 ? 'checked' : '';
                        const chkAgregar = nivPer >= 2 ? 'checked' : '';
                        const chkEditar = nivPer >= 3 ? 'checked' : '';
                        const chkEliminar = nivPer >= 4 ? 'checked' : '';

                        filasHTML += `
                            <tr data-depto-grupo="${idMod}" class="fila-sub-permiso ${expandido ? '' : 'hidden'} hover:bg-stone-50 transition-all border-b border-stone-100">
                                <td class="p-2.5 pl-9 font-medium text-stone-700">
                                    <div class="flex items-center gap-2 text-[11px] uppercase font-semibold">
                                        <span class="text-stone-400 font-mono">└</span>
                                        <span class="w-5 h-5 rounded bg-emerald-50 border border-emerald-200/70 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-3 [&>svg]:h-3">
                                            ${iconoSub}
                                        </span>
                                        <span>${nombreSub}</span>
                                    </div>
                                </td>
                                <td class="p-2.5 text-center"><input type="checkbox" data-depto="${idMod}" data-submodulo="${idSub}" data-tipo="ver" ${chkVer} class="accent-[#249444] w-4 h-4 cursor-pointer chk-permiso"></td>
                                <td class="p-2.5 text-center"><input type="checkbox" data-depto="${idMod}" data-submodulo="${idSub}" data-tipo="agregar" ${chkAgregar} class="accent-[#249444] w-4 h-4 cursor-pointer chk-permiso"></td>
                                <td class="p-2.5 text-center"><input type="checkbox" data-depto="${idMod}" data-submodulo="${idSub}" data-tipo="editar" ${chkEditar} class="accent-[#249444] w-4 h-4 cursor-pointer chk-permiso"></td>
                                <td class="p-2.5 text-center pr-4"><input type="checkbox" data-depto="${idMod}" data-submodulo="${idSub}" data-tipo="eliminar" ${chkEliminar} class="accent-[#249444] w-4 h-4 cursor-pointer chk-permiso"></td>
                            </tr>
                        `;
                    });
                } else {
                    filasHTML += `
                        <tr data-depto-grupo="${idMod}" class="fila-sub-permiso ${expandido ? '' : 'hidden'} border-b border-stone-100 bg-stone-50/40">
                            <td class="p-3 pl-9 text-stone-400 italic text-xs" colspan="5">└ Sin submódulos registrados para este departamento.</td>
                        </tr>
                    `;
                }
            });
        }

        window._esAdminGeneralGlobal = tieneNivel5Global;

        contenedorDinamico.innerHTML = `
            <div class="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-stone-100">
                <div class="flex items-center gap-3">
                    <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center">
                        <svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M19 11v6'/><path d='M19 13h2'/><path d='M2 21a8 8 0 0 1 12.868-6.349'/><circle cx='10' cy='8' r='5'/><circle cx='19' cy='19' r='2'/></svg>
                    </div>
                    <div><h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">Permisos</h3></div>
                </div>

                <div class="flex items-center gap-2 flex-wrap">
                    <button type="button" onclick="alternarTodosDeptosPermisosSis()" class="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition cursor-pointer">
                        Expandir / Contraer
                    </button>
                    <div class="flex items-center gap-2 bg-stone-50 px-4 py-2 rounded-xl border border-stone-200">
                        <input type="checkbox" id="chk-admin-general" ${tieneNivel5Global ? 'checked' : ''} onchange="togglePermisosAdministrador(this)" class="accent-[#249444] w-4 h-4 cursor-pointer">
                        <label for="chk-admin-general" class="text-xs font-bold text-stone-700 uppercase cursor-pointer select-none">Administrador (Todos los permisos Nivel 5)</label>
                    </div>
                </div>
            </div>

            <div class="rounded-xl border border-stone-200 overflow-hidden shadow-sm">
                <div class="p-4 border-b border-stone-100 bg-white">
                    <p class="text-xs text-stone-500">Editando permisos para: <span class="font-bold text-stone-800">${nombreColaborador}</span> (No. Empleado: ${noEmp})</p>
                </div>
                <div class="max-h-[500px] overflow-y-auto custom-scrollbar">
                    <table class="w-full text-left border-collapse text-xs">
                        <thead class="sticky top-0 z-10 bg-stone-100">
                            <tr class="text-stone-600 font-bold border-b border-stone-200 text-[11px]">
                                <th class="p-3 pl-4">DEPARTAMENTO / SUBMÓDULO</th>
                                <th class="p-3 text-center">VER (N1)</th>
                                <th class="p-3 text-center">AGREGAR (N2)</th>
                                <th class="p-3 text-center">EDITAR (N3)</th>
                                <th class="p-3 text-center pr-4">ELIMINAR / ADMIN MÓDULO (N4)</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-stone-100 text-stone-700">${filasHTML}</tbody>
                    </table>
                </div>
            </div>
            
            <div class="flex items-center gap-3 pt-2">
                <button onclick="guardarMatrizPermisosSis('${noEmp}')" class="bg-[#249444] hover:bg-[#1e7a37] text-white text-xs font-bold px-6 py-2.5 rounded-xl transition-all shadow-sm cursor-pointer">Guardar</button>
                <button onclick="cargarPermisosSis()" class="bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold px-6 py-2.5 rounded-xl transition-all cursor-pointer">Cancelar</button>
            </div>
        `;

        try {
            if (typeof actualizarEstadoCheckboxAdminGeneral === 'function') {
                actualizarEstadoCheckboxAdminGeneral();
            }
        } catch (e) {
            console.warn("Aviso en actualización de checkbox general:", e);
        }
    } catch (err) {
        console.error("❌ Error al abrir matriz de permisos:", err);
        contenedorDinamico.innerHTML = `<div class="p-6 text-center text-red-500 text-xs">Error al cargar los datos: ${err.message}</div>`;
    }
}