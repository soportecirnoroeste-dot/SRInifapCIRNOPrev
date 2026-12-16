(function (window) {
    'use strict';

    const TIPOS_REUNION = [
        { id: 'ORDINARIA', label: 'Ordinaria / Seguimiento' },
        { id: 'EXTRAORDINARIA', label: 'Extraordinaria / Urgente' },
        { id: 'SOPORTE_SISTEMAS', label: 'Soporte / Infraestructura / Sistemas' },
        { id: 'PROYECTO', label: 'Planeación / Proyecto' }
    ];

    const MODALIDADES_REUNION = [
        { id: 'PRESENCIAL', label: 'Presencial' },
        { id: 'VIRTUAL', label: 'Virtual (Videoconferencia)' },
        { id: 'HIBRIDA', label: 'Híbrida' }
    ];

    const ESTATUS_REUNION = [
        { id: 'SOLICITADA', label: 'Solicitada' },
        { id: 'PROGRAMADA', label: 'Programada' },
        { id: 'EFECTUADA', label: 'Efectuada' },
        { id: 'CANCELADA', label: 'Cancelada' }
    ];

    function obtenerCatalogoBase_() {
        const cat = window.datosSistema || {};
        return {
            regionales: Array.isArray(cat.regionales) ? cat.regionales : [],
            campos: Array.isArray(cat.campos) ? cat.campos : [],
            departamentos: Array.isArray(cat.departamentos) ? cat.departamentos : []
        };
    }

    function filtrarCentrosPorRegional_(regId) {
        const { campos } = obtenerCatalogoBase_();
        const regStr = String(regId || '').trim();
        if (!regStr) return campos;

        const filtrados = campos.filter((c) => {
            const cReg = String(c.SRIRegId ?? c.regId ?? c.RegId ?? '').trim();
            return !cReg || cReg === regStr;
        });
        return filtrados.length > 0 ? filtrados : campos;
    }

    function resolverCamposRequeridos_(modalidad) {
        const mod = String(modalidad || 'PRESENCIAL').trim().toUpperCase();
        return {
            requiereSede: mod === 'PRESENCIAL' || mod === 'HIBRIDA',
            requiereEnlace: mod === 'VIRTUAL' || mod === 'HIBRIDA',
            etiquetaLugar: mod === 'VIRTUAL'
                ? 'Enlace / Sala virtual'
                : (mod === 'HIBRIDA' ? 'Sede / Enlace híbrido' : 'Sala / Lugar presencial')
        };
    }

    function normalizarPermisos_(permisosRaw) {
        const p = permisosRaw && typeof permisosRaw === 'object' ? permisosRaw : {};
        const nivel = Number(p.nivper ?? p.nivel ?? 0) || 0;
        const ver = p.ver === 1 || p.ver === true || nivel >= 1;
        const agregar = p.agregar === 1 || p.agregar === true || nivel >= 2 || p.poderTotal === 1;
        const editar = p.editar === 1 || p.editar === true || nivel >= 3 || p.esAdmin === 1 || p.poderTotal === 1;
        const eliminar = p.eliminar === 1 || p.eliminar === true || nivel >= 4 || p.esAdmin === 1 || p.poderTotal === 1;

        return {
            nivel,
            ver,
            agregar,
            editar,
            eliminar,
            puedeGuardar: agregar || editar
        };
    }

    function esDepartamentoSistemas_(contexto = {}) {
        const depUsuario = String(
            contexto.claveDepUsuario ||
            contexto.departamentoUsuario ||
            window.usuarioActivo?.SRIModNomC ||
            window.usuarioActivo?.departamento ||
            ''
        ).trim().toUpperCase();

        const modSub = String(contexto.claveDep || '7').trim();
        return modSub === '7' && (depUsuario === 'SIS' || depUsuario === 'SISTEMAS' || depUsuario === '7');
    }

    function esVistaSolicitante_(contexto = {}) {
        const perms = normalizarPermisos_(contexto.permisos);
        if (contexto.modoVista === 'SOLICITANTE') return true;
        if (contexto.modoVista === 'SISTEMAS') return false;
        if (perms.editar || perms.eliminar || perms.nivel >= 3) return false;
        return !esDepartamentoSistemas_(contexto);
    }

    function ordenarParticipantesAlfabetico_(lista = []) {
        return [...(lista || [])].sort((a, b) => {
            const nomA = String(a?.nombre || '').trim();
            const nomB = String(b?.nombre || '').trim();
            const cmpNom = nomA.localeCompare(nomB, 'es', { sensitivity: 'base' });
            if (cmpNom !== 0) return cmpNom;
            return (parseInt(a?.empNum, 10) || 0) - (parseInt(b?.empNum, 10) || 0);
        });
    }

    function filtrarParticipantesPorTexto_(lista = [], texto = '') {
        const q = String(texto || '').trim().toLowerCase();
        const ordenados = ordenarParticipantesAlfabetico_(lista);
        if (!q) return ordenados;

        return ordenados.filter((p) => {
            const num = String(p?.empNum || '').toLowerCase();
            const nom = String(p?.nombre || '').toLowerCase();
            const etiqueta = `${num} - ${nom}`;
            return num.includes(q) || nom.includes(q) || etiqueta.includes(q);
        });
    }

    async function obtenerParticipantesRegional_(regId, empActual = '') {
        let lista = Array.isArray(window._empleadosCache) ? window._empleadosCache : [];
        if (lista.length === 0 && window.API && typeof window.API.obtenerPersonal === 'function') {
            const resp = await window.API.obtenerPersonal({ estatus: 'ACTIVO' });
            lista = Array.isArray(resp) ? resp : (resp?.data || []);
            window._empleadosCache = lista;
        }

        const regStr = String(regId || '').trim();
        const empStr = String(empActual || '').trim();

        const mapeados = (lista || [])
            .filter((emp) => {
                const sts = String(emp.SRIEmpSts || 'ACTIVO').trim().toUpperCase();
                if (sts && sts !== 'ACTIVO') return false;
                const num = String(emp.SRIEmpNum || '').trim();
                if (!num || (empStr && num === empStr)) return false;
                if (!regStr) return true;
                const cReg = String(emp.SRIRegId ?? emp.regId ?? '').trim();
                return !cReg || cReg === regStr;
            })
            .map((emp) => ({
                empNum: String(emp.SRIEmpNum || '').trim(),
                nombre: String(emp.SRIEmpNom || emp.SRIPerNomE || '').trim(),
                regId: String(emp.SRIRegId ?? emp.regId ?? '').trim()
            }));

        return ordenarParticipantesAlfabetico_(mapeados);
    }

    window.SisReuCasc = {
        TIPOS_REUNION,
        MODALIDADES_REUNION,
        ESTATUS_REUNION,
        obtenerCatalogoBase_,
        filtrarCentrosPorRegional_,
        resolverCamposRequeridos_,
        normalizarPermisos_,
        esDepartamentoSistemas_,
        esVistaSolicitante_,
        ordenarParticipantesAlfabetico_,
        filtrarParticipantesPorTexto_,
        obtenerParticipantesRegional_
    };
})(window);
