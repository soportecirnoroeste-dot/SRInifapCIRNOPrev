// ========================================================
// MÓDULO DEDICADO A SOLICITUDES DE REUNIÓN (SolReu)
// ========================================================
(function () {
    const CLAVE_ABRIR_MODULO = 'sri_reu_abrir_modulo';
    const CLAVE_FOCO_ID = 'sri_reu_foco_id';
    const CLAVE_DEP_DESTINO = 'sri_reu_clave_dep';
    const CLAVE_MODULO_DESTINO = 'sri_reu_modulo_destino';
    const CLAVE_SUB_DESTINO = 'sri_reu_sub_destino';
    const CLAVE_MODO_VISTA = 'sri_reu_modo_vista';
    const CLAVE_TESTIGO_NAV = 'sri_testigo_nav_reu';

    function registrarTestigoNav_(paso, extra = {}) {
        const registro = {
            ts: new Date().toISOString(),
            paso,
            desdeUrl: window.location.href,
            ...extra
        };
        try {
            sessionStorage.setItem(CLAVE_TESTIGO_NAV, JSON.stringify(registro));
            localStorage.setItem(CLAVE_TESTIGO_NAV, JSON.stringify(registro));
        } catch (_) { }
        console.log('[TESTIGO_NAV_REU]', registro);
    }

    function obtenerUltimoTestigoNav() {
        try {
            const raw = sessionStorage.getItem(CLAVE_TESTIGO_NAV) || localStorage.getItem(CLAVE_TESTIGO_NAV);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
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

    function normalizarSlugDepto_(raw) {
        const limpio = String(raw || '').trim().toLowerCase();
        if (!limpio) return '';
        if (limpio === 'sis' || limpio === 'sistemas' || limpio === '7' || limpio === 'cirnosis') {
            return 'cirnosis';
        }
        if (limpio === 'rh' || limpio === 'recursos humanos' || limpio === '5' || limpio === 'cirnorh') {
            return 'cirnorh';
        }
        return limpio.replace(/\s+/g, '');
    }

    function extraerMetaSolicitud_(fuente = '', opts = {}) {
        const optObj = (opts && typeof opts === 'object') ? opts : {};

        if (fuente && typeof fuente === 'object') {
            const deptoRaw = optObj.depto || optObj.departamento || optObj.modulo || fuente.depto || fuente.departamento || fuente.modulo || '';
            const claveDepRaw = optObj.claveDep || optObj.SRIModId || fuente.claveDep || fuente.SRIModId || '';
            const subIdRaw = optObj.subId || optObj.submodulo || optObj.SModClave || fuente.subId || fuente.submodulo || fuente.SModClave || '';
            return {
                folio: obtenerFolioLimpio(optObj.folio || fuente.folio || fuente.reuId || fuente.SRISReuId || fuente.texto || ''),
                depto: normalizarSlugDepto_(deptoRaw || claveDepRaw),
                claveDep: String(claveDepRaw || '').trim(),
                subId: String(subIdRaw || '').trim()
            };
        }

        const txt = String(fuente || '');
        const mDepto = txt.match(/\b(?:depto|departamento|modulo)\s*[:=]\s*([a-z0-9_-]+)/i);
        const mClave = txt.match(/\b(?:clavedep|modid)\s*[:=]\s*([a-z0-9_-]+)/i);
        const mSub = txt.match(/\b(?:sub|submodulo)\s*[:=]\s*([a-z0-9_-]+)/i);

        const deptoRaw = optObj.depto || optObj.departamento || optObj.modulo || (mDepto ? mDepto[1] : '');
        const claveDepRaw = optObj.claveDep || optObj.SRIModId || (mClave ? mClave[1] : '');
        const subIdRaw = optObj.subId || optObj.submodulo || optObj.SModClave || (mSub ? mSub[1] : '');

        return {
            folio: obtenerFolioLimpio(optObj.folio || txt),
            depto: normalizarSlugDepto_(deptoRaw || claveDepRaw),
            claveDep: String(claveDepRaw || '').trim(),
            subId: String(subIdRaw || '').trim()
        };
    }

    function limpiarContextoNavegacionConflictivo_() {
        try {
            localStorage.removeItem('submoduloActivoId');
            localStorage.removeItem('depto_activo_actual');
            sessionStorage.removeItem('submoduloActivoId');
            sessionStorage.removeItem('depto_activo');
            sessionStorage.removeItem('seccion_activa_actual');
            Object.keys(sessionStorage).forEach((clave) => {
                if (clave.startsWith('submodulo_activo_')) {
                    sessionStorage.removeItem(clave);
                }
            });
        } catch (e) { }
    }

    function prepararFocoSolicitud(textoOFolio = '', opts = {}) {
        const meta = extraerMetaSolicitud_(textoOFolio, opts);
        const modoVista = String((opts && opts.modoVista) || 'ATENCION').trim().toUpperCase();

        limpiarContextoNavegacionConflictivo_();

        try {
            sessionStorage.setItem(CLAVE_ABRIR_MODULO, '1');
            sessionStorage.setItem(CLAVE_MODO_VISTA, modoVista);

            if (meta.folio) {
                sessionStorage.setItem(CLAVE_FOCO_ID, meta.folio);
            } else {
                sessionStorage.removeItem(CLAVE_FOCO_ID);
            }

            if (meta.claveDep) {
                sessionStorage.setItem(CLAVE_DEP_DESTINO, meta.claveDep);
            } else {
                sessionStorage.removeItem(CLAVE_DEP_DESTINO);
            }

            if (meta.depto) {
                sessionStorage.setItem(CLAVE_MODULO_DESTINO, meta.depto.toUpperCase());
                sessionStorage.setItem('depto_activo', meta.depto);
                localStorage.setItem('depto_activo_actual', meta.depto);
            } else {
                sessionStorage.removeItem(CLAVE_MODULO_DESTINO);
            }

            if (meta.subId) {
                sessionStorage.setItem(CLAVE_SUB_DESTINO, meta.subId);
            } else {
                sessionStorage.removeItem(CLAVE_SUB_DESTINO);
            }
        } catch (e) { }

        registrarTestigoNav_('prepararFocoSolicitud', {
            entrada: textoOFolio,
            opts,
            meta,
            modoVista
        });

        return meta.folio;
    }

    function consumirFocoSolicitud() {
        try {
            const abrir = sessionStorage.getItem(CLAVE_ABRIR_MODULO) === '1';
            const folio = String(sessionStorage.getItem(CLAVE_FOCO_ID) || '').trim();
            const claveDep = String(sessionStorage.getItem(CLAVE_DEP_DESTINO) || '').trim();
            const modulo = String(sessionStorage.getItem(CLAVE_MODULO_DESTINO) || '').trim();
            const subId = String(sessionStorage.getItem(CLAVE_SUB_DESTINO) || '').trim();
            const modoVista = String(sessionStorage.getItem(CLAVE_MODO_VISTA) || 'ATENCION').trim().toUpperCase();

            sessionStorage.removeItem(CLAVE_ABRIR_MODULO);
            sessionStorage.removeItem(CLAVE_FOCO_ID);
            sessionStorage.removeItem(CLAVE_DEP_DESTINO);
            sessionStorage.removeItem(CLAVE_MODULO_DESTINO);
            sessionStorage.removeItem(CLAVE_SUB_DESTINO);
            sessionStorage.removeItem(CLAVE_MODO_VISTA);

            const resultado = {
                abrir,
                folio,
                depto: normalizarSlugDepto_(modulo || claveDep),
                claveDep,
                modulo: modulo.toUpperCase(),
                subId,
                modoVista
            };

            registrarTestigoNav_('consumirFocoSolicitud', { resultado });
            return resultado;
        } catch (e) {
            return {
                abrir: false,
                folio: '',
                depto: '',
                claveDep: '',
                modulo: '',
                subId: '',
                modoVista: 'ATENCION'
            };
        }
    }

    function irASolicitud(textoOFolio = '', opts = {}) {
        const meta = extraerMetaSolicitud_(textoOFolio, opts);
        prepararFocoSolicitud(textoOFolio, { ...opts, ...meta });

        if (window.SriNotisPanel && typeof window.SriNotisPanel.cerrarPanel === 'function') {
            window.SriNotisPanel.cerrarPanel();
        }

        const params = new URLSearchParams();
        if (meta.depto) params.set('depto', meta.depto);
        if (meta.folio) params.set('reuId', meta.folio);

        const query = params.toString();
        const destino = query ? `./main.html?${query}` : './main.html';
        let destinoResuelto = destino;
        try {
            destinoResuelto = new URL(destino, window.location.href).href;
        } catch (_) { }

        registrarTestigoNav_('irASolicitud_destino', {
            entrada: textoOFolio,
            opts,
            meta,
            destino,
            destinoResuelto,
            deptoSessionDespues: sessionStorage.getItem('depto_activo'),
            subSessionDespues: sessionStorage.getItem('submoduloActivoId')
        });

        window.location.href = destino;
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
        extraerMetaSolicitud: extraerMetaSolicitud_,
        prepararFocoSolicitud,
        consumirFocoSolicitud,
        irASolicitud,
        esAvisoSolReu,
        incorporarAviso,
        marcarLeidoPorPendiente,
        obtenerUltimoTestigoNav
    };
})();