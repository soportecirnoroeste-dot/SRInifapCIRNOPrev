const ESTATUS_CERRADOS_VENCIMIENTO_ = new Set([
        'CANCELADA',
        'RECHAZADA',
        'COMPLETADA',
        'FINALIZADA',
        'ATENDIDA'
    ]);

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

    function resolverEstatusVisual_(registro, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        const base = String(registro?.estatus || 'SOLICITADA').trim().toUpperCase();
        const fechaIso = normalizarFechaIso_(registro?.fecha);
        if (
            base !== 'VENCIDA' &&
            !ESTATUS_CERRADOS_VENCIMIENTO_.has(base) &&
            /^\d{4}-\d{2}-\d{2}$/.test(fechaIso) &&
            fechaIso < fechaSistemaIso
        ) {
            return 'VENCIDA';
        }
        return base;
    }

    function esRegistroVencido_(registro, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        return resolverEstatusVisual_(registro, fechaSistemaIso) === 'VENCIDA';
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

    function compararPorEstatusYCercania_(a, b, fechaSistemaIso = obtenerFechaSistemaIso_()) {
        const estA = resolverEstatusVisual_(a, fechaSistemaIso);
        const estB = resolverEstatusVisual_(b, fechaSistemaIso);
        const prio = (e) => (e === 'VENCIDA' ? 1 : (ESTATUS_CERRADOS_VENCIMIENTO_.has(e) ? 2 : 0));

        const pA = prio(estA);
        const pB = prio(estB);
        if (pA !== pB) return pA - pB;

        const fA = normalizarFechaIso_(a?.fecha);
        const fB = normalizarFechaIso_(b?.fecha);
        const dSis = fechaIsoADias_(fechaSistemaIso);
        const dA = fechaIsoADias_(fA);
        const dB = fechaIsoADias_(fB);

        if (pA === 0) {
            const distA = (dSis !== null && dA !== null) ? Math.abs(dA - dSis) : Number.MAX_SAFE_INTEGER;
            const distB = (dSis !== null && dB !== null) ? Math.abs(dB - dSis) : Number.MAX_SAFE_INTEGER;
            if (distA !== distB) return distA - distB;
            if (fA !== fB) return fA.localeCompare(fB);
            const hA = String(a?.horaInicio || '99:99').slice(0, 5);
            const hB = String(b?.horaInicio || '99:99').slice(0, 5);
            if (hA !== hB) return hA.localeCompare(hB);
        } else if (pA === 1) {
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