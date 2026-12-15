// ==========================================
// MÓDULO DE PERMISOS - SISPER CORE
// ==========================================
async function invocarBackendSis(action, payload = {}) {
    try {
        const accionLimpia = String(action || '').trim();
        const datos = (payload && typeof payload === 'object') ? payload : {};

        if (!window.API) {
            throw new Error("El objeto global window.API no está disponible.");
        }

        if (accionLimpia === 'obtenerDatosSistema') {
            const [catRes, camRes] = await Promise.all([
                window.API.obtenerCatalogoGral({ estatus: 'ACTIVO', ...datos }),
                window.API.obtenerCamposPorRegional({ estatus: 'ACTIVO', ...datos })
            ]);

            if (!catRes?.success && !camRes?.success) {
                throw new Error(catRes?.message || camRes?.message || "Error al cargar catálogos del sistema.");
            }

            return {
                success: true,
                regionales: catRes?.regionales || [],
                campos: camRes?.data || catRes?.campos || [],
                centros: camRes?.data || catRes?.campos || [],
                sitios: catRes?.sitios || [],
                departamentos: catRes?.departamentos || [],
                puestos: catRes?.puestos || [],
                submodulos: catRes?.submodulos || []
            };
        }

        if (accionLimpia === 'obtenerPersonalSQL' || accionLimpia === 'obtenerPersonal') {
            const lista = await window.API.obtenerPersonal({
                estatus: 'TODOS',
                ...datos
            });
            return {
                success: true,
                data: Array.isArray(lista) ? lista : []
            };
        }

        if (accionLimpia === 'guardarPermisos') {
            return await window.API.guardarPermisos(datos);
        }

        if (accionLimpia === 'obtenerPermisosColaborador') {
            return await window.API.obtenerPermisosColaborador(datos);
        }

        if (accionLimpia === 'obtenerMatrizSisPermisos') {
            return await window.API.obtenerMatrizSisPermisos(datos);
        }

        if (typeof window.API[accionLimpia] === 'function') {
            return await window.API[accionLimpia](datos);
        }

        throw new Error(`Acción no soportada en invocarBackendSis: ${accionLimpia}`);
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

let _cargandoPermisosEnCurso = false;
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
    const payloadSesion = emp ? { empAutor: emp, noEmpleadoSesion: emp } : {};

    try {
        const faltanCatalogos =
            !Array.isArray(window._catPuestos) || window._catPuestos.length === 0 ||
            !Array.isArray(window._catDepartamentos) || window._catDepartamentos.length === 0 ||
            !Array.isArray(window.allSubModulosData) || window.allSubModulosData.length === 0;

        if (faltanCatalogos) {
            const dataSys = await invocarBackendSis('obtenerDatosSistema', payloadSesion);
            if (Array.isArray(dataSys?.departamentos) && dataSys.departamentos.length > 0) {
                window._catDepartamentos = dataSys.departamentos;
            }
            if (Array.isArray(dataSys?.puestos) && dataSys.puestos.length > 0) {
                window._catPuestos = dataSys.puestos;
            }
            if (Array.isArray(dataSys?.regionales) && dataSys.regionales.length > 0) {
                window._catRegs = dataSys.regionales;
            }
            if (Array.isArray(dataSys?.campos) && dataSys.campos.length > 0) {
                window._catCentros = dataSys.campos;
            }
            if (Array.isArray(dataSys?.submodulos)) {
                window.allSubModulosData = dataSys.submodulos;
            }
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
        } else if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-stone-400 italic text-xs">No se encontraron registros para mostrar.</td></tr>`;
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
    window._esAdminGeneralGlobal = Boolean(masterCheckbox.checked);
}

function actualizarEstadoCheckboxAdminGeneral() {
    const chkAdmin = document.getElementById('chk-admin-general');
    if (!chkAdmin) return;

    const checkboxes = Array.from(document.querySelectorAll('.chk-permiso'));
    if (checkboxes.length === 0) {
        chkAdmin.checked = Boolean(window._esAdminGeneralGlobal);
        return;
    }

    const todosMarcados = checkboxes.every(chk => chk.checked);
    chkAdmin.checked = todosMarcados;
    window._esAdminGeneralGlobal = todosMarcados;
}

async function guardarMatrizPermisosSis(noEmp) {
    const empDestino = String(noEmp || '').trim();
    const btnGuardar = document.querySelector(`button[onclick*="guardarMatrizPermisosSis('${empDestino}')"]`);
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
        const depto = String(chk.getAttribute('data-depto') || '').trim();
        const submodulo = String(chk.getAttribute('data-submodulo') || '').trim();
        const tipo = String(chk.getAttribute('data-tipo') || '').trim();
        if (!depto || !submodulo || !tipo) return;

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
        numEmp: empDestino,
        SRIEmpNum: empDestino,
        noEmp: empDestino,
        permisos: permisosEstructura,
        ...(emp ? { empAutor: emp, noEmpleadoSesion: emp } : {})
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