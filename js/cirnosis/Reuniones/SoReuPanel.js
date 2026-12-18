// ========================================================
// MÓDULO DEDICADO A SOLICITUDES DE REUNIÓN (SolReu)
// ========================================================
(function () {
    const CLAVE_ABRIR_MODULO = 'sri_reu_abrir_modulo';
    const CLAVE_FOCO_ID = 'sri_reu_foco_id';
    const CLAVE_DEP_DESTINO = 'sri_reu_clave_dep';
    const CLAVE_MODULO_DESTINO = 'sri_reu_modulo_destino';
    const CLAVE_MODO_VISTA = 'sri_reu_modo_vista';

    const CLAVE_DEP_SISTEMAS = '7';
    const MODULO_SISTEMAS = 'SISTEMAS';

    function extraerFolio(texto) {
        const match = String(texto || '').match(/#(\d+)/);
        return match ? match[1] : '';
    }

    function obtenerFolioLimpio(textoOFolio = '') {
        const val = String(textoOFolio || '').trim();
        if (!val) return '';
        return /^\d+$/.test(val) ? val : extraerFolio(val);
    }

    function limpiarContextoNavegacionConflictivo_() {
        try {
            localStorage.removeItem('submoduloActivoId');
            localStorage.removeItem('depto_activo_actual');
            sessionStorage.removeItem('submoduloActivoId');
            sessionStorage.removeItem('depto_activo');
            sessionStorage.removeItem('seccion_activa_actual');
        } catch (e) { }
    }

    function prepararFocoSolicitud(textoOFolio = '', opts = {}) {
        const folio = obtenerFolioLimpio(textoOFolio);
        const claveDep = String(opts.claveDep || CLAVE_DEP_SISTEMAS).trim() || CLAVE_DEP_SISTEMAS;
        const modulo = String(opts.modulo || MODULO_SISTEMAS).trim().toUpperCase() || MODULO_SISTEMAS;
        const modoVista = String(opts.modoVista || 'ATENCION').trim().toUpperCase();

        limpiarContextoNavegacionConflictivo_();

        try {
            sessionStorage.setItem(CLAVE_ABRIR_MODULO, '1');
            sessionStorage.setItem(CLAVE_DEP_DESTINO, claveDep);
            sessionStorage.setItem(CLAVE_MODULO_DESTINO, modulo);
            sessionStorage.setItem(CLAVE_MODO_VISTA, modoVista);

            // Compatibilidad con cargadores que leen departamento activo
            sessionStorage.setItem('depto_activo', claveDep);
            localStorage.setItem('depto_activo_actual', claveDep);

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
            const claveDep = String(sessionStorage.getItem(CLAVE_DEP_DESTINO) || CLAVE_DEP_SISTEMAS).trim() || CLAVE_DEP_SISTEMAS;
            const modulo = String(sessionStorage.getItem(CLAVE_MODULO_DESTINO) || MODULO_SISTEMAS).trim().toUpperCase() || MODULO_SISTEMAS;
            const modoVista = String(sessionStorage.getItem(CLAVE_MODO_VISTA) || 'ATENCION').trim().toUpperCase();

            sessionStorage.removeItem(CLAVE_ABRIR_MODULO);
            sessionStorage.removeItem(CLAVE_FOCO_ID);
            sessionStorage.removeItem(CLAVE_DEP_DESTINO);
            sessionStorage.removeItem(CLAVE_MODULO_DESTINO);
            sessionStorage.removeItem(CLAVE_MODO_VISTA);

            return { abrir, folio, claveDep, modulo, modoVista };
        } catch (e) {
            return {
                abrir: false,
                folio: '',
                claveDep: CLAVE_DEP_SISTEMAS,
                modulo: MODULO_SISTEMAS,
                modoVista: 'ATENCION'
            };
        }
    }

    function irASolicitud(textoOFolio = '', opts = {}) {
        const folio = prepararFocoSolicitud(textoOFolio, opts);
        const claveDep = String(opts.claveDep || '7').trim() || '7';

        if (window.SriNotisPanel && typeof window.SriNotisPanel.cerrarPanel === 'function') {
            window.SriNotisPanel.cerrarPanel();
        }

        const params = new URLSearchParams();
        params.set('dept', claveDep === '7' ? 'SIS' : String(opts.dept || claveDep));
        params.set('cd', claveDep);
        if (folio) params.set('folio', folio);

        window.location.href = `./main.html?${params.toString()}`;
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

function extraerMetaSolicitud_(fuente = '') {
        if (fuente && typeof fuente === 'object') {
            return {
                folio: obtenerFolioLimpio(fuente.folio || fuente.reuId || fuente.SRISReuId || fuente.texto || ''),
                depto: String(fuente.depto || fuente.departamento || fuente.modulo || '').trim(),
                claveDep: String(fuente.claveDep || fuente.SRIModId || '').trim(),
                subId: String(fuente.subId || fuente.submodulo || fuente.SModClave || '').trim()
            };
        }
        const txt = String(fuente || '');
        const mDepto = txt.match(/\b(?:depto|departamento|modulo)\s*[:=]\s*([a-z0-9_-]+)/i);
        const mClave = txt.match(/\b(?:clavedep|modid)\s*[:=]\s*([a-z0-9_-]+)/i);
        const mSub = txt.match(/\b(?:sub|submodulo)\s*[:=]\s*([a-z0-9_-]+)/i);
        return {
            folio: obtenerFolioLimpio(txt),
            depto: mDepto ? mDepto[1].trim() : '',
            claveDep: mClave ? mClave[1].trim() : '',
            subId: mSub ? mSub[1].trim() : ''
        };
    }