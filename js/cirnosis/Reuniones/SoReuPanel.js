// ========================================================
// MÓDULO DEDICADO A SOLICITUDES DE REUNIÓN (SolReu)
// ========================================================
(function () {
    const CLAVE_ABRIR_MODULO = 'sri_reu_abrir_modulo';
    const CLAVE_FOCO_ID = 'sri_reu_foco_id';

    function extraerFolio(texto) {
        const match = String(texto || '').match(/#(\d+)/);
        return match ? match[1] : '';
    }

    function obtenerFolioLimpio(textoOFolio = '') {
        const val = String(textoOFolio || '').trim();
        if (!val) return '';
        return /^\d+$/.test(val) ? val : extraerFolio(val);
    }

    function prepararFocoSolicitud(textoOFolio = '') {
        const folio = obtenerFolioLimpio(textoOFolio);
        try {
            sessionStorage.setItem(CLAVE_ABRIR_MODULO, '1');
            if (folio) {
                sessionStorage.setItem(CLAVE_FOCO_ID, folio);
            } else {
                sessionStorage.removeItem(CLAVE_FOCO_ID);
            }
        } catch (e) { }
        return folio;
    }

    function consumirFocoSolicitud() {
        try {
            const abrir = sessionStorage.getItem(CLAVE_ABRIR_MODULO) === '1';
            const folio = String(sessionStorage.getItem(CLAVE_FOCO_ID) || '').trim();
            sessionStorage.removeItem(CLAVE_ABRIR_MODULO);
            sessionStorage.removeItem(CLAVE_FOCO_ID);
            return { abrir, folio };
        } catch (e) {
            return { abrir: false, folio: '' };
        }
    }

    function irASolicitud(textoOFolio = '') {
        prepararFocoSolicitud(textoOFolio);

        if (window.SriNotisPanel && typeof window.SriNotisPanel.cerrarPanel === 'function') {
            window.SriNotisPanel.cerrarPanel();
        }

        const esMain = window.location.pathname.toLowerCase().endsWith('/main.html');
        if (esMain) {
            if (window.location.search || window.location.hash) {
                window.location.href = './main.html';
            } else {
                window.location.reload();
            }
        } else {
            window.location.href = './main.html';
        }
    }

    function esAvisoSolReu(texto) {
        return String(texto || '').includes('[PENDIENTE_REUNION');
    }

    function incorporarAviso(textoAviso, { sonar = true } = {}) {
        const txt = String(textoAviso || '').trim();
        if (!txt) return;

        const comm = window.SriComunicacionPanel;
        if (!comm) return;

        const folioNum = extraerFolio(txt);
        const folioKey = folioNum ? `reu_${folioNum}` : '';

        if (typeof comm.agregarPendienteSiNoExiste === 'function') {
            comm.agregarPendienteSiNoExiste({
                refKey: folioKey || undefined,
                folio: folioNum || undefined,
                texto: txt
            });
        }

        if (typeof comm.agregarMensajeIASiNoExiste === 'function') {
            comm.agregarMensajeIASiNoExiste({
                id: 'norman_reu_' + (folioKey || Date.now()),
                folio: folioNum || undefined,
                texto: txt
            });
        }

        if (typeof comm.registrarAvisoNorman === 'function') {
            comm.registrarAvisoNorman('Norman • Nueva solicitud de reunión', txt, 'solicitud', sonar, folioKey);
        }

        if (typeof comm.pulsarAlertaNorman === 'function') {
            comm.pulsarAlertaNorman(4000);
        }
    }

    function marcarLeidoPorPendiente(item) {
        if (!item) return;
        const comm = window.SriComunicacionPanel;
        if (!comm || typeof comm.marcarAvisosNormanPorCriterio !== 'function') return;

        const folioItem = obtenerFolioLimpio(item.folio || item.texto || '');
        const refKeyItem = String(item.refKey || (folioItem ? `reu_${folioItem}` : '')).trim();
        const textoItem = String(item.texto || '').trim();

        comm.marcarAvisosNormanPorCriterio({
            folio: folioItem,
            refKey: refKeyItem,
            texto: textoItem
        });
    }

    window.SriSoReuPanel = {
        extraerFolio,
        obtenerFolioLimpio,
        prepararFocoSolicitud,
        consumirFocoSolicitud,
        irASolicitud,
        esAvisoSolReu,
        incorporarAviso,
        marcarLeidoPorPendiente
    };
})();
