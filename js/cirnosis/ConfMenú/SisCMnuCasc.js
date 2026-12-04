// js/cirnosis/ConfMenu/SisCMnuCasc.js
(function () {
    function obtenerDepartamentosDisponibles_() {
        const fuentes = [
            window.allModulosData,
            window.datosSistema && window.datosSistema.departamentos,
            window.SistemaGlobal && window.SistemaGlobal.datos && window.SistemaGlobal.datos.departamentos
        ];
        for (const lista of fuentes) {
            if (Array.isArray(lista) && lista.length > 0) return lista;
        }
        return [];
    }

    window.SisCMnuCasc = {
        normalizarClave(val) {
            return String(val ?? '').trim();
        },

        poblarSelectDepartamentos(selectId = 'select-menu-depto', valorSeleccionado = '') {
            const sel = document.getElementById(selectId);
            if (!sel) return;

            const deps = obtenerDepartamentosDisponibles_();
            const opcionesHtml = deps.map((d) => {
                const idDep = String(d.SRIModId ?? d.srimodid ?? d.claveDep ?? d.id ?? '').trim();
                const claveCorta = String(d.SRIModNomC ?? d.srimodnomc ?? d.nomCorDep ?? '').trim();
                const nombre = String(d.SRIModNom ?? d.nomDep ?? d.nombre ?? claveCorta ?? idDep).trim();
                const val = idDep || claveCorta;
                return `<option value="${val}">${nombre}${claveCorta ? ` (${claveCorta})` : ''}</option>`;
            }).join('');

            sel.innerHTML = `<option value="" disabled selected>Seleccione un departamento...</option>${opcionesHtml}`;
            if (valorSeleccionado) {
                sel.value = String(valorSeleccionado).trim();
            }
        }
    };
})();