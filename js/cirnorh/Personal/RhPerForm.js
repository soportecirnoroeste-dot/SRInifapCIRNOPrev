// js/cirnorh/personal_form.js

function configurarEstadoCamposFichaPersonal_(form, editable, esEdicion = false) {
    if (!form) return;
    form.dataset.soloLectura = editable ? 'false' : 'true';

    form.querySelectorAll('input, select, textarea').forEach(el => {
        el.disabled = !editable;
    });

    const inputNumEmp = document.getElementById('input-SRIPerNumE');
    if (inputNumEmp) {
        if (esEdicion) {
            inputNumEmp.setAttribute('readonly', true);
        } else {
            inputNumEmp.removeAttribute('readonly');
        }
    }

    const btnGuardar = document.getElementById('btn-guardar-personal') || form.querySelector('button[type="submit"]');
    if (btnGuardar) {
        btnGuardar.classList.toggle('hidden', !editable);
        btnGuardar.disabled = !editable;
    }
}

async function mostrarFormularioNuevoPersonal() {
    const perm = typeof obtenerPermisoSubmoduloRhPersonal_ === 'function'
        ? obtenerPermisoSubmoduloRhPersonal_()
        : { agregar: true };
    if (!perm.agregar) {
        mostrarAlertaSistema("No tienes permiso para dar de alta nuevo personal.");
        return;
    }

    const formContainer = document.getElementById('contenedor-formulario-personal');
    const gestionContainer = document.getElementById('contenedor-gestion-personal');
    const listadoContainer = document.getElementById('contenedor-listado-personal');
    const form = document.getElementById('form-nuevo-personal');
    const titulo = document.getElementById('titulo-formulario');

    if (formContainer && form) {
        form.reset();
        delete form.dataset.modoEdicion;
        configurarEstadoCamposFichaPersonal_(form, true, false);

        if (!window._catRegs || window._catRegs.length === 0) {
            await cargarCatalogosSheets(false);
        } else {
            pintarSelectsCatalogos();
        }

        const usr = typeof obtenerUsuarioSesion === 'function' ? obtenerUsuarioSesion() : {};
        const regSesion = String(usr.SRIRegId || '').trim();

        if (typeof poblarSelectoresCascada === 'function') {
            poblarSelectoresCascada(regSesion, '', '', '');
        }

        if (titulo) titulo.innerHTML = `Capturar Nuevo Empleado`;

        formContainer.classList.remove('hidden');
        if (gestionContainer) gestionContainer.classList.add('hidden');
        if (listadoContainer) listadoContainer.classList.add('hidden');
        formContainer.scrollIntoView({ behavior: 'smooth' });
    }
}

function seleccionarOpcionFlexible(selectElement, valorBuscado) {
    if (!selectElement || !valorBuscado) return;
    const valorBuscadoStr = String(valorBuscado).trim().toLowerCase();

    let encontrado = false;

    for (let option of selectElement.options) {
        const valOpt = String(option.value || '').trim().toLowerCase();
        const txtOpt = String(option.text || '').trim().toLowerCase();

        if (valOpt === valorBuscadoStr || txtOpt === valorBuscadoStr || txtOpt.includes(valorBuscadoStr) || valorBuscadoStr.includes(valOpt)) {
            selectElement.value = option.value;
            selectElement.dispatchEvent(new Event('change'));
            encontrado = true;
            break;
        }
    }

    if (!encontrado && selectElement.id === 'select-SRIModNomC' && window._catDepartamentos) {
        const depMatch = window._catDepartamentos.find(d =>
            String(d.SRIModNom || '').trim().toLowerCase() === valorBuscadoStr ||
            String(d.SRIModNomC || '').trim().toLowerCase() === valorBuscadoStr
        );
        if (depMatch && depMatch.SRIModNomC) {
            selectElement.value = String(depMatch.SRIModNomC).trim();
            selectElement.dispatchEvent(new Event('change'));
        }
    }
}

async function seleccionarEmpleadoParaEditar(numEmpParam) {
    const perm = typeof obtenerPermisoSubmoduloRhPersonal_ === 'function'
        ? obtenerPermisoSubmoduloRhPersonal_()
        : { ver: true, editar: true, nivper: 5 };

    const puedeVer = Boolean(perm.ver || perm.editar || perm.esAdmin || perm.poderTotal || Number(perm.nivper || 0) >= 1);
    if (!puedeVer) {
        mostrarAlertaSistema("No tienes permiso para consultar datos de personal.");
        return;
    }

    const puedeEditarFicha = Boolean(perm.editar || perm.esAdmin || perm.poderTotal || Number(perm.nivper || 0) >= 3);

    if (!window._empleadosCache || window._empleadosCache.length === 0) {
        try {
            if (!window.API || typeof window.API.obtenerPersonal !== 'function') {
                throw new Error("window.API.obtenerPersonal no está disponible.");
            }
            const usuarioActivo = obtenerUsuarioSesion();
            const empSesion = String(usuarioActivo.SRIEmpNum || usuarioActivo.SRIPerNumE || '').trim();
            const params = {
                estatus: 'TODOS',
                ...(empSesion ? { usuario: empSesion, empAutor: empSesion, noEmpleadoSesion: empSesion } : {})
            };
            const lista = await window.API.obtenerPersonal(params);
            window._empleadosCache = Array.isArray(lista) ? lista : [];
        } catch (error) {
            console.error("❌ Error al recuperar empleados:", error);
        }
    }

    const busqueda = String(numEmpParam || '').trim();
    const emp = (window._empleadosCache || []).find(e =>
        String(e.SRIEmpNum || e.SRIPerNumE || '').trim() === busqueda
    );

    if (!emp) {
        mostrarAlertaSistema("No se pudieron cargar los datos del empleado.");
        return;
    }

    if (!window._catRegs || window._catRegs.length === 0) {
        await cargarCatalogosSheets(false);
    } else {
        pintarSelectsCatalogos();
    }

    const form = document.getElementById('form-nuevo-personal');
    const formContainer = document.getElementById('contenedor-formulario-personal');
    const gestionContainer = document.getElementById('contenedor-gestion-personal');
    const listadoContainer = document.getElementById('contenedor-listado-personal');
    const titulo = document.getElementById('titulo-formulario');

    if (formContainer && form) {
        form.reset();
        form.dataset.modoEdicion = "true";

        const regVal = extraerClave(emp.SRIRegId);
        const centroVal = extraerClave(emp.SRICenId);
        let rawSit = extraerClave(emp.SRISitId);
        const sitVal = (!rawSit || rawSit === '0' || String(rawSit).trim().toUpperCase() === 'N/A') ? 'N/A' : rawSit;

        const depVal = String(emp.SRIModNomC || '').trim();
        const ptoVal = String(emp.SRIPtoId || '').trim();
        const empNumReal = emp.SRIEmpNum || emp.SRIPerNumE || busqueda;
        const empNomReal = emp.SRIEmpNom || emp.SRIPerNomE || '';

        if (typeof poblarSelectoresCascada === 'function') {
            poblarSelectoresCascada(regVal, centroVal, sitVal, depVal);
        }

        form.elements['SRIPerNumE'].value = limpiarValor(empNumReal);
        form.elements['SRIPerNomE'].value = limpiarValor(empNomReal);
        form.elements['SRIPerNExt'].value = limpiarValor(emp.SRIEmpNExt || emp.SRIPerNExt);
        form.elements['SRIPerNCel'].value = limpiarValor(emp.SRIEmpNCel || emp.SRIPerNCel);
        form.elements['SRIPerEsco'].value = limpiarValor(emp.SRIEmpEsco || emp.SRIPerEsco);
        form.elements['SRIPerDir'].value = limpiarValor(emp.SRIEmpDir || emp.SRIPerDir);
        form.elements['SRIPerCP'].value = limpiarValor(emp.SRIEmpCP || emp.SRIPerCP);
        form.elements['SRIPerEml'].value = limpiarValor(emp.SRIEmpEml || emp.SRIPerEml);
        form.elements['SRIPerRFC'].value = limpiarValor(emp.SRIEmpRFC || emp.SRIPerRFC);
        form.elements['SRIPerCd'].value = limpiarValor(emp.SRIPerCd || emp.SRIEmpCd);
        form.elements['SRIPerEdo'].value = limpiarValor(emp.SRIPerEdo || emp.SRIPerEdo);

        const selPto = document.getElementById('select-SRIPtoId');
        if (selPto && ptoVal) {
            selPto.value = ptoVal;
            if (selPto.value !== ptoVal) {
                seleccionarOpcionFlexible(selPto, ptoVal);
            }
        }

        const selDep = document.getElementById('select-SRIModNomC');
        if (selDep && depVal) {
            const matchDep = window._catDepartamentos?.find(d =>
                String(d.SRIModNomC || '').trim().toLowerCase() === depVal.toLowerCase() ||
                String(d.SRIModNom || '').trim().toLowerCase() === depVal.toLowerCase()
            );
            if (matchDep && matchDep.SRIModNomC) {
                selDep.value = String(matchDep.SRIModNomC).trim();
            } else {
                selDep.value = depVal;
            }
        }

        const prefijoTitulo = puedeEditarFicha ? 'Editando empleado' : 'Detalle de empleado';
        if (titulo) {
            titulo.innerHTML = `${prefijoTitulo}: <span class="text-[#249444]">${limpiarValor(empNomReal)}</span>`;
        }

        configurarEstadoCamposFichaPersonal_(form, puedeEditarFicha, true);

        formContainer.classList.remove('hidden');
        if (gestionContainer) gestionContainer.classList.add('hidden');
        if (listadoContainer) listadoContainer.classList.add('hidden');
    }
}

async function guardarOActualizarPersonal(event) {
    event.preventDefault();
    const form = event.target;
    if (form.dataset.soloLectura === 'true') {
        mostrarAlertaSistema("Tu nivel de permiso solo permite consultar esta ficha.");
        return;
    }

    const formData = new FormData(form);
    let datosEmpleado = Object.fromEntries(formData.entries());

    if (!datosEmpleado.SRIEmpNum && datosEmpleado.SRIPerNumE) {
        datosEmpleado.SRIEmpNum = datosEmpleado.SRIPerNumE;
    }
    if (!datosEmpleado.SRIEmpNom && datosEmpleado.SRIPerNomE) {
        datosEmpleado.SRIEmpNom = datosEmpleado.SRIPerNomE;
    }

    if (!datosEmpleado.SRISitId || String(datosEmpleado.SRISitId).trim() === '') {
        datosEmpleado.SRISitId = '0';
    }

    if (datosEmpleado.SRIModNomC && window._catDepartamentos) {
        const valActual = String(datosEmpleado.SRIModNomC).trim().toLowerCase();

        const deptoEncontrado = window._catDepartamentos.find(d =>
            String(d.SRIModNomC || '').trim().toLowerCase() === valActual ||
            String(d.SRIModNom || '').trim().toLowerCase() === valActual
        );

        if (deptoEncontrado && deptoEncontrado.SRIModNomC) {
            datosEmpleado.SRIModNomC = String(deptoEncontrado.SRIModNomC).trim();
        }
    }

    const numEmpObjetivo = String(datosEmpleado.SRIEmpNum || datosEmpleado.SRIPerNumE || '').trim();
    const esModoEdicion = form.dataset.modoEdicion === "true" || (window._empleadosCache || []).some(
        e => String(e.SRIEmpNum || e.SRIPerNumE || '').trim() === numEmpObjetivo
    );

    const perm = typeof obtenerPermisoSubmoduloRhPersonal_ === 'function'
        ? obtenerPermisoSubmoduloRhPersonal_()
        : { agregar: true, editar: true };
    if (esModoEdicion && !perm.editar) {
        mostrarAlertaSistema("No tienes permiso para actualizar empleados.");
        return;
    }
    if (!esModoEdicion && !perm.agregar) {
        mostrarAlertaSistema("No tienes permiso para registrar nuevo personal.");
        return;
    }

    const usr = typeof obtenerUsuarioSesion === 'function' ? obtenerUsuarioSesion() : {};
    const empSesion = String(usr.SRIEmpNum || usr.SRIPerNumE || '').trim();
    if (empSesion) {
        datosEmpleado.empAutor = empSesion;
        datosEmpleado.noEmpleadoSesion = empSesion;
    }

    const btnSubmit = form.querySelector('button[type="submit"]');
    if (btnSubmit) btnSubmit.disabled = true;

    try {
        if (!window.API) {
            throw new Error("El objeto global window.API no está disponible.");
        }

        const res = esModoEdicion
            ? await window.API.actualizarPersonal(datosEmpleado)
            : await window.API.guardarPersonal(datosEmpleado);

        if (!res || res.success === false) {
            mostrarAlertaSistema(res?.message || "No se pudo guardar el registro.");
            return;
        }
        mostrarAlertaSistema(res?.message || "Guardado exitoso");
        cancelarEdicionPersonal();
        cargarDatosGenerales(true);
    } catch (e) {
        console.error("Error al guardar:", e);
        mostrarAlertaSistema("Error de conexión al guardar.");
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
    }
}

function limpiarValor(val) {
    return (!val || val === 0 || val === '0' || String(val).trim() === '') ? '' : val;
}