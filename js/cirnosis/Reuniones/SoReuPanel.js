(function () {
    const CLAVE_ABRIR_MODULO = 'sri_reu_abrir_modulo';
    const CLAVE_FOCO_ID = 'sri_reu_foco_id';
    const CLAVE_FOLIOS_PROGRAMADOS = 'sri_reu_folios_programados_v1';
    const LIFESIZE_PORTAL_URL = 'https://login.lifesizecloud.com/ls/login';

    function storageNs_() {
        return window.SriAislamiento || null;
    }

    function leerNs_(clave) {
        const A = storageNs_();
        if (A) return A.getItem(clave, { allowLegacyFallback: false });
        try { return sessionStorage.getItem(clave); } catch (_) { return null; }
    }

    function escribirNs_(clave, valor) {
        const A = storageNs_();
        if (A) { A.setItem(clave, valor); return; }
        try { sessionStorage.setItem(clave, String(valor ?? '')); } catch (_) { }
    }

    function borrarNs_(clave) {
        const A = storageNs_();
        if (A) { A.removeItem(clave, { removeLegacy: false }); return; }
        try { sessionStorage.removeItem(clave); } catch (_) { }
    }

    function extraerFolio(texto) {
        const match = String(texto || '').match(/#(\d+)/);
        return match ? match[1] : '';
    }

    function obtenerFolioLimpio(textoOFolio = '') {
        const val = String(textoOFolio || '').trim();
        if (!val) return '';
        return /^\d+$/.test(val) ? val : extraerFolio(val);
    }

    function leerFoliosProgramados_() {
        try {
            const raw = leerNs_(CLAVE_FOLIOS_PROGRAMADOS);
            const arr = raw ? JSON.parse(raw) : [];
            return new Set((Array.isArray(arr) ? arr : []).map(x => String(x).trim()).filter(Boolean));
        } catch (_) {
            return new Set();
        }
    }

    function guardarFoliosProgramados_(setFolios) {
        try {
            escribirNs_(CLAVE_FOLIOS_PROGRAMADOS, JSON.stringify(Array.from(setFolios)));
        } catch (_) { }
    }

    function esFolioProgramado(folio) {
        const f = obtenerFolioLimpio(folio);
        if (!f) return false;
        return leerFoliosProgramados_().has(f);
    }

    function textoEsProgramada_(texto) {
        const t = String(texto || '').toUpperCase();
        return /\bPROGRAMADA\b/.test(t) || /YA PROGRAMADA/.test(t);
    }

    function marcarFolioProgramado(folio) {
        const f = obtenerFolioLimpio(folio);
        if (!f) return;
        const set = leerFoliosProgramados_();
        set.add(f);
        guardarFoliosProgramados_(set);

        const comm = window.SriComunicacionPanel;
        comm?.marcarAvisosNormanPorCriterio?.({ folio: f, refKey: `reu_${f}` });
        window.SriNotisPanel?.marcarLeidoPorFolioOTexto?.(f, '');
        if (typeof comm?.eliminarPendientePorFolio === 'function') {
            comm.eliminarPendientePorFolio(f);
        }
    }

    function conciliarPendientesPorEstatus(listaReuniones = []) {
        if (!Array.isArray(listaReuniones) || listaReuniones.length === 0) return;
        const setProg = leerFoliosProgramados_();
        let cambio = false;

        for (const r of listaReuniones) {
            const folio = String(r?.SRISReuId ?? r?.reuId ?? r?.folio ?? r?.id ?? '').trim().replace(/^#/, '');
            if (!folio) continue;
            const est = String(r?.estatus ?? r?.SRISReuSts ?? '').trim().toUpperCase();
            if (est === 'PROGRAMADA' && !setProg.has(folio)) {
                setProg.add(folio);
                cambio = true;
            }
        }

        if (cambio) guardarFoliosProgramados_(setProg);

        const comm = window.SriComunicacionPanel;
        if (typeof comm?.eliminarPendientePorFolio === 'function') {
            for (const f of setProg) comm.eliminarPendientePorFolio(f);
        }
    }

    function prepararFoco(textoOFolio = '') {
        const folio = obtenerFolioLimpio(textoOFolio);
        escribirNs_(CLAVE_ABRIR_MODULO, '1');
        if (folio) escribirNs_(CLAVE_FOCO_ID, folio);
        else borrarNs_(CLAVE_FOCO_ID);
        return folio;
    }

    function consumirFoco() {
        const abrir = leerNs_(CLAVE_ABRIR_MODULO) === '1';
        const folio = String(leerNs_(CLAVE_FOCO_ID) || '').trim();
        borrarNs_(CLAVE_ABRIR_MODULO);
        borrarNs_(CLAVE_FOCO_ID);
        return { abrir, folio };
    }

    function irA(textoOFolio = '') {
        prepararFoco(textoOFolio);
        window.SriNotisPanel?.cerrarPanel?.();
        const esMain = window.location.pathname.toLowerCase().endsWith('/main.html');
        if (esMain && (window.location.search || window.location.hash)) {
            window.location.href = './main.html';
        } else if (esMain) {
            window.location.reload();
        } else {
            window.location.href = './main.html';
        }
    }

    function normalizarUrlLifesize(url) {
        const limpia = String(url || '').trim();
        if (!limpia) return '';
        return /^https?:\/\//i.test(limpia) ? limpia : `https://${limpia}`;
    }

    function obtenerUrlLifesize(urlSala = '') {
        return normalizarUrlLifesize(urlSala) || LIFESIZE_PORTAL_URL;
    }

    function abrirLifesize(urlSala = '', folio = '') {
        if (folio) prepararFoco(folio);
        const destino = obtenerUrlLifesize(urlSala);
        window.open(destino, '_blank', 'noopener,noreferrer');
        return destino;
    }

    async function guardarEnlaceLifesize(folio, salaUrl, extra = {}) {
        const folioLimpio = obtenerFolioLimpio(folio);
        const urlLimpia = normalizarUrlLifesize(salaUrl);
        if (!folioLimpio) return { success: false, message: 'Folio de solicitud inválido.' };
        if (!urlLimpia) return { success: false, message: 'Ingresa una URL de sala válida de Lifesize.' };
        if (!window.API || typeof window.API.reuniones !== 'function') {
            return { success: false, message: 'El cliente API.reuniones no está disponible.' };
        }
        return await window.API.reuniones({
            accion: 'GUARDAR_ENLACE',
            folio: folioLimpio,
            proveedor: 'LIFESIZE',
            salaUrl: urlLimpia,
            estadoEnlace: 'LISTA_LIFESIZE',
            ...extra
        });
    }

    function esAviso(texto) {
        const t = String(texto || '').toUpperCase();
        return (
            t.includes('[PENDIENTE_REUNION') ||
            t.includes('[ATENDIDA_REUNION') ||
            t.includes('SOLICITUD_ATENDIDA') ||
            t.includes('PROGRAMADA') ||
            t.includes('REUNIÓN #') ||
            t.includes('REUNION #')
        );
    }

    function incorporarAviso(textoAviso, { sonar = true, titulo = 'Norman • Reunión', accion = 'solicitud', refKey = '', folio = '', estatus = '' } = {}) {
        const txt = String(textoAviso || '').trim();
        if (!txt) return;

        const comm = window.SriComunicacionPanel;
        if (!comm) return;

        const folioNum = String(folio || extraerFolio(txt) || '').trim();
        const folioKey = String(refKey || (folioNum ? `reu_${folioNum}` : '')).trim();
        const estUpper = String(estatus || '').trim().toUpperCase();
        const esProgramada = estUpper === 'PROGRAMADA' || textoEsProgramada_(txt) || (folioNum && esFolioProgramado(folioNum));

        if (esProgramada && folioNum) {
            marcarFolioProgramado(folioNum);
        }

        // 1. Campanita y Norman siempre reciben el aviso (con acceso directo al folio)
        if (typeof comm.agregarMensajeIASiNoExiste === 'function') {
            comm.agregarMensajeIASiNoExiste({
                id: (esProgramada ? 'norman_reu_prog_' : 'norman_reu_') + (folioKey || Date.now()),
                folio: folioNum || undefined,
                texto: txt
            });
        }

        if (typeof comm.registrarAvisoNorman === 'function') {
            comm.registrarAvisoNorman(titulo, txt, accion, sonar, folioKey);
        }

        // 2. Pendientes: SOLO si NO está PROGRAMADA
        if (!esProgramada && typeof comm.agregarPendienteSiNoExiste === 'function') {
            comm.agregarPendienteSiNoExiste({
                refKey: folioKey ? `pend_${folioKey}` : undefined,
                folio: folioNum || undefined,
                texto: txt
            });
        }

        if (typeof comm.pulsarAlertaNorman === 'function') {
            comm.pulsarAlertaNorman(4000);
        }
    }

    function marcarLeidoPorPendiente(item) {
        if (!item) return;
        const comm = window.SriComunicacionPanel;
        const folioItem = obtenerFolioLimpio(item.folio || item.texto || '');
        const refKeyItem = String(item.refKey || (folioItem ? `reu_${folioItem}` : '')).trim();
        const textoItem = String(item.texto || '').trim();

        comm?.marcarAvisosNormanPorCriterio?.({ folio: folioItem, refKey: refKeyItem, texto: textoItem });
        window.SriNotisPanel?.marcarLeidoPorFolioOTexto?.(folioItem, textoItem);
    }

    async function descargarAdjunto(folio) {
        const folioLimpio = obtenerFolioLimpio(folio);
        if (!folioLimpio || !window.API?.reuniones) {
            irA(folioLimpio);
            return;
        }
        const emp = Number(window.API.obtenerEmpSesionActual?.() || leerNs_('session_noEmp') || 0) || 0;
        const resp = await window.API.reuniones({ accion: 'LISTAR_SOLICITANTE', empNum: emp, estatus: 'TODOS' }).catch(() => null);
        const filas = Array.isArray(resp?.data) ? resp.data : (Array.isArray(resp) ? resp : []);
        const reg = filas.find(r => String(r?.SRISReuId ?? r?.id ?? '').trim() === folioLimpio);
        const contenido = String(reg?.adjunto || reg?.SRISRDtSAdj || '').trim();
        if (!contenido) {
            irA(folioLimpio);
            return;
        }
        const blob = new Blob([contenido], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lifesize_invite_${folioLimpio}.ics`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const apiPanel = {
        LIFESIZE_PORTAL_URL,
        extraerFolio,
        obtenerFolioLimpio,
        esAviso,
        esAvisoSolReu: esAviso,
        esFolioProgramado,
        marcarFolioProgramado,
        conciliarPendientesPorEstatus,
        prepararFoco,
        prepararFocoSolicitud: prepararFoco,
        consumirFoco,
        consumirFocoSolicitud: consumirFoco,
        irA,
        irASolicitud: irA,
        normalizarUrlLifesize,
        obtenerUrlLifesize,
        abrirLifesize,
        guardarEnlaceLifesize,
        incorporarAviso,
        marcarLeidoPorPendiente,
        descargarAdjunto
    };

    window.SriSoReuPanel = apiPanel;
    window.SriNotisPanel?.registrarPanelSubmodulo?.('reuniones', apiPanel);
})();