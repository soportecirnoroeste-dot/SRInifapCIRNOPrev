// js/cirnorh/personal_form.js

async function mostrarFormularioNuevoPersonal() {
    const formContainer = document.getElementById('contenedor-formulario-personal');
    const gestionContainer = document.getElementById('contenedor-gestion-personal');
    const listadoContainer = document.getElementById('contenedor-listado-personal');
    const form = document.getElementById('form-nuevo-personal');
    const titulo = document.getElementById('titulo-formulario');
    const inputNumEmp = document.getElementById('input-SRIPerNumE');

    if (formContainer && form) {
        form.reset();
        if (!window._catRegs || window._catRegs.length === 0) {
            await cargarCatalogosSheets(true);
        }

        if (typeof poblarSelectoresCascada === 'function') {
            poblarSelectoresCascada('', '', '');
        }

        if (inputNumEmp) inputNumEmp.removeAttribute('readonly');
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

    // Recorremos todas las opciones del select buscando coincidencias por value o por texto visible
    for (let option of selectElement.options) {
        const valOpt = String(option.value || '').trim().toLowerCase();
        const txtOpt = String(option.text || '').trim().toLowerCase();

        // Comparamos si el valor buscado coincide con el value, o si el texto incluye el valor buscado (o al revés)
        if (valOpt === valorBuscadoStr || txtOpt === valorBuscadoStr || txtOpt.includes(valorBuscadoStr) || valorBuscadoStr.includes(valOpt)) {
            selectElement.value = option.value;
            selectElement.dispatchEvent(new Event('change'));
            encontrado = true;
            break;
        }
    }

    // PLAN DE RESPALDO PARA DEPARTAMENTOS: Si viene el nombre largo y no hizo match, buscamos en el catálogo global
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
    if (!window._empleadosCache || window._empleadosCache.length === 0) {
        try {
            const usuarioActivo = obtenerUsuarioSesion();
            const params = {
                usuario: usuarioActivo.SRIPerNumE || '',
                SRIRegId: usuarioActivo.SRIRegId || '',
                SRICenId: usuarioActivo.SRICenId || ''
            };
            const data = await callAppsScript('obtenerPersonalSQL', params);
            window._empleadosCache = data || [];
        } catch (error) {
            console.error("❌ Error al recuperar empleados:", error);
        }
    }

    const busqueda = String(numEmpParam || '').trim();
    let emp = window._empleadosCache.find(e => String(e.SRIPerNumE || '').trim() === busqueda);

    if (!emp) {
        mostrarAlertaSistema("No se pudieron cargar los datos del empleado.");
        return;
    }

    // 1. Forzar la carga y renderizado de catálogos para asegurar que existan opciones en los selects
    await cargarCatalogosSheets(true);

    const form = document.getElementById('form-nuevo-personal');
    const formContainer = document.getElementById('contenedor-formulario-personal');
    const gestionContainer = document.getElementById('contenedor-gestion-personal');
    const listadoContainer = document.getElementById('contenedor-listado-personal');
    const titulo = document.getElementById('titulo-formulario');
    const inputNumEmp = document.getElementById('input-SRIPerNumE');

    if (formContainer && form) {
        const regVal = extraerClave(emp.SRIRegId);
        const centroVal = extraerClave(emp.SRICenId);
        let rawSit = extraerClave(emp.SRISitId);
        const sitVal = (!rawSit || rawSit === '0' || String(rawSit).trim().toUpperCase() === 'N/A') ? 'N/A' : rawSit;
        
        const depVal = String(emp.SRIModNomC || '').trim();
        const ptoVal = String(emp.SRIPtoId || '').trim();

        if (typeof poblarSelectoresCascada === 'function') {
            poblarSelectoresCascada(regVal, centroVal, sitVal, depVal);
        }

        form.elements['SRIPerNumE'].value = limpiarValor(emp.SRIPerNumE);
        if (inputNumEmp) inputNumEmp.setAttribute('readonly', true);

        form.elements['SRIPerNomE'].value = limpiarValor(emp.SRIPerNomE);
        form.elements['SRIPerNExt'].value = limpiarValor(emp.SRIPerNExt);
        form.elements['SRIPerNCel'].value = limpiarValor(emp.SRIPerNCel);
        form.elements['SRIPerEsco'].value = limpiarValor(emp.SRIPerEsco);
        form.elements['SRIPerDir'].value = limpiarValor(emp.SRIPerDir);
        form.elements['SRIPerCP'].value = limpiarValor(emp.SRIPerCP);
        form.elements['SRIPerEml'].value = limpiarValor(emp.SRIPerEml);
        form.elements['SRIPerRFC'].value = limpiarValor(emp.SRIPerRFC);
        form.elements['SRIPerCd'].value = limpiarValor(emp.SRIPerCd);
        form.elements['SRIPerEdo'].value = limpiarValor(emp.SRIPerEdo);

        // 2. Asignación directa y segura para Puesto y Departamento con un tiempo prudente
        setTimeout(() => {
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
        }, 150);

        if (titulo) {
            titulo.innerHTML = `Editando empleado: <span class="text-[#249444]">${limpiarValor(emp.SRIPerNomE)}</span>`;
        }

        formContainer.classList.remove('hidden');
        if (gestionContainer) gestionContainer.classList.add('hidden');
        if (listadoContainer) listadoContainer.classList.add('hidden');
    }
}

async function guardarOActualizarPersonal(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    let datosEmpleado = Object.fromEntries(formData.entries());

    if (!datosEmpleado.SRISitId || String(datosEmpleado.SRISitId).trim() === '') {
        datosEmpleado.SRISitId = '0';
    }

    // 🟢 TRADUCTOR DE RESPALDO: Garantizamos que en SRIModNomC viaje SIEMPRE el nombre corto
    if (datosEmpleado.SRIModNomC && window._catDepartamentos) {
        const valActual = String(datosEmpleado.SRIModNomC).trim().toLowerCase();

        // Buscamos el departamento coincidente en el catálogo
        const deptoEncontrado = window._catDepartamentos.find(d =>
            String(d.SRIModNomC || '').trim().toLowerCase() === valActual ||
            String(d.SRIModNom || '').trim().toLowerCase() === valActual
        );

        if (deptoEncontrado && deptoEncontrado.SRIModNomC) {
            datosEmpleado.SRIModNomC = String(deptoEncontrado.SRIModNomC).trim();
        }
    }

    const existe = window._empleadosCache.some(e => String(e.SRIPerNumE).trim() === String(datosEmpleado.SRIPerNumE).trim());
    const actionName = existe ? 'actualizarPersonal' : 'guardarPersonal';
    const btnSubmit = form.querySelector('button[type="submit"]');

    if (btnSubmit) btnSubmit.disabled = true;

    try {
        const res = await callAppsScript(actionName, datosEmpleado);
        mostrarAlertaSistema(res.message || "Guardado exitoso");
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