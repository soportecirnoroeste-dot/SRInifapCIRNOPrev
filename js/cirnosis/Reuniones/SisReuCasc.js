(function (window) {
    'use strict';

    const ESTATUS_REUNION = [
        { id: 'SOLICITADA', label: 'Solicitada' },
        { id: 'PROGRAMADA', label: 'Programada' },
        { id: 'EFECTUADA', label: 'Efectuada' },
        { id: 'CANCELADA', label: 'Cancelada' },
        { id: 'VENCIDA', label: 'Vencida' }
    ];

    const ESTATUS_CERRADOS_VENCIMIENTO_ = new Set([
        'CANCELADA',
        'RECHAZADA',
        'COMPLETADA',
        'FINALIZADA',
        'ATENDIDA',
        'EFECTUADA'
    ]);

    function obtenerCatalogoBase_() {
        const cat = window.datosSistema || {};
        return {
            regionales: Array.isArray(cat.regionales) ? cat.regionales : [],
            campos: Array.isArray(cat.campos) ? cat.campos : [],
            departamentos: Array.isArray(cat.departamentos) ? cat.departamentos : []
        };
    }

    function normalizarPermisos_(permisosRaw) {
        const p = permisosRaw && typeof permisosRaw === 'object' ? permisosRaw : {};
        const nivel = Number(p.nivper ?? p.nivPer ?? p.nivel ?? 0) || 0;
        const ver = p.ver === 1 || p.ver === true || nivel >= 1;
        const agregar = p.agregar === 1 || p.agregar === true || nivel >= 2 || p.poderTotal === 1;
        const editar = p.editar === 1 || p.editar === true || nivel >= 3 || p.esAdmin === 1 || p.poderTotal === 1;
        const eliminar = p.eliminar === 1 || p.eliminar === true || nivel >= 4 || p.esAdmin === 1 || p.poderTotal === 1;
        const lifesize = nivel > 3;

        return {
            nivel,
            ver,
            agregar,
            editar,
            eliminar,
            lifesize,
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

    function puedeResponderSolicitud_(nivelAcceso) {
        const niv = Number(nivelAcceso) || 0;
        return niv >= 3 && niv <= 5;
    }

    function puedeVerLifesize_(nivelAcceso) {
        const niv = Number(nivelAcceso) || 0;
        return niv > 3;
    }

    function obtenerFechaSistemaIso_() {
        const hoy = new Date();
        const y = hoy.getFullYear();
        const m = String(hoy.getMonth() + 1).padStart(2, '0');
        const d = String(hoy.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function normalizarFechaIso_(rawFecha) {
        const txt = String(rawFecha || '').trim();
        if (!txt) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(txt)) return txt.slice(0, 10);
        const d = new Date(txt);
        return isNaN(d.getTime()) ? txt : d.toISOString().slice(0, 10);
    }

    function obtenerFolioRegistro_(r) {
        if (!r || typeof r !== 'object') return '';
        return String(r.SRISReuId ?? r.reuId ?? r.folio ?? r.id ?? '').trim().replace(/^#/, '');
    }

    function compararFolios_(a, b) {
        const fa = obtenerFolioRegistro_(a);
        const fb = obtenerFolioRegistro_(b);
        const na = Number(fa);
        const nb = Number(fb);
        if (fa !== '' && fb !== '' && Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return fa.localeCompare(fb, 'es', { numeric: true, sensitivity: 'base' });
    }

    function fechaIsoADias_(fechaIso) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIso)) return null;
        const [y, m, d] = fechaIso.split('-').map(Number);
        return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    }

    function resolverEstatusVisual_(registro, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        const base = String(registro?.estatus || 'SOLICITADA').trim().toUpperCase();
        const fechaIso = normalizarFechaIso_(registro?.fecha);
        if (
            base !== 'VENCIDA' &&
            !ESTATUS_CERRADOS_VENCIMIENTO_.has(base) &&
            fechaIso &&
            /^\d{4}-\d{2}-\d{2}$/.test(fechaIso) &&
            fechaIso < fechaSistemaIso
        ) {
            return 'VENCIDA';
        }
        return base;
    }

    function esRegistroVencido_(registro, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        if (!registro) return false;
        return resolverEstatusVisual_(registro, fechaSistemaIso) === 'VENCIDA';
    }

    function grupoPrioridadEstatus_(estatusVisual) {
        if (estatusVisual === 'VENCIDA') return 1;
        if (ESTATUS_CERRADOS_VENCIMIENTO_.has(estatusVisual)) return 2;
        return 0;
    }

    function compararPorEstatusYCercania_(a, b, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        const estA = resolverEstatusVisual_(a, fechaSistemaIso);
        const estB = resolverEstatusVisual_(b, fechaSistemaIso);

        const prioA = grupoPrioridadEstatus_(estA);
        const prioB = grupoPrioridadEstatus_(estB);
        if (prioA !== prioB) return prioA - prioB;

        const fA = normalizarFechaIso_(a?.fecha);
        const fB = normalizarFechaIso_(b?.fecha);
        const dSis = fechaIsoADias_(fechaSistemaIso);
        const dA = fechaIsoADias_(fA);
        const dB = fechaIsoADias_(fB);

        if (prioA === 0) {
            const distA = (dSis !== null && dA !== null) ? Math.abs(dA - dSis) : Number.MAX_SAFE_INTEGER;
            const distB = (dSis !== null && dB !== null) ? Math.abs(dB - dSis) : Number.MAX_SAFE_INTEGER;
            if (distA !== distB) return distA - distB;
            if (fA !== fB) return fA.localeCompare(fB);

            const hA = String(a?.horaInicio || '99:99').slice(0, 5);
            const hB = String(b?.horaInicio || '99:99').slice(0, 5);
            if (hA !== hB) return hA.localeCompare(hB);
        } else if (prioA === 1) {
            if (fA !== fB) return fB.localeCompare(fA);
        } else {
            const distA = (dSis !== null && dA !== null) ? Math.abs(dA - dSis) : Number.MAX_SAFE_INTEGER;
            const distB = (dSis !== null && dB !== null) ? Math.abs(dB - dSis) : Number.MAX_SAFE_INTEGER;
            if (distA !== distB) return distA - distB;
            if (fA !== fB) return fB.localeCompare(fA);
        }

        if (estA !== estB) return estA.localeCompare(estB, 'es');
        return compararFolios_(a, b);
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
        ESTATUS_REUNION,
        obtenerCatalogoBase_,
        normalizarPermisos_,
        esDepartamentoSistemas_,
        puedeResponderSolicitud_,
        puedeVerLifesize_,
        obtenerFechaSistemaIso_,
        normalizarFechaIso_,
        obtenerFolioRegistro_,
        compararFolios_,
        resolverEstatusVisual_,
        esRegistroVencido_,
        compararPorEstatusYCercania_,
        ordenarParticipantesAlfabetico_,
        filtrarParticipantesPorTexto_,
        obtenerParticipantesRegional_
    };
})(window);


