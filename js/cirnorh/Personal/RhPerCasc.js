// ==========================================
// CASCADA DE SELECTORES Y UTILIDADES COMPARTIDAS
// ==========================================

function poblarSelectoresCascada(regSeleccionada = '', centroSeleccionado = '', sitioSeleccionado = '', deptoSeleccionado = '') {
    const selectReg = document.getElementById('select-SRIRegId');
    const selectCentro = document.getElementById('select-SRICenId');
    const selectSitio = document.getElementById('select-SRISitId');
    const selectDepto = document.getElementById('select-SRIModNomC');

    if (!selectReg || !selectCentro || !selectSitio) return;

    // 1. Llenar Regiones
    const regsArray = Array.isArray(window._catRegs) ? window._catRegs : [];
    selectReg.innerHTML = '<option value="" disabled selected>Seleccione una región...</option>' +
        regsArray.map(r => {
            const idR = String(r.SRIRegId || r.claveReg || '').trim();
            const nomR = String(r.SRIRegNom || r.regional || '').trim();
            return `<option value="${idR}">${idR} - ${nomR}</option>`;
        }).join('');

    // 2. Llenar Departamentos usando el nombre corto como valor (SRIModNomC)
    if (selectDepto) {
        const deptosArray = Array.isArray(window._catDepartamentos) ? window._catDepartamentos : [];
        selectDepto.innerHTML = '<option value="" disabled selected>Seleccione un departamento...</option>' +
            deptosArray.map(d => {
                const claveCorta = String(d.SRIModNomC || d.claveDep || d.id || '').trim();
                const nombreLargo = String(d.SRIModNom || d.SRIDepDesc || d.nombre || claveCorta).trim();
                return `<option value="${claveCorta}">${nombreLargo}</option>`;
            }).join('');

        if (deptoSeleccionado) {
            const deptoLimpio = String(deptoSeleccionado).trim();
            const matchDep = deptosArray.find(d =>
                String(d.SRIModNomC || '').trim().toLowerCase() === deptoLimpio.toLowerCase() ||
                String(d.SRIModNom || '').trim().toLowerCase() === deptoLimpio.toLowerCase()
            );
            if (matchDep && matchDep.SRIModNomC) {
                selectDepto.value = String(matchDep.SRIModNomC).trim();
            } else {
                selectDepto.value = deptoLimpio;
            }
        }
    }

    // 3. Evaluar región seleccionada para activar cascada de centros/sitios
    if (regSeleccionada) {
        const regLimpia = typeof extraerClave === 'function'
            ? extraerClave(regSeleccionada)
            : String(regSeleccionada).trim();
        selectReg.value = regLimpia;

        if (typeof window.filtrarCentrosPorRegion === 'function') {
            window.filtrarCentrosPorRegion(
                String(centroSeleccionado || '').trim(),
                String(sitioSeleccionado || '').trim()
            );
        }
    } else {
        selectCentro.innerHTML = '<option value="" disabled selected>Seleccione un centro...</option>';
        selectSitio.innerHTML = '<option value="" disabled selected>Seleccione un sitio...</option>';
    }
}