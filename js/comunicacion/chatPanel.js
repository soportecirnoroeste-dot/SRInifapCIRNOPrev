// ========================================================
// CENTRO DE COMUNICACIÓN, PRESENCIA Y BURBUJAS DE CHAT
// ========================================================
(function () {
    const POLL_INTERVAL_MS = 5000;
    const POLL_BURBUJA_ABIERTA_MS = 3000;
    const COOLDOWN_RATE_LIMIT_MS = 10000;
    const COOLDOWN_UNAUTHORIZED_MS = 60000;
    const PROTECCION_ESTADO_MS = 3000;
    const CACHE_RESUMEN_TTL_MS = 120000;
    const SECRETARIA_IMG_SRC = './IA_SRI.png';
    const STORAGE_CHATS_ABIERTOS = 'sri_chats_abiertos_v1';
    const STORAGE_PENDIENTES_PREFIX = 'sri_pendientes_trabajar_';
    const STORAGE_RESUMEN_PREFIX = 'sri_resumen_chat_v1_';
    const STORAGE_HIST_PREFIX = 'sri_hist_chat_v1_';
    const STORAGE_CHAT_IDS_PREFIX = 'sri_chat_ids_v1_';
    const STORAGE_AVISOS_NORMAN_PREFIX = 'sri_avisos_norman_v1_';
    const FLAG_PRESENCIA_DIRTY = 'sri_presencia_dirty_v1';

    const ESTADOS_DIA = {
        DISPONIBLE: {
            label: 'Disponible',
            dotClass: 'bg-emerald-500',
            borderClass: 'border-emerald-500',
            textClass: 'text-emerald-700',
            ringClass: 'ring-4 ring-emerald-400/40',
            badgeClass: 'bg-emerald-600 text-white',
            glowColor: 'rgba(16, 185, 129, 0.65)',
            glowSoft: 'rgba(16, 185, 129, 0.22)'
        },
        OCUPADO: {
            label: 'Ocupado',
            dotClass: 'bg-amber-400',
            borderClass: 'border-amber-500',
            textClass: 'text-amber-700',
            ringClass: 'ring-4 ring-amber-400/40',
            badgeClass: 'bg-amber-500 text-white',
            glowColor: 'rgba(245, 158, 11, 0.72)',
            glowSoft: 'rgba(245, 158, 11, 0.24)'
        },
        NO_DISPONIBLE: {
            label: 'No disponible',
            dotClass: 'bg-rose-500',
            borderClass: 'border-rose-500',
            textClass: 'text-rose-700',
            ringClass: 'ring-4 ring-rose-400/40',
            badgeClass: 'bg-rose-600 text-white',
            glowColor: 'rgba(244, 63, 94, 0.68)',
            glowSoft: 'rgba(244, 63, 94, 0.22)'
        }
    };

    const ESTADO_DESCONECTADO = {
        label: 'Desconectado',
        borderClass: 'border-stone-300',
        textClass: 'text-stone-600',
        ringClass: 'ring-2 ring-stone-300/40',
        badgeClass: 'bg-stone-600 text-white',
        glowColor: 'rgba(148, 163, 184, 0.45)',
        glowSoft: 'rgba(148, 163, 184, 0.14)'
    };

    const estado = {
        esIndex: false,
        tabActiva: 'chat',
        asistenteAbierto: false,
        hintAsistenteVisible: true,
        miEstado: 'DISPONIBLE',
        miDetalle: '',
        detalleEditando: false,
        ultimoCambioLocalTs: 0,
        bloqueadoHastaTs: 0,
        sesionNoAutorizada: false,
        estadoPendienteCola: null,
        contactos: [],
        conectados: [],
        noConectados: [],
        avisosNorman: [],
        pendientes: [],
        mensajesIA: [],
        chatIdIA: null,
        chatIdsPorEmp: {},
        precargandoEmp: new Set(),
        contadores: { chat: 0, asistente: 0, notificaciones: 0 },
        chatsAbiertos: [],
        burbujaActivaEmp: null,
        mensajesBurbuja: [],
        noLeidosPorContactoPrev: null,
        ultimoMensajeEntrantePorEmp: {},
        idsActivosPrevios: null,
        firmaCentroPrevio: '',
        ultimoEmpIngresoRegistrado: '',
        ultimoFlagPresenciaVisto: '',
        cargando: false,
        cargandoDesdeTs: 0,
        enviandoBurbuja: false,
        enviandoIA: false,
        cambiandoEstado: false,
        pollTimer: null,
        pollIntervaloActualMs: 0,
        hintTimer: null,
        recordatorioGranitoTimer: null,
        alertaSecreTimer: null
    };

    let tituloBasePestana_ = '';
    let faviconOriginalHref_ = null;
    let faviconImgCache_ = null;
    let ultimoConteoPestana_ = -1;
    let ultimoAvisoConexionFirma_ = '';

    function notisPanel_() {
        return window.SriNotisPanel || null;
    }

    function desbloquearNotisYAudio_() {
        const np = notisPanel_();
        if (np && typeof np.preparar === 'function') {
            np.preparar();
        }
    }

    function reproducirSonidoNoti_() {
        const np = notisPanel_();
        if (np && typeof np.reproducirNoti === 'function') {
            return np.reproducirNoti();
        }
    }

    function reproducirSonidoDesconexion_() {
        const np = notisPanel_();
        if (np && typeof np.reproducirDesconexion === 'function') {
            return np.reproducirDesconexion();
        }
    }

    function dispararNotificacionEscritorio_(titulo, cuerpo, opts = {}) {
        const np = notisPanel_();
        if (np && typeof np.notificarEscritorio === 'function') {
            np.notificarEscritorio(titulo, cuerpo, opts);
        }
    }

    function mostrarToastNotificacion_(titulo = 'Nuevo mensaje', texto = '', { tag = 'sri-mensaje', onClick = null, sonido = 'noti' } = {}) {
        desbloquearNotisYAudio_();
        if (sonido === 'desconexion') {
            reproducirSonidoDesconexion_();
        } else {
            reproducirSonidoNoti_();
        }
        if (texto) {
            const cuerpoNoti = titulo && titulo !== 'Sistema regional interno'
                ? `${titulo}: ${texto}`
                : texto;
            dispararNotificacionEscritorio_('Sistema regional interno', cuerpoNoti, { tag, onClick });
        }
    }

    function extraerFolioReunion_(texto) {
        const match = String(texto || '').match(/#(\d+)/);
        return match ? match[1] : '';
    }

    function obtenerUrlPantallaSolicitud_(folio = '') {
        const idLimpio = String(folio || '').trim();
        const params = new URLSearchParams();
        params.set('depto', 'cirnosis');
        params.set('sub', 'reuniones');
        params.set('modulo', 'reuniones');
        if (idLimpio) params.set('reuId', idLimpio);
        return `./main.html?${params.toString()}${idLimpio ? `#reu-${idLimpio}` : '#sistemas-reuniones'}`;
    }

    function irAPantallaSolicitudReunion_(textoOFolio = '') {
        const val = String(textoOFolio || '').trim();
        const folio = /^\d+$/.test(val) ? val : extraerFolioReunion_(val);

        try {
            sessionStorage.setItem('depto_activo', 'cirnosis');
            localStorage.setItem('depto_activo_actual', 'cirnosis');
            sessionStorage.setItem('sri_reu_abrir_modulo', '1');
            if (folio) {
                sessionStorage.setItem('sri_reu_foco_id', folio);
            }
        } catch (e) { }

        const np = notisPanel_();
        if (np && typeof np.cerrarPanel === 'function') {
            np.cerrarPanel();
        }

        const destino = obtenerUrlPantallaSolicitud_(folio);
        if (window.location.pathname.toLowerCase().endsWith('/main.html')) {
            window.location.href = destino;
            window.location.reload();
        } else {
            window.location.href = destino;
        }
    }

    function esErrorRateLimit_(err) {
        const msg = String(err?.message || err || '');
        return Number(err?.status) === 429 || /demasiadas peticiones|rate limit|too many requests|429/i.test(msg);
    }

    function esRespuestaNoAutorizada_(res) {
        if (!res || typeof res !== 'object') return false;
        return Boolean(res.unauthorized) || Number(res.status) === 401 || /401|no autorizado/i.test(String(res.error || res.message || ''));
    }

    function detenerSondeoPorNoAutorizado_(ms = COOLDOWN_UNAUTHORIZED_MS) {
        estado.sesionNoAutorizada = true;
        if (estado.pollTimer) {
            clearInterval(estado.pollTimer);
            estado.pollTimer = null;
            estado.pollIntervaloActualMs = 0;
        }
        activarEnfriamientoRateLimit_(ms);
    }

    function activarEnfriamientoRateLimit_(ms = COOLDOWN_RATE_LIMIT_MS) {
        const objetivo = Date.now() + ms;
        if (objetivo > (estado.bloqueadoHastaTs || 0)) {
            estado.bloqueadoHastaTs = objetivo;
        }
    }

    function inicializarIndicadorPestana_() {
        if (!tituloBasePestana_) {
            tituloBasePestana_ = String(document.title || 'Sistema INIFAP').replace(/^\(\d+\+?\)\s*/, '').trim() || 'Sistema INIFAP';
        }
        if (faviconOriginalHref_ === null) {
            const linkIcon = document.querySelector("link[rel*='icon']");
            faviconOriginalHref_ = linkIcon ? linkIcon.href : '';
            if (faviconOriginalHref_) {
                const img = new Image();
                img.onload = () => {
                    faviconImgCache_ = img;
                    ultimoConteoPestana_ = -1;
                    actualizarIndicadorPestana_();
                };
                img.src = faviconOriginalHref_;
            }
        }
    }

    function actualizarIndicadorPestana_() {
        inicializarIndicadorPestana_();

        const chatsNoLeidos = Number(estado.contadores.chat) || 0;
        const solicitudesNorman = Number(estado.contadores.notificaciones) || 0;
        const pendientesAbiertos = (estado.pendientes || []).filter(p => !p.hecho).length;
        const totalPestana = chatsNoLeidos + solicitudesNorman + pendientesAbiertos;

        const etiqueta = totalPestana > 99 ? '99+' : String(totalPestana);
        document.title = totalPestana > 0 ? `(${etiqueta}) ${tituloBasePestana_}` : tituloBasePestana_;

        if (ultimoConteoPestana_ === totalPestana) return;
        ultimoConteoPestana_ = totalPestana;

        let linkIcon = document.querySelector("link[rel*='icon']");
        if (!linkIcon) {
            linkIcon = document.createElement('link');
            linkIcon.rel = 'icon';
            document.head.appendChild(linkIcon);
        }

        if (totalPestana <= 0) {
            if (faviconOriginalHref_) linkIcon.href = faviconOriginalHref_;
            return;
        }

        try {
            const size = 64;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            if (faviconImgCache_ && faviconImgCache_.complete && faviconImgCache_.naturalWidth > 0) {
                try {
                    ctx.drawImage(faviconImgCache_, 0, 0, size, size);
                } catch (errImg) {
                    ctx.fillStyle = '#249444';
                    ctx.beginPath();
                    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else {
                ctx.fillStyle = '#249444';
                ctx.beginPath();
                ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
                ctx.fill();
            }

            const radio = totalPestana > 9 ? 21 : 18;
            const cx = size - radio - 1;
            const cy = radio + 1;

            ctx.fillStyle = '#25D366';
            ctx.beginPath();
            ctx.arc(cx, cy, radio, 0, Math.PI * 2);
            ctx.fill();

            ctx.lineWidth = 3;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = `900 ${totalPestana > 99 ? 17 : (totalPestana > 9 ? 20 : 23)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(etiqueta, cx, cy + 1);

            linkIcon.href = canvas.toDataURL('image/png');
        } catch (e) { }
    }

    function escapHtml_(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizarEstadoDia_(val) {
        const k = String(val || 'DISPONIBLE').trim().toUpperCase();
        if (k === 'EN_JUNTA') return 'OCUPADO';
        if (k === 'AUSENTE' || k === 'INDISPUESTO') return 'NO_DISPONIBLE';
        return ESTADOS_DIA[k] ? k : 'DISPONIBLE';
    }

    function normalizarContacto_(c) {
        const item = c || {};
        const estRaw = item.estadoDia ?? item.ESTADO_DIA ?? item.estado_dia ?? 'DISPONIBLE';
        const detRaw = item.detalleEstado ?? item.DETALLE_ESTADO ?? item.detalle_estado ?? '';
        const estNorm = normalizarEstadoDia_(estRaw);
        const detLimpio = String(detRaw || '').trim();
        return {
            ...item,
            empNum: String(item.empNum ?? item.EMP_NUM ?? item.emp_num ?? '').trim(),
            chatId: item.chatId || null,
            estadoDia: estNorm,
            detalleEstado: detLimpio,
            ultimoMensaje: String(item.ultimoMensaje || '').trim(),
            ultimaFecha: String(item.ultimaFecha || '').trim(),
            ultimoMio: Boolean(item.ultimoMio)
        };
    }

    function obtenerIniciales_(nombre, empNum) {
        const limpio = String(nombre || '').trim().replace(/\s+/g, ' ');
        if (!limpio) return String(empNum || 'CH').slice(0, 2).toUpperCase();
        const partes = limpio.split(' ').filter(Boolean);
        if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
        return (partes[0][0] + partes[1][0]).toUpperCase();
    }

    function obtenerIdUsuarioActual_() {
        const emp = (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function')
            ? window.SistemaGlobal.obtenerNumeroEmpleadoActual()
            : (sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || localStorage.getItem('usuario_sesion') || '');
        return String(emp || '').trim();
    }

    function obtenerPayloadSesion_() {
        const empLimpio = obtenerIdUsuarioActual_();
        return empLimpio ? { empAutor: empLimpio, noEmpleadoSesion: empLimpio, usuario: empLimpio } : {};
    }

    function claveAvisosNorman_() {
        const mio = obtenerIdUsuarioActual_() || 'general';
        return STORAGE_AVISOS_NORMAN_PREFIX + mio;
    }

    function obtenerAvisosFormateados_() {
        return (estado.avisosNorman || []).map((a) => ({
            ...a,
            hora: formatearHoraCorta_(a.fecha)
        }));
    }

    function sincronizarAvisosConCampanita_() {
        const np = notisPanel_();
        if (np && typeof np.setAvisos === 'function') {
            np.setAvisos(obtenerAvisosFormateados_());
        }
    }

    function cargarAvisosNorman_() {
        try {
            const raw = localStorage.getItem(claveAvisosNorman_());
            const arr = raw ? JSON.parse(raw) : [];
            estado.avisosNorman = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estado.avisosNorman = [];
        }
        recalcularContadorCampanita_();
        sincronizarAvisosConCampanita_();
    }

    function guardarAvisosNorman_() {
        try {
            localStorage.setItem(claveAvisosNorman_(), JSON.stringify((estado.avisosNorman || []).slice(0, 30)));
        } catch (e) { }
        sincronizarAvisosConCampanita_();
    }

    function recalcularContadorCampanita_() {
        const noLeidosNorman = (estado.avisosNorman || []).filter(a => !a.leido).length;
        estado.contadores.notificaciones = noLeidosNorman;
    }

    function registrarAvisoNorman_(titulo, texto, accion = 'pendientes', sonar = false, refKey = '') {
        const limpioTexto = String(texto || '').trim();
        if (!limpioTexto) return;

        const folioNum = extraerFolioReunion_(limpioTexto);
        const urlSol = folioNum ? obtenerUrlPantallaSolicitud_(folioNum) : '';

        if (refKey && (estado.avisosNorman || []).some(a => a.refKey === refKey)) {
            recalcularContadorCampanita_();
            actualizarBadges_();
            sincronizarAvisosConCampanita_();
            return;
        }

        const nuevo = {
            id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
            refKey: refKey || undefined,
            folio: folioNum || undefined,
            urlSolicitud: urlSol || undefined,
            titulo: String(titulo || 'Norman').trim(),
            texto: limpioTexto,
            accion: folioNum ? 'solicitud' : accion,
            fecha: new Date().toISOString(),
            leido: false
        };
        estado.avisosNorman = [nuevo, ...(estado.avisosNorman || [])].slice(0, 30);
        guardarAvisosNorman_();
        recalcularContadorCampanita_();
        actualizarBadges_();
        if (sonar) {
            mostrarToastNotificacion_(nuevo.titulo, nuevo.texto, {
                tag: refKey || ('sri-norman-' + nuevo.id),
                sonido: 'noti',
                onClick: async () => {
                    if (folioNum || accion === 'solicitud') {
                        irAPantallaSolicitudReunion_(folioNum || limpioTexto);
                        return;
                    }
                    if (accion === 'pendientes') {
                        mostrarCentroComunicacion('pendientes');
                    }
                    await abrirAsistenteFlotante();
                }
            });
        }
    }

    function marcarAvisosNormanLeidos_() {
        estado.avisosNorman = (estado.avisosNorman || []).map(a => ({ ...a, leido: true }));
        guardarAvisosNorman_();
        recalcularContadorCampanita_();
        actualizarBadges_();
    }

    function eliminarAvisoNorman_(idOrIdx) {
        if (typeof idOrIdx === 'number' && !Number.isNaN(idOrIdx)) {
            estado.avisosNorman = (estado.avisosNorman || []).filter((_, i) => i !== idOrIdx);
        } else if (idOrIdx) {
            estado.avisosNorman = (estado.avisosNorman || []).filter(a => String(a.id) !== String(idOrIdx));
        }
        guardarAvisosNorman_();
        recalcularContadorCampanita_();
        actualizarBadges_();
    }

    function limpiarAvisosNorman_() {
        estado.avisosNorman = [];
        guardarAvisosNorman_();
        recalcularContadorCampanita_();
        actualizarBadges_();
    }

    function incorporarAvisoReunionNormanYPendientes_(textoAviso, { sonar = true } = {}) {
        const txt = String(textoAviso || '').trim();
        if (!txt) return;

        const folioNum = extraerFolioReunion_(txt);
        const folioKey = folioNum ? `reu_${folioNum}` : '';
        const urlSol = folioNum ? obtenerUrlPantallaSolicitud_(folioNum) : '';

        const yaEnPendientes = folioKey
            ? (estado.pendientes || []).some(p => p.refKey === folioKey)
            : (estado.pendientes || []).some(p => String(p.texto || '').trim() === txt);

        if (!yaEnPendientes) {
            estado.pendientes.unshift({
                id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
                refKey: folioKey || undefined,
                folio: folioNum || undefined,
                urlSolicitud: urlSol || undefined,
                texto: txt,
                hecho: false
            });
            guardarPendientes_();
            if (estado.esIndex) {
                renderizarCentro_();
            } else {
                actualizarBadges_();
            }
        }

        const yaEnIA = (estado.mensajesIA || []).some(m => String(m.texto || '').trim() === txt);
        if (!yaEnIA) {
            estado.mensajesIA = [
                ...(estado.mensajesIA || []),
                {
                    id: 'norman_reu_' + (folioKey || Date.now()),
                    chatId: obtenerChatIdVivo_('IA', null) || null,
                    canal: 'IA',
                    rol: 'ASSISTANT',
                    folio: folioNum || undefined,
                    urlSolicitud: urlSol || undefined,
                    texto: txt,
                    fecha: new Date().toISOString(),
                    esMio: false
                }
            ];
            if (estado.asistenteAbierto) {
                renderizarAsistenteFlotante_();
            }
        }

        registrarAvisoNorman_('Norman • Nueva solicitud de reunión', txt, 'solicitud', sonar, folioKey);

        establecerAlertaSecretaria_(true);
        if (estado.alertaSecreTimer) clearTimeout(estado.alertaSecreTimer);
        estado.alertaSecreTimer = setTimeout(() => establecerAlertaSecretaria_(false), 4000);
    }

    function cargarChatIdsStorage_() {
        try {
            const mio = obtenerIdUsuarioActual_() || 'anon';
            const raw = sessionStorage.getItem(STORAGE_CHAT_IDS_PREFIX + mio);
            const parsed = raw ? JSON.parse(raw) : {};
            estado.chatIdsPorEmp = parsed?.porEmp || {};
            estado.chatIdIA = parsed?.ia || null;
        } catch (e) {
            estado.chatIdsPorEmp = {};
            estado.chatIdIA = null;
        }
    }

    function guardarChatIdsStorage_() {
        try {
            const mio = obtenerIdUsuarioActual_() || 'anon';
            sessionStorage.setItem(STORAGE_CHAT_IDS_PREFIX + mio, JSON.stringify({
                porEmp: estado.chatIdsPorEmp,
                ia: estado.chatIdIA
            }));
        } catch (e) { }
    }

    function obtenerChatIdVivo_(canal, empDestino) {
        if (String(canal || '').toUpperCase() === 'IA') {
            return estado.chatIdIA || null;
        }
        const idStr = String(empDestino || '').trim();
        return estado.chatIdsPorEmp[idStr] || null;
    }

    function guardarChatIdVivo_(canal, empDestino, chatId) {
        const idNum = parseInt(chatId, 10) || 0;
        if (idNum <= 0) return;
        if (String(canal || '').toUpperCase() === 'IA') {
            estado.chatIdIA = idNum;
        } else {
            const idStr = String(empDestino || '').trim();
            if (idStr) estado.chatIdsPorEmp[idStr] = idNum;
        }
        guardarChatIdsStorage_();
    }

    function marcarPresenciaSucia_() {
        try {
            const marca = String(Date.now());
            estado.ultimoFlagPresenciaVisto = marca;
            localStorage.setItem(FLAG_PRESENCIA_DIRTY, marca);
        } catch (e) { }
    }

    function guardarResumenCache_(res) {
        try {
            const emp = obtenerIdUsuarioActual_();
            if (!emp || !res) return;
            sessionStorage.setItem(STORAGE_RESUMEN_PREFIX + emp, JSON.stringify({
                ts: Date.now(),
                miEstado: res.miEstado,
                miDetalle: res.miDetalle,
                contactos: res.contactos || [],
                conectados: res.conectados || [],
                noConectados: res.noConectados || [],
                contadores: {
                    chat: res.contadores?.chat || 0,
                    asistente: res.contadores?.asistente || 0,
                    notificaciones: estado.contadores.notificaciones || 0
                }
            }));
        } catch (e) { }
    }

    function cargarResumenCache_() {
        try {
            const emp = obtenerIdUsuarioActual_();
            if (!emp) return false;
            const raw = sessionStorage.getItem(STORAGE_RESUMEN_PREFIX + emp);
            if (!raw) return false;
            const cache = JSON.parse(raw);
            if (!cache || (Date.now() - (cache.ts || 0)) > CACHE_RESUMEN_TTL_MS) return false;

            estado.miEstado = normalizarEstadoDia_(cache.miEstado || 'DISPONIBLE');
            estado.miDetalle = estado.miEstado === 'OCUPADO' ? String(cache.miDetalle || '').trim() : '';
            estado.contactos = Array.isArray(cache.contactos) ? cache.contactos.map(normalizarContacto_) : [];
            estado.conectados = Array.isArray(cache.conectados) ? cache.conectados.map(normalizarContacto_) : [];
            estado.noConectados = Array.isArray(cache.noConectados) ? cache.noConectados.map(normalizarContacto_) : [];
            estado.contadores.chat = cache.contadores?.chat || 0;
            estado.contadores.asistente = cache.contadores?.asistente || 0;
            recalcularContadorCampanita_();
            estado.idsActivosPrevios = estado.conectados.map(c => String(c.empNum)).sort().join(',');

            estado.contactos.forEach(c => {
                if (c.chatId) guardarChatIdVivo_('HUMANO', c.empNum, c.chatId);
            });
            return true;
        } catch (e) {
            return false;
        }
    }

    function claveHistorialChat_(empDestino) {
        const mio = obtenerIdUsuarioActual_() || 'anon';
        return `${STORAGE_HIST_PREFIX}${mio}_${String(empDestino || '').trim()}`;
    }

    function cargarHistorialCache_(empDestino) {
        try {
            const raw = sessionStorage.getItem(claveHistorialChat_(empDestino));
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed?.mensajes) ? parsed.mensajes : [];
        } catch (e) {
            return [];
        }
    }

    function guardarHistorialCache_(empDestino, mensajes) {
        try {
            if (!empDestino || !Array.isArray(mensajes)) return;
            sessionStorage.setItem(claveHistorialChat_(empDestino), JSON.stringify({
                ts: Date.now(),
                mensajes: mensajes.slice(-80)
            }));
        } catch (e) { }
    }

    function firmaMensajes_(lista) {
        if (!Array.isArray(lista) || lista.length === 0) return '0';
        const ult = lista[lista.length - 1];
        return `${lista.length}::${ult.id || ''}::${ult.texto || ''}::${ult.fecha || ''}::${ult.esMio ? '1' : '0'}`;
    }

    function anexarUltimoMensajeRecibidoSiFalta_(empId, mensajesBase, contacto) {
        const lista = Array.isArray(mensajesBase) ? [...mensajesBase] : [];
        const info = contacto || resolverContactoValido_(empId);
        if (!info || !info.ultimoMensaje || info.ultimoMio) return lista;

        const textoUlt = String(info.ultimoMensaje).trim();
        const ultimoElem = lista.length > 0 ? lista[lista.length - 1] : null;
        const yaEstaAlFinal = Boolean(
            ultimoElem &&
            !ultimoElem.esMio &&
            String(ultimoElem.texto || '').trim() === textoUlt
        );

        if (!yaEstaAlFinal) {
            lista.push({
                id: 'sync_ult_' + String(empId) + '_' + String(info.ultimaFecha || textoUlt.length),
                chatId: info.chatId || obtenerChatIdVivo_('HUMANO', empId) || null,
                canal: 'HUMANO',
                rol: 'USER',
                texto: textoUlt,
                fecha: info.ultimaFecha || new Date().toISOString(),
                esMio: false
            });
        }
        return lista;
    }

    function marcarLecturaEnServidor_(empId, chatId) {
        if (estado.sesionNoAutorizada || Date.now() < (estado.bloqueadoHastaTs || 0)) return;
        const idStr = String(empId || '').trim();
        const chatNum = parseInt(chatId || obtenerChatIdVivo_('HUMANO', idStr) || 0, 10) || 0;
        if (!idStr && chatNum <= 0) return;

        llamarAccion_('marcarChatLeidoSQL', {
            canal: 'HUMANO',
            empDestino: idStr,
            chatId: chatNum
        }).then((res) => {
            if (esRespuestaNoAutorizada_(res)) detenerSondeoPorNoAutorizado_();
        }).catch((err) => {
            if (esErrorRateLimit_(err)) activarEnfriamientoRateLimit_();
        });
    }

    function cargarConversacionBurbuja_(empId) {
        const idStr = String(empId || '').trim();
        if (!idStr || estado.precargandoEmp.has(idStr)) return;
        if (estado.sesionNoAutorizada || Date.now() < (estado.bloqueadoHastaTs || 0)) return;
        estado.precargandoEmp.add(idStr);

        const chatIdActual = obtenerChatIdVivo_('HUMANO', idStr) || 0;

        llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'HUMANO',
            empDestino: idStr,
            chatId: chatIdActual
        }).then(function (res) {
            if (res && res.success) {
                estado.sesionNoAutorizada = false;
                const chatResuelto = res.chatId || chatIdActual;
                if (chatResuelto) guardarChatIdVivo_('HUMANO', idStr, chatResuelto);
                if (String(estado.burbujaActivaEmp) === idStr) {
                    marcarLecturaEnServidor_(idStr, chatResuelto);
                }
                if (Array.isArray(res.mensajes)) {
                    const servidorLista = res.mensajes;
                    const ahoraTs = Date.now();
                    const pendientesLocales = (estado.mensajesBurbuja || []).filter(function (m) {
                        if (!m || !String(m.id || '').startsWith('tmp_')) return false;
                        const tsMsg = Number(String(m.id).replace('tmp_', '')) || 0;
                        const reciente = (ahoraTs - tsMsg) < 20000;
                        const yaEnServidor = servidorLista.some(function (s) {
                            return Boolean(s.esMio) && String(s.texto || '').trim() === String(m.texto || '').trim();
                        });
                        return reciente && !yaEnServidor;
                    });

                    const listaFinal = pendientesLocales.length > 0
                        ? servidorLista.concat(pendientesLocales)
                        : servidorLista;

                    const huboCambio = firmaMensajes_(estado.mensajesBurbuja) !== firmaMensajes_(listaFinal);
                    guardarHistorialCache_(idStr, listaFinal);

                    if (String(estado.burbujaActivaEmp) === idStr && huboCambio) {
                        estado.mensajesBurbuja = listaFinal;
                        const infoB = resolverContactoValido_(idStr);
                        if (infoB) {
                            const inputActivo = document.activeElement && document.activeElement.id === 'input-texto-burbuja-sri';
                            renderizarPopoverBurbuja_(infoB, inputActivo);
                        }
                    }
                }
            } else if (esRespuestaNoAutorizada_(res)) {
                detenerSondeoPorNoAutorizado_();
            } else if (res && esErrorRateLimit_(res.message)) {
                activarEnfriamientoRateLimit_();
            }
        }).catch(function (err) {
            if (esErrorRateLimit_(err)) activarEnfriamientoRateLimit_();
        }).finally(function () {
            estado.precargandoEmp.delete(idStr);
        });
    }

    function resolverContactoValido_(empId) {
        const idStr = String(empId || '').trim();
        const mio = String(obtenerIdUsuarioActual_() || '').trim();
        if (!idStr || (mio && idStr === mio)) return null;

        const enContactos = (estado.contactos || []).find(c => String(c.empNum).trim() === idStr);
        if (enContactos) return enContactos;

        const enBurbujas = (estado.chatsAbiertos || []).find(c => String(c.empNum).trim() === idStr);
        if (enBurbujas) return enBurbujas;

        return null;
    }

    function clavePendientesUsuario_() {
        const emp = obtenerIdUsuarioActual_() || 'general';
        return STORAGE_PENDIENTES_PREFIX + emp;
    }

    function cargarPendientes_() {
        try {
            const raw = localStorage.getItem(clavePendientesUsuario_());
            const arr = raw ? JSON.parse(raw) : [];
            estado.pendientes = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estado.pendientes = [];
        }
    }

    function guardarPendientes_() {
        try {
            localStorage.setItem(clavePendientesUsuario_(), JSON.stringify(estado.pendientes));
        } catch (e) { }
    }

    function agregarPendiente_(texto) {
        const limpio = String(texto || '').trim();
        if (!limpio) return;
        const folioNum = extraerFolioReunion_(limpio);
        estado.pendientes.unshift({
            id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
            folio: folioNum || undefined,
            urlSolicitud: folioNum ? obtenerUrlPantallaSolicitud_(folioNum) : undefined,
            texto: limpio,
            hecho: false
        });
        guardarPendientes_();
        renderizarCentro_();
    }

    function alternarPendiente_(id) {
        estado.pendientes = estado.pendientes.map(p =>
            String(p.id) === String(id) ? { ...p, hecho: !p.hecho } : p
        );
        guardarPendientes_();
        renderizarCentro_();
    }

    function eliminarPendiente_(id) {
        estado.pendientes = estado.pendientes.filter(p => String(p.id) !== String(id));
        guardarPendientes_();
        renderizarCentro_();
    }

    function limpiarPendientesCompletados_() {
        estado.pendientes = estado.pendientes.filter(p => !p.hecho);
        guardarPendientes_();
        renderizarCentro_();
    }

    function limpiarTodosPendientes_() {
        estado.pendientes = [];
        guardarPendientes_();
        renderizarCentro_();
    }

    function cargarChatsAbiertosStorage_() {
        try {
            const raw = sessionStorage.getItem(STORAGE_CHATS_ABIERTOS);
            const arr = raw ? JSON.parse(raw) : [];
            estado.chatsAbiertos = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estado.chatsAbiertos = [];
        }
    }

    function guardarChatsAbiertosStorage_() {
        try {
            sessionStorage.setItem(STORAGE_CHATS_ABIERTOS, JSON.stringify(estado.chatsAbiertos));
        } catch (e) { }
    }

    function sincronizarDatosBurbujasDesdeContactos_() {
        if (!Array.isArray(estado.chatsAbiertos) || estado.chatsAbiertos.length === 0) return;
        let cambio = false;
        estado.chatsAbiertos = estado.chatsAbiertos.map(item => {
            const live = estado.contactos.find(c => String(c.empNum) === String(item.empNum));
            if (!live) return item;
            if (live.chatId) guardarChatIdVivo_('HUMANO', live.empNum, live.chatId);
            const actualizado = {
                ...item,
                nombre: live.nombre || item.nombre,
                puesto: live.puesto || item.puesto || '',
                chatId: live.chatId || item.chatId || null,
                estadoDia: normalizarEstadoDia_(live.estadoDia),
                detalleEstado: live.detalleEstado || '',
                conectado: Boolean(live.conectado)
            };
            if (
                actualizado.nombre !== item.nombre ||
                actualizado.estadoDia !== item.estadoDia ||
                actualizado.detalleEstado !== item.detalleEstado ||
                actualizado.conectado !== item.conectado
            ) {
                cambio = true;
            }
            return actualizado;
        });
        if (cambio) guardarChatsAbiertosStorage_();
    }

    function registrarChatEnBurbujas_(contacto, abrirPopover = true) {
        if (!contacto || !contacto.empNum) return;
        const empId = String(contacto.empNum).trim();
        if (contacto.chatId) guardarChatIdVivo_('HUMANO', empId, contacto.chatId);

        const idx = estado.chatsAbiertos.findIndex(x => String(x.empNum) === empId);
        const info = {
            empNum: empId,
            nombre: contacto.nombre || `Empleado ${empId}`,
            puesto: contacto.puesto || '',
            chatId: contacto.chatId || obtenerChatIdVivo_('HUMANO', empId),
            estadoDia: normalizarEstadoDia_(contacto.estadoDia),
            detalleEstado: contacto.detalleEstado || '',
            conectado: Boolean(contacto.conectado)
        };

        if (idx >= 0) {
            estado.chatsAbiertos[idx] = { ...estado.chatsAbiertos[idx], ...info };
        } else {
            estado.chatsAbiertos.push(info);
            if (estado.chatsAbiertos.length > 6) {
                estado.chatsAbiertos.shift();
            }
        }
        guardarChatsAbiertosStorage_();

        if (abrirPopover) {
            estado.burbujaActivaEmp = empId;
            estado.asistenteAbierto = false;
            document.getElementById('sri-asistente-popover')?.classList.add('hidden');
            actualizarHintAsistente_();
            ajustarRitmoSondeo_();
        }
        renderizarBurbujasFlotantes_();
    }

    function cerrarBurbujaChat_(empId) {
        const idStr = String(empId || '').trim();
        estado.chatsAbiertos = estado.chatsAbiertos.filter(x => String(x.empNum) !== idStr);
        guardarChatsAbiertosStorage_();
        if (String(estado.burbujaActivaEmp) === idStr) {
            estado.burbujaActivaEmp = null;
            estado.mensajesBurbuja = [];
            document.getElementById('sri-burbuja-chat-popover')?.classList.add('hidden');
            ajustarRitmoSondeo_();
        }
        renderizarBurbujasFlotantes_();
    }

    function infoEstado_(estKey) {
        const k = normalizarEstadoDia_(estKey);
        return ESTADOS_DIA[k] || ESTADOS_DIA.DISPONIBLE;
    }

    function formatearHoraCorta_(rawFecha) {
        if (!rawFecha) return '';
        const d = new Date(String(rawFecha).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(rawFecha).slice(11, 16);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    async function llamarAccion_(accion, extra = {}) {
        if (!window.API) {
            throw new Error('Servicio de conexión no disponible.');
        }

        const payload = {
            ...obtenerPayloadSesion_(),
            ...extra
        };

        switch (accion) {
            case 'registrarInicioSesionChatSQL':
                return await window.API.registrarInicioSesionChat(payload);
            case 'cerrarSesionChatSQL':
                return await window.API.cerrarSesionChat(payload);
            case 'cambiarEstadoPresenciaSQL':
                return await window.API.cambiarEstadoPresencia(payload);
            case 'obtenerResumenChatYNotisSQL':
                return await window.API.obtenerResumenChatYNotis(payload);
            case 'obtenerConversacionChatSQL':
                return await window.API.obtenerConversacionChat(payload);
            case 'enviarMensajeChatSQL':
                return await window.API.enviarMensajeChat(payload);
            case 'marcarChatLeidoSQL':
                return await window.API.marcarChatLeido(payload);
            default:
                return await window.API.llamarChatNotis(accion, payload);
        }
    }

    function iconoSemillaFlotante_(heightPx = 200, alerta = false) {
        const animClase = alerta ? 'sri-secre-alerta' : 'sri-secre-flotar';
        return `
            <style>
                @keyframes sriSecreFlotar {
                    0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
                    25% { transform: translateY(-5px) rotate(-1.5deg) scale(1.015); }
                    50% { transform: translateY(-9px) rotate(0.8deg) scale(1.025); }
                    75% { transform: translateY(-4px) rotate(1.6deg) scale(1.01); }
                }
                @keyframes sriSecreSaludo {
                    0%, 100% { transform: translateY(-5px) rotate(0deg) scale(1.04); }
                    30% { transform: translateY(-9px) rotate(-4deg) scale(1.06); }
                    65% { transform: translateY(-7px) rotate(4deg) scale(1.06); }
                }
                @keyframes sriSecreAlerta {
                    0%, 100% { transform: translateY(0px) scale(1) rotate(0deg); }
                    20% { transform: translateY(-11px) scale(1.07) rotate(-3.5deg); }
                    40% { transform: translateY(-3px) scale(1.04) rotate(3.5deg); }
                    60% { transform: translateY(-10px) scale(1.06) rotate(-2.5deg); }
                    80% { transform: translateY(-2px) scale(1.03) rotate(2deg); }
                }
                @keyframes sriBurbujaDestello {
                    0%, 100% {
                        box-shadow: 0 0 0 0 var(--burbuja-glow-soft), 0 10px 18px -5px rgba(0, 0, 0, 0.15);
                    }
                    50% {
                        box-shadow: 0 0 16px 5px var(--burbuja-glow-color), 0 10px 20px -4px rgba(0, 0, 0, 0.18);
                    }
                }
                .sri-secre-flotar {
                    transform-origin: bottom center;
                    animation: sriSecreFlotar 3.4s ease-in-out infinite;
                }
                #btn-asistente-flotante:hover .sri-secre-flotar {
                    animation: sriSecreSaludo 0.9s ease-in-out infinite;
                }
                .sri-secre-alerta {
                    transform-origin: bottom center;
                    animation: sriSecreAlerta 1.15s ease-in-out 2, sriSecreFlotar 3.4s ease-in-out 2.3s infinite;
                }
                .sri-burbuja-destello-urgente {
                    animation: sriBurbujaDestello 1.25s ease-in-out infinite;
                }
            </style>
            <img src="${SECRETARIA_IMG_SRC}" alt="Norman"
                style="height:${heightPx}px;width:auto;"
                class="max-w-none object-contain shrink-0 select-none pointer-events-none drop-shadow-xl border-0 outline-none ${animClase}">
        `;
    }

    function establecerAlertaSecretaria_(activa) {
        const img = document.querySelector('#btn-asistente-flotante img');
        if (!img) return;
        img.classList.toggle('sri-secre-alerta', Boolean(activa));
        img.classList.toggle('sri-secre-flotar', !activa);
    }

    function svgCampana_(size = 16) {
        return `
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
        `;
    }

    function svgRefrescar_(girando = false) {
        return `
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" class="${girando ? 'animate-spin' : ''}" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                <path d="M3 3v5h5"></path>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
                <path d="M16 16h5v5"></path>
            </svg>
        `;
    }

    function mostrarAvisoConexionAsistente_(persona, tipo = 'conectado') {
        if (!persona || !persona.nombre) return;

        const esSalida = tipo === 'desconectado';
        const tituloAviso = esSalida ? 'Se desconectó' : 'Se conectó';
        const nombreCorto = String(persona.nombre || '').trim();
        const textoCompleto = `${tituloAviso}: ${nombreCorto}`;

        mostrarToastNotificacion_(
            'Sistema regional interno',
            textoCompleto,
            {
                tag: 'sri-conexion-' + String(persona.empNum || nombreCorto),
                sonido: esSalida ? 'desconexion' : 'noti',
                onClick: !esSalida
                    ? () => {
                        registrarChatEnBurbujas_(persona, true);
                        abrirBurbujaChat_(persona.empNum);
                    }
                    : null
            }
        );
    }

    async function registrarIngresoChatInmediato_(forzar = false) {
        try {
            if (estado.sesionNoAutorizada && !forzar) return;
            const payload = obtenerPayloadSesion_();
            if (!payload.usuario) return;

            const claveSession = `sri_ingreso_registrado_${payload.usuario}`;
            const yaRegistrado = sessionStorage.getItem(claveSession) === '1';

            if (!forzar && yaRegistrado && estado.ultimoEmpIngresoRegistrado === payload.usuario) {
                return;
            }

            const res = await llamarAccion_('registrarInicioSesionChatSQL', payload);
            if (res && res.success) {
                estado.sesionNoAutorizada = false;
                estado.ultimoEmpIngresoRegistrado = payload.usuario;
                try {
                    sessionStorage.setItem(claveSession, '1');
                } catch (e) { }
                marcarPresenciaSucia_();
                estado.firmaCentroPrevio = '';
                await sincronizarTodo_(false);
            } else if (esRespuestaNoAutorizada_(res)) {
                detenerSondeoPorNoAutorizado_();
            }
        } catch (e) { }
    }

    async function registrarSalidaChatInmediata_() {
        try {
            const payload = obtenerPayloadSesion_();
            if (!payload.usuario) return;
            try {
                sessionStorage.removeItem(`sri_ingreso_registrado_${payload.usuario}`);
                sessionStorage.removeItem(STORAGE_RESUMEN_PREFIX + payload.usuario);
            } catch (e) { }
            estado.ultimoEmpIngresoRegistrado = '';
            marcarPresenciaSucia_();
            const res = await llamarAccion_('cerrarSesionChatSQL', payload);
            if (res && res.success) {
                estado.firmaCentroPrevio = '';
                await sincronizarTodo_(false);
            }
        } catch (e) { }
    }

    function actualizarBadges_() {
        const setBadge = (id, count) => {
            const el = document.getElementById(id);
            if (!el) return;
            const n = Number(count) || 0;
            if (n > 0) {
                el.textContent = n > 99 ? '99+' : String(n);
                el.classList.remove('hidden');
            } else {
                el.textContent = '';
                el.classList.add('hidden');
            }
        };

        const pendientesAbiertos = estado.pendientes.filter(p => !p.hecho).length;

        setBadge('badge-btn-notis', estado.contadores.notificaciones);
        setBadge('badge-tab-chat', estado.contadores.chat);
        setBadge('badge-tab-pendientes', pendientesAbiertos);
        setBadge('badge-flotante-ia', estado.contadores.asistente);

        actualizarIndicadorPestana_();
    }

    function actualizarHintAsistente_() {
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint) return;
        const mostrar = estado.hintAsistenteVisible && !estado.asistenteAbierto;
        hint.classList.toggle('hidden', !mostrar);
        hint.classList.toggle('flex', mostrar);
    }

    function programarOcultadoHint_(ms = 7500) {
        if (estado.hintTimer) clearTimeout(estado.hintTimer);
        estado.hintTimer = setTimeout(() => {
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
        }, ms);
    }

    function dispararRecordatorioGranito_() {
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint || estado.asistenteAbierto) return;

        const abiertos = (estado.pendientes || []).filter(p => !p.hecho);
        let frase = '';
        let elegido = null;

        if (abiertos.length > 0) {
            elegido = abiertos[Math.floor(Math.random() * abiertos.length)];
            frase = `Norman: "${elegido.texto}" (${abiertos.length} abierto${abiertos.length > 1 ? 's' : ''})`;

            const folioRec = elegido.folio || extraerFolioReunion_(elegido.texto);
            const yaEnIA = (estado.mensajesIA || []).some(
                m => !m.esMio && String(m.texto || '').includes(String(elegido.texto || '').trim())
            );
            if (!yaEnIA) {
                estado.mensajesIA = [
                    ...(estado.mensajesIA || []),
                    {
                        id: 'norman_rec_' + String(elegido.id || Date.now()) + '_' + Math.floor(Date.now() / 45000),
                        chatId: obtenerChatIdVivo_('IA', null) || null,
                        canal: 'IA',
                        rol: 'ASSISTANT',
                        folio: folioRec || undefined,
                        urlSolicitud: folioRec ? obtenerUrlPantallaSolicitud_(folioRec) : undefined,
                        texto: `Recordatorio de Norman: ${elegido.texto}`,
                        fecha: new Date().toISOString(),
                        esMio: false
                    }
                ];
                if (estado.asistenteAbierto) {
                    renderizarAsistenteFlotante_();
                }
            }
        } else {
            frase = 'Norman: ¡Sin pendientes abiertos! ¿Anotamos algo?';
        }

        hint.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0"></span>
            <button id="btn-hint-ir-pendientes" type="button" title="${escapHtml_(frase)}"
                class="text-left hover:text-[#249444] cursor-pointer truncate max-w-[310px]">
                ${escapHtml_(frase)}
            </button>
            <button id="btn-hint-cerrar-ia" type="button" title="Ocultar"
                class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer shrink-0">&times;</button>
        `;

        estado.hintAsistenteVisible = true;
        actualizarHintAsistente_();

        if (abiertos.length > 0) {
            establecerAlertaSecretaria_(true);
            if (estado.alertaSecreTimer) clearTimeout(estado.alertaSecreTimer);
            estado.alertaSecreTimer = setTimeout(() => {
                establecerAlertaSecretaria_(false);
            }, 3200);
        }

        document.getElementById('btn-hint-ir-pendientes')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
            const folioHint = elegido ? (elegido.folio || extraerFolioReunion_(elegido.texto)) : '';
            if (folioHint) {
                irAPantallaSolicitudReunion_(folioHint);
            } else {
                mostrarCentroComunicacion('pendientes');
            }
        });

        document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
        });

        programarOcultadoHint_(7500);
    }

    function establecerEstadoBotonActualizar_(modo) {
        const btn = document.getElementById('btn-refrescar-centro-sri');
        if (!btn) return;

        if (modo === 'cargando') {
            btn.disabled = true;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-[#249444]/40 text-[11px] font-bold text-[#249444] transition-all cursor-wait';
            btn.innerHTML = `${svgRefrescar_(true)}<span>Actualizando...</span>`;
        } else if (modo === 'listo') {
            btn.disabled = false;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-[#249444] text-[11px] font-bold text-[#249444] transition-all cursor-pointer';
            btn.innerHTML = `${svgRefrescar_(false)}<span>Listo</span>`;
        } else {
            btn.disabled = false;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-emerald-50 border border-stone-200 hover:border-[#249444] text-[11px] font-bold text-stone-600 hover:text-[#249444] transition-all cursor-pointer';
            btn.innerHTML = `${svgRefrescar_(false)}<span>Actualizar</span>`;
        }
    }

    async function refrescarManualCentro_() {
        desbloquearNotisYAudio_();
        establecerEstadoBotonActualizar_('cargando');
        estado.bloqueadoHastaTs = 0;
        estado.sesionNoAutorizada = false;
        estado.cargando = false;
        estado.firmaCentroPrevio = '';
        await sincronizarTodo_(false);
        ajustarRitmoSondeo_();
        establecerEstadoBotonActualizar_('listo');
        setTimeout(() => {
            establecerEstadoBotonActualizar_('normal');
        }, 1000);
    }

    function mostrarIndicadorEstado_(texto, tipo = 'info') {
        const el = document.getElementById('sri-estado-feedback');
        if (!el) return;
        el.textContent = texto;
        el.classList.remove('hidden', 'text-emerald-700', 'text-amber-700', 'text-rose-600', 'text-stone-500');
        if (tipo === 'ok') el.classList.add('text-emerald-700');
        else if (tipo === 'warn') el.classList.add('text-amber-700');
        else if (tipo === 'error') el.classList.add('text-rose-600');
        else el.classList.add('text-stone-500');
    }

    function sincronizarEstadoBotonDetalle_() {
        const inp = document.getElementById('input-detalle-ocupado');
        const btn = document.getElementById('btn-accion-detalle-ocupado');
        if (!inp || !btn || estado.cambiandoEstado) return;

        const tieneDetalleGuardado = Boolean(String(estado.miDetalle || '').trim()) && !estado.detalleEditando;

        if (tieneDetalleGuardado) {
            inp.disabled = true;
            inp.className = 'flex-1 bg-stone-100 border border-stone-200 text-stone-600 text-[11px] font-semibold rounded-lg px-2.5 py-1 cursor-not-allowed select-none';
            btn.textContent = 'Editar';
            btn.dataset.modo = 'editar';
            btn.className = 'px-2.5 py-1 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold uppercase cursor-pointer shrink-0 transition-colors';
        } else {
            inp.disabled = false;
            inp.className = 'flex-1 bg-white border border-amber-300 text-stone-700 text-[11px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-amber-500';
            btn.textContent = 'Guardar';
            btn.dataset.modo = 'guardar';
            btn.className = 'px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold uppercase cursor-pointer shrink-0 transition-colors';
        }
    }

    function actualizarBarraMiEstadoVisual_() {
        const miEstClave = normalizarEstadoDia_(estado.miEstado);
        const miEst = infoEstado_(miEstClave);
        const esOcupado = miEstClave === 'OCUPADO';

        const dot = document.getElementById('sri-mi-estado-dot');
        const sel = document.getElementById('select-mi-estado-dia');
        const caja = document.getElementById('caja-detalle-ocupado');
        const inp = document.getElementById('input-detalle-ocupado');

        if (dot) {
            dot.className = `w-2.5 h-2.5 rounded-full shrink-0 ${miEst.dotClass}`;
        }
        if (sel && sel.value !== miEstClave) {
            sel.value = miEstClave;
        }
        if (caja) {
            caja.classList.toggle('hidden', !esOcupado);
            caja.classList.toggle('flex', esOcupado);
        }
        if (inp && document.activeElement !== inp && inp.value !== (estado.miDetalle || '')) {
            inp.value = estado.miDetalle || '';
        }
        if (esOcupado) {
            sincronizarEstadoBotonDetalle_();
        }
    }

    async function guardarEstadoDia_(nuevoEstado, detalle = '', reintento = false) {
        const estNorm = normalizarEstadoDia_(nuevoEstado);
        const detNorm = estNorm === 'OCUPADO' ? String(detalle || '').trim().slice(0, 120) : '';

        estado.ultimoCambioLocalTs = Date.now();
        estado.miEstado = estNorm;
        estado.miDetalle = detNorm;
        if (estNorm !== 'OCUPADO') {
            estado.detalleEditando = false;
        }
        actualizarBarraMiEstadoVisual_();

        if (estado.cambiandoEstado) {
            estado.estadoPendienteCola = { estadoDia: estNorm, detalleEstado: detNorm };
            return;
        }

        estado.cambiandoEstado = true;
        const btnAccion = document.getElementById('btn-accion-detalle-ocupado');
        const inpDetalle = document.getElementById('input-detalle-ocupado');

        if (btnAccion) {
            btnAccion.disabled = true;
            btnAccion.textContent = 'Guardando...';
            btnAccion.classList.add('opacity-75', 'cursor-wait');
        }
        if (inpDetalle) {
            inpDetalle.disabled = true;
        }
        mostrarIndicadorEstado_('Guardando estado...', 'info');

        try {
            const res = await llamarAccion_('cambiarEstadoPresenciaSQL', {
                estadoDia: estNorm,
                detalleEstado: detNorm
            });

            if (res && res.success) {
                estado.sesionNoAutorizada = false;
                estado.ultimoCambioLocalTs = Date.now();
                estado.miEstado = normalizarEstadoDia_(res.estadoDia || estNorm);
                estado.miDetalle = estado.miEstado === 'OCUPADO'
                    ? String(res.detalleEstado !== undefined ? res.detalleEstado : detNorm).trim()
                    : '';
                estado.detalleEditando = (estado.miEstado === 'OCUPADO' && !estado.miDetalle);
                actualizarBarraMiEstadoVisual_();
                mostrarIndicadorEstado_(
                    estado.miEstado === 'OCUPADO'
                        ? (estado.miDetalle ? `Guardado: Ocupado (${estado.miDetalle})` : 'Guardado: Ocupado')
                        : `Guardado: ${infoEstado_(estado.miEstado).label}`,
                    'ok'
                );
                marcarPresenciaSucia_();
                estado.firmaCentroPrevio = '';
                await sincronizarTodo_(false);
            } else {
                const msg = res?.message || 'Sin respuesta válida al cambiar estado.';
                if (esRespuestaNoAutorizada_(res)) detenerSondeoPorNoAutorizado_();
                else if (esErrorRateLimit_(msg)) activarEnfriamientoRateLimit_();
                estado.detalleEditando = true;
                mostrarIndicadorEstado_(msg, 'error');
            }
        } catch (e) {
            const msgErr = e?.message || 'Error de conexión al guardar estado.';
            if (esErrorRateLimit_(msgErr)) {
                activarEnfriamientoRateLimit_();
                if (!reintento) {
                    mostrarIndicadorEstado_('SQL ocupado, reintentando...', 'warn');
                    estado.cambiandoEstado = false;
                    setTimeout(() => {
                        guardarEstadoDia_(estNorm, detNorm, true);
                    }, 1200);
                    return;
                }
            }
            estado.detalleEditando = true;
            mostrarIndicadorEstado_(msgErr, 'error');
        } finally {
            estado.cambiandoEstado = false;
            if (btnAccion) {
                btnAccion.disabled = false;
                btnAccion.classList.remove('opacity-75', 'cursor-wait');
            }
            sincronizarEstadoBotonDetalle_();
            if (estado.estadoPendienteCola) {
                const sig = estado.estadoPendienteCola;
                estado.estadoPendienteCola = null;
                guardarEstadoDia_(sig.estadoDia, sig.detalleEstado);
            }
        }
    }

    function crearSeccionCentroHtml_() {
        return `
            <div class="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-stone-100">
                <div>
                    <h3 class="text-base font-black text-[#249444] tracking-wide uppercase">Centro de Comunicación</h3>
                    <p class="text-xs text-stone-500">Chat interno y pendientes de trabajar</p>
                </div>
                <button id="btn-refrescar-centro-sri" type="button" title="Actualizar chat"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-emerald-50 border border-stone-200 hover:border-[#249444] text-[11px] font-bold text-stone-600 hover:text-[#249444] transition-all cursor-pointer">
                    ${svgRefrescar_(false)}
                    <span>Actualizar</span>
                </button>
            </div>

            <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 mb-4 text-xs font-bold uppercase tracking-wide">
                <button id="tab-centro-chat" type="button"
                    class="py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                    <span>Chat</span>
                    <span id="badge-tab-chat" class="hidden px-1.5 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black leading-none"></span>
                </button>
                <button id="tab-centro-pendientes" type="button"
                    class="py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                    <span>Pendientes</span>
                    <span id="badge-tab-pendientes" class="hidden px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none"></span>
                </button>
            </div>

            <div id="sri-centro-cuerpo" class="flex-1 flex flex-col"></div>
        `;
    }

    function enlazarEventosCentro_() {
        const btnChat = document.getElementById('tab-centro-chat');
        const btnPend = document.getElementById('tab-centro-pendientes');
        const btnRef = document.getElementById('btn-refrescar-centro-sri');

        if (btnChat && !btnChat.dataset.sriBound) {
            btnChat.dataset.sriBound = '1';
            btnChat.addEventListener('click', () => cambiarTabCentro('chat'));
        }
        if (btnPend && !btnPend.dataset.sriBound) {
            btnPend.dataset.sriBound = '1';
            btnPend.addEventListener('click', () => cambiarTabCentro('pendientes'));
        }
        if (btnRef && !btnRef.dataset.sriBound) {
            btnRef.dataset.sriBound = '1';
            btnRef.addEventListener('click', refrescarManualCentro_);
        }
    }

    function montarLayoutPrincipal_() {
        const path = window.location.pathname.toLowerCase();
        estado.esIndex = !path.endsWith('/main.html');

        if (!document.getElementById('sri-header-comm-tools')) {
            const btnEngrane = document.getElementById('btn-menu-salir');
            const headerEl = document.querySelector('header');
            const grupo = document.createElement('div');
            grupo.id = 'sri-header-comm-tools';
            grupo.className = 'inline-flex items-center gap-1 shrink-0 border-l border-stone-200 pl-2.5';
            grupo.innerHTML = `
                <button id="btn-abrir-notis" type="button" title="Recordatorios y procesos de Norman"
                    class="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-600 hover:text-[#249444] hover:bg-emerald-50 transition-all cursor-pointer shrink-0">
                    ${svgCampana_(16)}
                    <span id="badge-btn-notis" class="hidden absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center leading-none"></span>
                </button>
            `;

            if (btnEngrane && btnEngrane.parentElement) {
                const contenedorEngrane = btnEngrane.parentElement;
                const barraDerecha = contenedorEngrane.parentElement;
                if (barraDerecha) {
                    barraDerecha.classList.remove('gap-4');
                    barraDerecha.classList.add('gap-3', 'shrink-0');
                    barraDerecha.insertBefore(grupo, contenedorEngrane);
                } else {
                    contenedorEngrane.insertBefore(grupo, btnEngrane);
                }
                btnEngrane.classList.remove('px-3', 'py-2', 'flex-col', 'md:flex-row');
                btnEngrane.classList.add('w-8', 'h-8', 'inline-flex', 'items-center', 'justify-center', 'p-0');
            } else if (headerEl) {
                headerEl.appendChild(grupo);
            }

            document.getElementById('btn-abrir-notis')?.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const np = notisPanel_();
                if (np && typeof np.alternarPanel === 'function') {
                    np.alternarPanel(obtenerAvisosFormateados_());
                }
            });
        }

        const mainEl = document.querySelector('main');
        if (mainEl && !document.getElementById('sri-centro-comunicacion')) {
            const panelPrincipal = mainEl.querySelector('section.bg-white');

            if (estado.esIndex && panelPrincipal) {
                let workspace = document.getElementById('sri-layout-workspace');
                if (!workspace) {
                    workspace = document.createElement('div');
                    workspace.id = 'sri-layout-workspace';
                    workspace.className = 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start';
                    mainEl.insertBefore(workspace, panelPrincipal);
                }
                panelPrincipal.classList.remove('mb-8');
                panelPrincipal.classList.add('xl:col-span-8', 'mb-0');
                if (panelPrincipal.parentElement !== workspace) {
                    workspace.appendChild(panelPrincipal);
                }

                const centroCom = document.createElement('section');
                centroCom.id = 'sri-centro-comunicacion';
                centroCom.className = 'xl:col-span-4 bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 flex flex-col min-h-[460px] transition-all';
                centroCom.innerHTML = crearSeccionCentroHtml_();
                workspace.appendChild(centroCom);
                enlazarEventosCentro_();
            } else if (estado.esIndex) {
                const centroCom = document.createElement('section');
                centroCom.id = 'sri-centro-comunicacion';
                centroCom.className = 'bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 flex flex-col min-h-[460px] transition-all mt-6';
                centroCom.innerHTML = crearSeccionCentroHtml_();
                mainEl.appendChild(centroCom);
                enlazarEventosCentro_();
            }
        }

        if (!document.getElementById('sri-asistente-flotante-root')) {
            const rootIA = document.createElement('div');
            rootIA.id = 'sri-asistente-flotante-root';
            rootIA.className = 'fixed bottom-4 left-5 z-[130] flex items-end gap-3 pointer-events-none';
            rootIA.innerHTML = `
                <div class="relative flex items-end justify-start">
                    <div class="relative z-20 flex flex-col items-start gap-2.5 pointer-events-auto">
                        <div class="flex items-end gap-1.5">
                            <button id="btn-asistente-flotante" type="button" title="Norman • Asistente INIFAP"
                                class="relative p-1 bg-transparent border-0 shadow-none transition-transform cursor-pointer flex items-center justify-center">
                                ${iconoSemillaFlotante_(200, false)}
                                <span id="badge-flotante-ia"
                                    class="hidden absolute top-2 right-2 min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-600 text-white text-[11px] font-black flex items-center justify-center shadow"></span>
                            </button>

                            <div id="sri-asistente-hint"
                                class="hidden mb-3 items-center gap-1.5 bg-white border border-emerald-300/90 shadow-lg rounded-full pl-3 pr-2 py-1.5 text-[11px] font-bold text-stone-700 transition-all">
                                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                                <button id="btn-hint-abrir-ia" type="button" class="hover:text-[#249444] cursor-pointer whitespace-nowrap">
                                    Norman aquí
                                </button>
                                <button id="btn-hint-cerrar-ia" type="button" title="Ocultar aviso"
                                    class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer">&times;</button>
                            </div>
                        </div>
                    </div>
                </div>

                <div id="sri-asistente-popover"
                    class="hidden pointer-events-auto w-[340px] sm:w-[380px] h-[470px] bg-white rounded-2xl shadow-2xl border border-[#249444]/15 border-t-4 border-t-[#249444] flex flex-col overflow-hidden">
                    <div class="px-4 py-3 bg-white border-b border-stone-100 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-12 h-14 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 overflow-hidden">
                                ${iconoSemillaFlotante_(52, false)}
                            </span>
                            <div class="min-w-0">
                                <p class="text-xs font-black uppercase tracking-wide text-stone-800 truncate">Norman • Asistente INIFAP</p>
                                <p class="text-[10px] text-[#249444] font-semibold truncate">Secretaria de pendientes • Siempre atenta</p>
                            </div>
                        </div>
                        <button id="btn-cerrar-asistente-flotante" type="button" title="Minimizar"
                            class="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-base font-bold cursor-pointer">&times;</button>
                    </div>

                    <div id="sri-asistente-mensajes" class="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-stone-50/50"></div>

                    <form id="form-enviar-asistente-sri" class="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                        <input id="input-texto-asistente-sri" type="text" autocomplete="off"
                            placeholder="Dicta una nota o pendiente a Norman..."
                            style="text-transform:none;"
                            class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444] normal-case">
                        <button type="submit"
                            class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                            Enviar
                        </button>
                    </form>
                </div>
            `;

            document.body.appendChild(rootIA);

            document.getElementById('btn-asistente-flotante')?.addEventListener('click', (e) => {
                e.stopPropagation();
                alternarAsistenteFlotante();
            });
            document.getElementById('btn-hint-abrir-ia')?.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirAsistenteFlotante();
            });
            document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
                e.stopPropagation();
                estado.hintAsistenteVisible = false;
                actualizarHintAsistente_();
            });
            document.getElementById('btn-cerrar-asistente-flotante')?.addEventListener('click', (e) => {
                e.stopPropagation();
                cerrarAsistenteFlotante();
            });
            document.getElementById('form-enviar-asistente-sri')?.addEventListener('submit', manejarEnvioAsistente_);

            actualizarHintAsistente_();
            programarOcultadoHint_(7000);
        }

        if (!document.getElementById('sri-burbujas-flotantes-root')) {
            const rootBurbujas = document.createElement('div');
            rootBurbujas.id = 'sri-burbujas-flotantes-root';
            rootBurbujas.className = 'fixed bottom-4 right-5 z-[131] flex items-end gap-3 pointer-events-none';
            rootBurbujas.innerHTML = `
                <div id="sri-burbuja-chat-popover"
                    class="hidden pointer-events-auto w-[330px] sm:w-[360px] h-[430px] bg-white rounded-2xl shadow-2xl border border-[#249444]/20 border-t-4 border-t-[#249444] flex flex-col overflow-hidden">
                </div>

                <div id="sri-columna-flotante-derecha"
                    class="relative z-20 flex flex-col items-end gap-2.5 pointer-events-auto">
                    <div id="sri-burbujas-chat-stack" class="flex flex-col items-center gap-2.5"></div>
                </div>
            `;
            document.body.appendChild(rootBurbujas);
        }
    }

    function renderizarBurbujasFlotantes_() {
        const stack = document.getElementById('sri-burbujas-chat-stack');
        if (!stack) return;

        if (!estado.chatsAbiertos || estado.chatsAbiertos.length === 0) {
            stack.innerHTML = '';
            const pop = document.getElementById('sri-burbuja-chat-popover');
            if (pop) pop.classList.add('hidden');
            return;
        }

        stack.innerHTML = estado.chatsAbiertos.map(item => {
            const esActiva = String(estado.burbujaActivaEmp) === String(item.empNum);
            const contactoLive = estado.contactos.find(c => String(c.empNum) === String(item.empNum));
            const estClave = normalizarEstadoDia_(contactoLive ? contactoLive.estadoDia : item.estadoDia);
            const estaConectado = contactoLive ? Boolean(contactoLive.conectado) : Boolean(item.conectado);
            const estMeta = estaConectado ? infoEstado_(estClave) : ESTADO_DESCONECTADO;
            const noLeidos = esActiva ? 0 : (contactoLive ? (Number(contactoLive.noLeidos) || 0) : 0);
            const tieneNoLeidos = noLeidos > 0;
            const iniciales = obtenerIniciales_(item.nombre, item.empNum);

            const anilloEstado = tieneNoLeidos ? estMeta.ringClass : '';
            const claseDestello = tieneNoLeidos ? 'sri-burbuja-destello-urgente' : '';

            const badgeEstado = tieneNoLeidos
                ? `<span class="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full ${estMeta.badgeClass} text-[9px] font-black flex items-center justify-center shadow">${noLeidos > 99 ? '99+' : noLeidos}</span>`
                : '';

            return `
                <div class="relative group">
                    <button type="button" data-burbuja-abrir="${escapHtml_(item.empNum)}"
                        title="${escapHtml_(item.nombre)} • ${escapHtml_(estMeta.label)}"
                        style="--burbuja-glow-color:${estMeta.glowColor};--burbuja-glow-soft:${estMeta.glowSoft};"
                        class="relative w-12 h-12 rounded-full bg-white border-2 flex items-center justify-center text-xs font-black tracking-tight transition-all hover:scale-105 cursor-pointer ${estMeta.borderClass} ${estMeta.textClass} ${anilloEstado} ${claseDestello}">
                        <span>${escapHtml_(iniciales)}</span>
                        ${badgeEstado}
                    </button>
                    <button type="button" data-burbuja-cerrar="${escapHtml_(item.empNum)}" title="Cerrar burbuja"
                        class="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-stone-700 hover:bg-rose-600 text-white text-[10px] font-bold items-center justify-center shadow cursor-pointer">
                        &times;
                    </button>
                </div>
            `;
        }).join('');

        stack.querySelectorAll('[data-burbuja-abrir]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                desbloquearNotisYAudio_();
                const empId = btn.getAttribute('data-burbuja-abrir');
                if (String(estado.burbujaActivaEmp) === String(empId)) {
                    cerrarPopoverBurbuja_();
                } else {
                    abrirBurbujaChat_(empId);
                }
            });
        });

        stack.querySelectorAll('[data-burbuja-cerrar]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                cerrarBurbujaChat_(btn.getAttribute('data-burbuja-cerrar'));
            });
        });
    }

    function abrirBurbujaChat_(empId) {
        const idStr = String(empId || '').trim();
        const contactoValido = resolverContactoValido_(idStr);
        if (!contactoValido) return;

        estado.burbujaActivaEmp = idStr;
        estado.asistenteAbierto = false;
        document.getElementById('sri-asistente-popover')?.classList.add('hidden');
        actualizarHintAsistente_();
        ajustarRitmoSondeo_();

        const leidosAhora = Number(contactoValido.noLeidos) || 0;
        if (leidosAhora > 0) {
            contactoValido.noLeidos = 0;
            estado.contadores.chat = Math.max(0, (Number(estado.contadores.chat) || 0) - leidosAhora);
            if (estado.noLeidosPorContactoPrev) {
                estado.noLeidosPorContactoPrev[idStr] = 0;
            }
            actualizarBadges_();
        }
        estado.firmaCentroPrevio = '';
        renderizarBurbujasFlotantes_();
        if (estado.esIndex && estado.tabActiva === 'chat') {
            renderizarCentro_();
        }

        const pop = document.getElementById('sri-burbuja-chat-popover');
        if (!pop) return;
        pop.classList.remove('hidden');

        const baseHist = cargarHistorialCache_(idStr);
        estado.mensajesBurbuja = anexarUltimoMensajeRecibidoSiFalta_(idStr, baseHist, contactoValido);
        guardarHistorialCache_(idStr, estado.mensajesBurbuja);
        renderizarPopoverBurbuja_(contactoValido, true, '');

        marcarLecturaEnServidor_(idStr, contactoValido.chatId || obtenerChatIdVivo_('HUMANO', idStr));
        cargarConversacionBurbuja_(idStr);
    }

    function cerrarPopoverBurbuja_() {
        estado.burbujaActivaEmp = null;
        estado.mensajesBurbuja = [];
        document.getElementById('sri-burbuja-chat-popover')?.classList.add('hidden');
        ajustarRitmoSondeo_();
        renderizarBurbujasFlotantes_();
    }

    function renderizarPopoverBurbuja_(contacto, enfocarInput = false, valorInputForzado = null) {
        const pop = document.getElementById('sri-burbuja-chat-popover');
        if (!pop || !contacto) return;

        const inpExistente = document.getElementById('input-texto-burbuja-sri');
        const valorActual = (valorInputForzado !== null)
            ? valorInputForzado
            : (inpExistente ? inpExistente.value : '');

        const est = infoEstado_(contacto.estadoDia);
        const burbujasHtml = (estado.mensajesBurbuja && estado.mensajesBurbuja.length > 0)
            ? estado.mensajesBurbuja.map(m => {
                const claseBurbuja = m.esMio
                    ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                    : 'mr-auto bg-white border border-stone-200 text-stone-800 rounded-2xl rounded-bl-xs';
                const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

                return `
                    <div class="max-w-[85%] px-3 py-2 shadow-2xs ${claseBurbuja}">
                        <p class="text-xs whitespace-pre-wrap break-words normal-case" style="text-transform:none;">${escapHtml_(m.texto)}</p>
                        <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                    </div>
                `;
            }).join('')
            : `<div class="text-center py-8 px-3 text-xs text-stone-400">Inicia la conversación con ${escapHtml_(contacto.nombre)}.</div>`;

        pop.innerHTML = `
            <div class="px-4 py-3 bg-white border-b border-stone-100 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-8 h-8 rounded-full bg-white border-2 ${contacto.conectado ? est.borderClass : 'border-stone-300'} ${contacto.conectado ? est.textClass : 'text-stone-600'} text-xs font-black flex items-center justify-center shrink-0">
                        ${escapHtml_(obtenerIniciales_(contacto.nombre, contacto.empNum))}
                    </span>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="w-2 h-2 rounded-full shrink-0 ${contacto.conectado ? est.dotClass : 'bg-stone-300'}"></span>
                            <p class="text-xs font-black text-stone-800 truncate">${escapHtml_(contacto.nombre)}</p>
                        </div>
                        <p class="text-[10px] text-stone-400 font-semibold truncate">${escapHtml_(contacto.conectado ? (contacto.detalleEstado || est.label) : 'Desconectado')}</p>
                    </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button id="btn-minimizar-burbuja-chat" type="button" title="Minimizar"
                        class="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-base font-bold cursor-pointer">&minus;</button>
                    <button id="btn-cerrar-burbuja-chat-modal" type="button" title="Cerrar"
                        class="w-7 h-7 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center text-base font-bold cursor-pointer">&times;</button>
                </div>
            </div>

            <div id="sri-burbuja-mensajes-lista" class="flex-1 overflow-y-auto p-3.5 space-y-2 bg-stone-50/50">
                ${burbujasHtml}
            </div>

            <form id="form-enviar-burbuja-sri" class="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                <input id="input-texto-burbuja-sri" type="text" autocomplete="off"
                    placeholder="Escribe un mensaje..."
                    style="text-transform:none;"
                    class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444] normal-case">
                <button type="submit"
                    class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                    Enviar
                </button>
            </form>
        `;

        const lista = document.getElementById('sri-burbuja-mensajes-lista');
        if (lista) lista.scrollTop = lista.scrollHeight;

        const inpNuevo = document.getElementById('input-texto-burbuja-sri');
        if (inpNuevo) {
            inpNuevo.value = valorActual || '';
            if (enfocarInput) {
                setTimeout(() => inpNuevo.focus(), 0);
            }
        }

        document.getElementById('btn-minimizar-burbuja-chat')?.addEventListener('click', (e) => {
            e.stopPropagation();
            cerrarPopoverBurbuja_();
        });

        document.getElementById('btn-cerrar-burbuja-chat-modal')?.addEventListener('click', (e) => {
            e.stopPropagation();
            cerrarBurbujaChat_(contacto.empNum);
        });

        async function enviarConReintento_(payloadEnvio, intento = 0) {
            try {
                return await llamarAccion_('enviarMensajeChatSQL', payloadEnvio);
            } catch (err) {
                const msgErr = String(err?.message || err || '');
                if (esErrorRateLimit_(msgErr)) {
                    activarEnfriamientoRateLimit_(10000);
                    if (intento < 1) {
                        await new Promise(r => setTimeout(r, 1200 * (intento + 1)));
                        return await enviarConReintento_(payloadEnvio, intento + 1);
                    }
                }
                throw err;
            }
        }

        document.getElementById('form-enviar-burbuja-sri')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            desbloquearNotisYAudio_();
            const inp = document.getElementById('input-texto-burbuja-sri');
            const txt = (inp?.value || '').trim();
            if (!txt || estado.enviandoBurbuja) return;

            estado.enviandoBurbuja = true;
            const empDestinoId = String(contacto.empNum || '').trim();

            const chatIdVivo = obtenerChatIdVivo_('HUMANO', empDestinoId);
            const msgOptimista = {
                id: 'tmp_' + Date.now(),
                chatId: chatIdVivo || null,
                canal: 'HUMANO',
                rol: 'USER',
                texto: txt,
                fecha: new Date().toISOString(),
                esMio: true
            };

            estado.mensajesBurbuja = [...(estado.mensajesBurbuja || []), msgOptimista];
            guardarHistorialCache_(empDestinoId, estado.mensajesBurbuja);
            renderizarPopoverBurbuja_(resolverContactoValido_(empDestinoId) || contacto, true, '');

            const idTemporal = msgOptimista.id;

            try {
                const res = await enviarConReintento_({
                    canal: 'HUMANO',
                    empDestino: empDestinoId,
                    chatId: chatIdVivo || 0,
                    texto: txt
                }, 0);

                if (res && res.success) {
                    estado.sesionNoAutorizada = false;
                    if (res.chatId) guardarChatIdVivo_('HUMANO', empDestinoId, res.chatId);
                    estado.precargandoEmp.delete(empDestinoId);
                    cargarConversacionBurbuja_(empDestinoId);
                } else {
                    if (esRespuestaNoAutorizada_(res)) detenerSondeoPorNoAutorizado_();
                    else if (res && esErrorRateLimit_(res.message)) activarEnfriamientoRateLimit_(10000);
                    estado.mensajesBurbuja = (estado.mensajesBurbuja || []).filter(m => m.id !== idTemporal);
                    guardarHistorialCache_(empDestinoId, estado.mensajesBurbuja);
                    renderizarPopoverBurbuja_(resolverContactoValido_(empDestinoId) || contacto, true, txt);
                }
            } catch (e) {
                estado.mensajesBurbuja = (estado.mensajesBurbuja || []).filter(m => m.id !== idTemporal);
                guardarHistorialCache_(empDestinoId, estado.mensajesBurbuja);
                renderizarPopoverBurbuja_(resolverContactoValido_(empDestinoId) || contacto, true, txt);
            } finally {
                estado.enviandoBurbuja = false;
            }
        });
    }

    function estilosTabsCentro_() {
        const btnChat = document.getElementById('tab-centro-chat');
        const btnPend = document.getElementById('tab-centro-pendientes');
        const esChat = estado.tabActiva === 'chat';

        if (btnChat) {
            btnChat.className = esChat
                ? 'py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all'
                : 'py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all';
        }
        if (btnPend) {
            btnPend.className = !esChat
                ? 'py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all'
                : 'py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all';
        }
        actualizarBadges_();
    }

    function renderizarCentro_() {
        const cuerpo = document.getElementById('sri-centro-cuerpo');
        if (!cuerpo) return;
        estilosTabsCentro_();

        if (estado.tabActiva === 'pendientes') {
            renderizarPendientesCentro_(cuerpo);
            return;
        }

        renderizarContactosSeparados_(cuerpo);
    }

    function renderizarPendientesCentro_(cuerpo) {
        const itemsHtml = (estado.pendientes && estado.pendientes.length > 0)
            ? estado.pendientes.map(p => {
                const tachado = p.hecho ? 'line-through text-stone-400' : 'text-stone-800 font-semibold';
                const cardClass = p.hecho
                    ? 'bg-white opacity-80 border-stone-200/70'
                    : 'bg-emerald-50/35 border-stone-200/80 hover:bg-emerald-50/60 hover:border-[#249444]/60';
                const puntoEstado = p.hecho
                    ? '<span class="w-2 h-2 rounded-full bg-stone-300 shrink-0"></span>'
                    : '<span class="w-2 h-2 rounded-full bg-[#249444] shrink-0"></span>';
                const folioItem = p.folio || extraerFolioReunion_(p.texto);
                const btnIrSolicitud = folioItem
                    ? `<button type="button" data-pendiente-ir="${escapHtml_(folioItem)}" title="Ir a la solicitud #${escapHtml_(folioItem)}"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#249444] hover:bg-[#1e7a37] text-white text-[10px] font-bold transition-colors cursor-pointer shrink-0">
                        <span>Ir a solicitud</span>
                        <span>#${escapHtml_(folioItem)}</span>
                        <span>&rarr;</span>
                    </button>`
                    : '';

                return `
                    <div class="flex items-start justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-colors ${cardClass}">
                        <div class="flex items-start gap-2 min-w-0 flex-1">
                            <input type="checkbox" data-pendiente-toggle="${escapHtml_(p.id)}" ${p.hecho ? 'checked' : ''}
                                title="Marcar como realizado"
                                class="mt-1 w-3.5 h-3.5 rounded accent-[#249444] cursor-pointer shrink-0">
                            <div class="min-w-0 flex-1">
                                <div data-pendiente-detalle="${escapHtml_(p.id)}"
                                    role="button"
                                    tabindex="0"
                                    title="${folioItem ? `Ver detalle de solicitud #${escapHtml_(folioItem)}` : 'Ver detalle del pendiente'}"
                                    class="flex items-center gap-2 min-w-0 cursor-pointer group">
                                    ${puntoEstado}
                                    <p class="text-xs leading-snug break-words normal-case group-hover:text-[#249444] ${tachado}" style="text-transform:none;">
                                        ${escapHtml_(p.texto)}
                                    </p>
                                </div>
                                ${btnIrSolicitud ? `<div class="mt-2 pl-4">${btnIrSolicitud}</div>` : ''}
                            </div>
                        </div>
                        <button type="button" data-pendiente-borrar="${escapHtml_(p.id)}" title="Eliminar pendiente"
                            class="w-6 h-6 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center text-sm font-bold leading-none cursor-pointer shrink-0">&times;</button>
                    </div>
                `;
            }).join('')
            : `
                <div class="py-6 px-4 text-center rounded-xl bg-stone-50/70 border border-dashed border-stone-200 text-xs text-stone-400">
                    Sin pendientes por ahora.
                </div>
            `;

        const hayPendientes = estado.pendientes.length > 0;
        const hayHechos = estado.pendientes.some(p => p.hecho);
        const abiertosCount = estado.pendientes.filter(p => !p.hecho).length;

        cuerpo.innerHTML = `
            <div class="flex-1 flex flex-col">
                <form id="form-agregar-pendiente-sri" class="flex items-center gap-2 mb-3">
                    <input id="input-nuevo-pendiente-sri" type="text" autocomplete="off" maxlength="160"
                        placeholder="Nuevo pendiente de trabajar..."
                        style="text-transform:none;"
                        class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444] normal-case">
                    <button type="submit"
                        class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Agregar
                    </button>
                </form>

                <div class="px-1 py-2 bg-stone-50/80 border-b border-stone-200/80 mb-2 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="text-[11px] font-bold text-stone-700">Pendientes de trabajar</span>
                        <span class="px-1.5 py-0.5 rounded-full text-[10px] font-black ${abiertosCount > 0 ? 'bg-[#249444] text-white' : 'bg-stone-200 text-stone-600'}">${abiertosCount}</span>
                    </div>
                    <div class="flex items-center gap-3">
                        ${hayHechos
                ? `<button type="button" id="btn-limpiar-pendientes-hechos" class="text-[11px] font-semibold text-[#249444] hover:underline cursor-pointer">Limpiar hechos</button>`
                : ''
            }
                        ${hayPendientes
                ? `<button type="button" id="btn-eliminar-todos-pendientes" class="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer">Eliminar todas</button>`
                : ''
            }
                    </div>
                </div>

                <div class="space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
                    ${itemsHtml}
                </div>
            </div>
        `;

        document.getElementById('form-agregar-pendiente-sri')?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const inp = document.getElementById('input-nuevo-pendiente-sri');
            const val = (inp?.value || '').trim();
            if (!val) return;
            if (inp) inp.value = '';
            agregarPendiente_(val);
        });

        cuerpo.querySelectorAll('[data-pendiente-toggle]').forEach(chk => {
            chk.addEventListener('change', (e) => {
                e.stopPropagation();
                alternarPendiente_(chk.getAttribute('data-pendiente-toggle'));
            });
        });

        const activarDetallePendiente_ = (elDet) => {
            const idPend = elDet.getAttribute('data-pendiente-detalle');
            const item = (estado.pendientes || []).find(p => String(p.id) === String(idPend));
            if (!item) return;
            const folioDet = item.folio || extraerFolioReunion_(item.texto);
            if (folioDet) {
                irAPantallaSolicitudReunion_(folioDet);
            } else {
                alternarPendiente_(item.id);
            }
        };

        cuerpo.querySelectorAll('[data-pendiente-detalle]').forEach(elDet => {
            elDet.addEventListener('click', (e) => {
                e.stopPropagation();
                activarDetallePendiente_(elDet);
            });
            elDet.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    activarDetallePendiente_(elDet);
                }
            });
        });

        cuerpo.querySelectorAll('[data-pendiente-ir]').forEach(btnIr => {
            btnIr.addEventListener('click', (e) => {
                e.stopPropagation();
                irAPantallaSolicitudReunion_(btnIr.getAttribute('data-pendiente-ir'));
            });
        });

        cuerpo.querySelectorAll('[data-pendiente-borrar]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                eliminarPendiente_(btn.getAttribute('data-pendiente-borrar'));
            });
        });

        document.getElementById('btn-limpiar-pendientes-hechos')?.addEventListener('click', (e) => {
            e.stopPropagation();
            limpiarPendientesCompletados_();
        });

        document.getElementById('btn-eliminar-todos-pendientes')?.addEventListener('click', (e) => {
            e.stopPropagation();
            limpiarTodosPendientes_();
        });
    }

    function renderizarFilaActivo_(c) {
        const esActiva = String(estado.burbujaActivaEmp) === String(c.empNum);
        const noLeidosVisibles = esActiva ? 0 : (Number(c.noLeidos) || 0);
        const est = infoEstado_(c.estadoDia);
        const estClave = normalizarEstadoDia_(c.estadoDia);
        const detTexto = String(c.detalleEstado || '').trim();
        const mostrarDetalle = (estClave === 'NO_DISPONIBLE' || estClave === 'OCUPADO') && Boolean(detTexto);

        const badge = noLeidosVisibles > 0
            ? `<span class="px-2 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black">${noLeidosVisibles}</span>`
            : '';

        const claseDetalle = estClave === 'NO_DISPONIBLE'
            ? 'font-mono italic text-[10.5px] font-medium text-rose-600 truncate shrink-0 max-w-[140px]'
            : 'font-mono italic text-[10.5px] font-medium text-amber-700 truncate shrink-0 max-w-[140px]';

        const detalleEnLinea = mostrarDetalle
            ? `<span class="${claseDetalle}" title="${escapHtml_(detTexto)}">${escapHtml_(detTexto)}</span>`
            : '';

        return `
            <button type="button" data-emp-chat="${escapHtml_(c.empNum)}"
                class="w-full text-left p-3 rounded-xl bg-stone-50/70 hover:bg-emerald-50/60 border border-stone-200/80 hover:border-[#249444] transition-all flex items-center justify-between gap-3 cursor-pointer">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ${est.dotClass}" title="${escapHtml_(est.label)}"></span>
                        <span class="text-xs font-bold text-stone-800 truncate">${escapHtml_(c.nombre)}</span>
                        ${detalleEnLinea}
                    </div>
                </div>
                ${badge ? `<div class="shrink-0">${badge}</div>` : ''}
            </button>
        `;
    }

    function renderizarFilaDesconectado_(c) {
        const esActiva = String(estado.burbujaActivaEmp) === String(c.empNum);
        const noLeidosVisibles = esActiva ? 0 : (Number(c.noLeidos) || 0);
        const estClave = normalizarEstadoDia_(c.estadoDia);
        const detTexto = String(c.detalleEstado || '').trim();
        const mostrarDetalle = estClave === 'NO_DISPONIBLE' && Boolean(detTexto);

        const badge = noLeidosVisibles > 0
            ? `<span class="px-2 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black">${noLeidosVisibles}</span>`
            : '';

        const detalleEnLinea = mostrarDetalle
            ? `<span class="font-mono italic text-[10.5px] font-medium text-rose-600 truncate shrink-0 max-w-[140px]" title="${escapHtml_(detTexto)}">${escapHtml_(detTexto)}</span>`
            : '';

        return `
            <button type="button" data-emp-chat="${escapHtml_(c.empNum)}"
                class="w-full text-left p-2.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-200/70 hover:border-stone-300 transition-all flex items-center justify-between gap-3 cursor-pointer opacity-85">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2 h-2 rounded-full shrink-0 bg-stone-300" title="Desconectado"></span>
                        <span class="text-xs font-semibold text-stone-700 truncate">${escapHtml_(c.nombre)}</span>
                        ${detalleEnLinea}
                    </div>
                </div>
                ${badge ? `<div class="shrink-0">${badge}</div>` : ''}
            </button>
        `;
    }

    function renderizarContactosSeparados_(cuerpo) {
        const miEstClave = normalizarEstadoDia_(estado.miEstado);
        const miEst = infoEstado_(miEstClave);
        const esMiOcupado = miEstClave === 'OCUPADO';

        const opcionesSelect = Object.keys(ESTADOS_DIA).map(k => {
            const sel = miEstClave === k ? 'selected' : '';
            return `<option value="${k}" ${sel}>${ESTADOS_DIA[k].label}</option>`;
        }).join('');

        const bloqueadoDetalle = Boolean(String(estado.miDetalle || '').trim()) && !estado.detalleEditando;
        const inputDetalleClase = bloqueadoDetalle
            ? 'flex-1 bg-stone-100 border border-stone-200 text-stone-600 text-[11px] font-semibold rounded-lg px-2.5 py-1 cursor-not-allowed select-none'
            : 'flex-1 bg-white border border-amber-300 text-stone-700 text-[11px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-amber-500';
        const btnDetalleClase = bloqueadoDetalle
            ? 'px-2.5 py-1 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold uppercase cursor-pointer shrink-0 transition-colors'
            : 'px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold uppercase cursor-pointer shrink-0 transition-colors';

        const barraEstadoHtml = `
            <div class="mb-3.5 p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span id="sri-mi-estado-dot" class="w-2.5 h-2.5 rounded-full shrink-0 ${miEst.dotClass}"></span>
                        <span class="text-[11px] font-bold uppercase tracking-wide text-stone-600 truncate">Mi estado:</span>
                    </div>
                    <select id="select-mi-estado-dia"
                        class="bg-white border border-stone-300 text-stone-700 text-[11px] font-bold rounded-lg px-2 py-1 focus:outline-none focus:border-[#249444] cursor-pointer">
                        ${opcionesSelect}
                    </select>
                </div>
                <div id="caja-detalle-ocupado" class="${esMiOcupado ? 'flex' : 'hidden'} items-center gap-1.5">
                    <input id="input-detalle-ocupado" type="text" maxlength="120" ${bloqueadoDetalle ? 'disabled' : ''}
                        value="${escapHtml_(estado.miDetalle || '')}"
                        placeholder="Detalle de ocupado (ej. En junta, soporte)..."
                        style="text-transform:none;"
                        class="${inputDetalleClase}">
                    <button id="btn-accion-detalle-ocupado" type="button" data-modo="${bloqueadoDetalle ? 'editar' : 'guardar'}"
                        class="${btnDetalleClase}">
                        ${bloqueadoDetalle ? 'Editar' : 'Guardar'}
                    </button>
                </div>
                <p id="sri-estado-feedback" class="hidden text-[10px] font-bold pt-0.5"></p>
            </div>
        `;

        const listaActivos = Array.isArray(estado.conectados) ? estado.conectados : [];
        const listaDesconectados = Array.isArray(estado.noConectados) ? estado.noConectados : [];

        const activosHtml = listaActivos.length > 0
            ? `<div class="space-y-1.5">${listaActivos.map(renderizarFilaActivo_).join('')}</div>`
            : `<div class="py-3 px-2.5 rounded-xl bg-stone-50/60 border border-dashed border-stone-200 text-[11px] text-stone-400 italic">No hay compañeros activos en sesión hoy.</div>`;

        const desconectadosHtml = listaDesconectados.length > 0
            ? `<div class="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">${listaDesconectados.map(renderizarFilaDesconectado_).join('')}</div>`
            : `<div class="py-3 px-2.5 rounded-xl bg-stone-50/60 border border-dashed border-stone-200 text-[11px] text-stone-400 italic">No hay compañeros desconectados.</div>`;

        cuerpo.innerHTML = `
            ${barraEstadoHtml}
            <div class="space-y-3">
                <div class="pb-3 border-b border-stone-200">
                    <div class="flex items-center justify-between mb-2 px-0.5">
                        <span class="text-[10px] font-black uppercase tracking-wider text-[#249444]">Activos</span>
                        <span class="px-1.5 py-0.5 rounded-full bg-emerald-50 text-[#249444] text-[10px] font-black">${listaActivos.length}</span>
                    </div>
                    ${activosHtml}
                </div>

                <div>
                    <div class="flex items-center justify-between mb-2 px-0.5">
                        <span class="text-[10px] font-black uppercase tracking-wider text-stone-500">Desconectados</span>
                        <span class="px-1.5 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-black">${listaDesconectados.length}</span>
                    </div>
                    ${desconectadosHtml}
                </div>
            </div>
        `;

        document.getElementById('select-mi-estado-dia')?.addEventListener('change', (e) => {
            const val = normalizarEstadoDia_(e.target.value);
            const caja = document.getElementById('caja-detalle-ocupado');
            const inp = document.getElementById('input-detalle-ocupado');
            estado.ultimoCambioLocalTs = Date.now();
            estado.miEstado = val;

            if (val === 'OCUPADO') {
                estado.detalleEditando = true;
                if (caja) {
                    caja.classList.remove('hidden');
                    caja.classList.add('flex');
                }
                sincronizarEstadoBotonDetalle_();
                mostrarIndicadorEstado_('Escribe el detalle y presiona Guardar', 'warn');
                if (inp) inp.focus();
            } else {
                estado.detalleEditando = false;
                if (caja) {
                    caja.classList.add('hidden');
                    caja.classList.remove('flex');
                }
                guardarEstadoDia_(val, '');
            }
        });

        document.getElementById('btn-accion-detalle-ocupado')?.addEventListener('click', (e) => {
            const modo = e.currentTarget.dataset.modo;
            const inp = document.getElementById('input-detalle-ocupado');
            if (modo === 'editar') {
                estado.detalleEditando = true;
                sincronizarEstadoBotonDetalle_();
                mostrarIndicadorEstado_('Editando detalle...', 'warn');
                if (inp) {
                    inp.focus();
                    inp.select();
                }
            } else {
                const det = inp ? inp.value : '';
                guardarEstadoDia_('OCUPADO', det);
            }
        });

        document.getElementById('input-detalle-ocupado')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.target.disabled) {
                e.preventDefault();
                guardarEstadoDia_('OCUPADO', e.target.value || '');
            }
        });

        cuerpo.querySelectorAll('[data-emp-chat]').forEach(btn => {
            btn.addEventListener('click', () => {
                desbloquearNotisYAudio_();
                const empId = btn.getAttribute('data-emp-chat');
                const contacto = resolverContactoValido_(empId);
                if (contacto) abrirConversacionContacto_(contacto);
            });
        });
    }

    function renderizarAsistenteFlotante_() {
        const cont = document.getElementById('sri-asistente-mensajes');
        if (!cont) return;

        const abiertos = (estado.pendientes || []).filter(p => !p.hecho);
        let resumenPendientes = '';

        if (abiertos.length > 0) {
            const topPendientes = abiertos
                .slice(0, 4)
                .map(p => `<li class="truncate">&bull; ${escapHtml_(p.texto)}</li>`)
                .join('');
            const extraTexto = abiertos.length > 4
                ? `<p class="text-[10px] text-emerald-700 mt-1">...y ${abiertos.length - 4} más en tu lista.</p>`
                : '';

            resumenPendientes = `
                <div class="mt-2.5 pt-2.5 border-t border-emerald-200/80 text-[11px] text-emerald-950">
                    <p class="font-bold mb-1">Tienes ${abiertos.length} pendiente${abiertos.length > 1 ? 's' : ''} abierto${abiertos.length > 1 ? 's' : ''}:</p>
                    <ul class="space-y-0.5 font-medium">${topPendientes}</ul>
                    ${extraTexto}
                </div>
            `;
        } else {
            resumenPendientes = `
                <div class="mt-2.5 pt-2.5 border-t border-emerald-200/80 text-[11px] font-semibold text-emerald-800">
                    No tienes pendientes abiertos por ahora. Dicta uno aquí abajo cuando gustes.
                </div>
            `;
        }

        if (!estado.mensajesIA || estado.mensajesIA.length === 0) {
            cont.innerHTML = `
                <div class="bg-emerald-50/85 border border-emerald-200/80 rounded-2xl p-3.5 text-xs text-stone-700 normal-case" style="text-transform:none;">
                    ¡Hola, Elena! Soy <strong>Norman</strong>, tu asistente. Aquí te llevo el pulso de tus pendientes y guardo las notas que me escribas.
                    ${resumenPendientes}
                </div>
            `;
            return;
        }

        cont.innerHTML = estado.mensajesIA.map(m => {
            const claseBurbuja = m.esMio
                ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                : 'mr-auto bg-emerald-50/95 border border-emerald-200/80 text-stone-800 rounded-2xl rounded-bl-xs';
            const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';
            const folioMsg = !m.esMio ? (m.folio || extraerFolioReunion_(m.texto)) : '';
            const accionSolicitudHtml = folioMsg
                ? `<div class="mt-2 pt-1.5 border-t border-emerald-200/80 flex justify-end">
                    <button type="button" data-ia-ir-solicitud="${escapHtml_(folioMsg)}"
                        class="px-2.5 py-1 rounded-lg bg-[#249444] hover:bg-[#1e7a37] text-white text-[10px] font-bold uppercase tracking-wide transition-colors cursor-pointer">
                        Abrir solicitud #${escapHtml_(folioMsg)}
                    </button>
                </div>`
                : '';

            return `
                <div class="max-w-[90%] px-3.5 py-2.5 shadow-2xs ${claseBurbuja}">
                    <p class="text-xs leading-relaxed whitespace-pre-wrap break-words normal-case" style="text-transform:none;">${escapHtml_(m.texto)}</p>
                    ${accionSolicitudHtml}
                    <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                </div>
            `;
        }).join('');

        cont.querySelectorAll('[data-ia-ir-solicitud]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                irAPantallaSolicitudReunion_(btn.getAttribute('data-ia-ir-solicitud'));
            });
        });

        cont.scrollTop = cont.scrollHeight;
    }

    async function manejarEnvioAsistente_(ev) {
        ev.preventDefault();
        desbloquearNotisYAudio_();
        const inp = document.getElementById('input-texto-asistente-sri');
        const txt = (inp?.value || '').trim();
        if (!txt || estado.enviandoIA) return;

        estado.enviandoIA = true;
        if (inp) {
            inp.value = '';
            setTimeout(() => inp.focus(), 0);
        }

        const chatIdVivo = obtenerChatIdVivo_('IA', null);
        estado.mensajesIA = [
            ...(estado.mensajesIA || []),
            {
                id: 'tmp_ia_' + Date.now(),
                chatId: chatIdVivo || null,
                canal: 'IA',
                rol: 'USER',
                texto: txt,
                fecha: new Date().toISOString(),
                esMio: true
            }
        ];
        renderizarAsistenteFlotante_();

        try {
            const res = await llamarAccion_('enviarMensajeChatSQL', {
                canal: 'IA',
                chatId: chatIdVivo || 0,
                texto: txt
            });
            if (res && res.success) {
                estado.sesionNoAutorizada = false;
                if (res.chatId) guardarChatIdVivo_('IA', null, res.chatId);
                await cargarConversacionIA_();
                renderizarAsistenteFlotante_();
            } else if (esRespuestaNoAutorizada_(res)) {
                detenerSondeoPorNoAutorizado_();
            }
        } catch (e) { } finally {
            estado.enviandoIA = false;
        }
    }

    async function cargarConversacionIA_() {
        if (estado.sesionNoAutorizada) return;
        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'IA',
            chatId: obtenerChatIdVivo_('IA', null) || 0
        });
        if (res && res.success) {
            estado.sesionNoAutorizada = false;
            if (res.chatId) guardarChatIdVivo_('IA', null, res.chatId);
            estado.mensajesIA = Array.isArray(res.mensajes) ? res.mensajes : [];
        } else if (esRespuestaNoAutorizada_(res)) {
            detenerSondeoPorNoAutorizado_();
        }
    }

    function abrirConversacionContacto_(contacto) {
        if (!contacto || !contacto.empNum) return;
        registrarChatEnBurbujas_(contacto, true);
        abrirBurbujaChat_(contacto.empNum);
    }

    async function cambiarTabCentro(tab) {
        estado.tabActiva = tab;
        estado.firmaCentroPrevio = '';
        renderizarCentro_();
        await sincronizarTodo_(false);
    }

    function mostrarCentroComunicacion(tab = 'chat') {
        montarLayoutPrincipal_();
        estado.tabActiva = tab;
        const centro = document.getElementById('sri-centro-comunicacion');
        if (centro) {
            centro.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            centro.classList.add('ring-2', 'ring-[#249444]/40');
            setTimeout(() => centro.classList.remove('ring-2', 'ring-[#249444]/40'), 900);
        }
        cambiarTabCentro(tab);
    }

    async function abrirAsistenteFlotante() {
        montarLayoutPrincipal_();
        const pop = document.getElementById('sri-asistente-popover');
        if (!pop) return;
        estado.asistenteAbierto = true;
        estado.hintAsistenteVisible = false;
        actualizarHintAsistente_();
        pop.classList.remove('hidden');
        await cargarConversacionIA_();
        renderizarAsistenteFlotante_();
    }

    function cerrarAsistenteFlotante() {
        const pop = document.getElementById('sri-asistente-popover');
        if (pop) pop.classList.add('hidden');
        estado.asistenteAbierto = false;
        actualizarHintAsistente_();
    }

    function alternarAsistenteFlotante() {
        if (estado.asistenteAbierto) {
            cerrarAsistenteFlotante();
        } else {
            abrirAsistenteFlotante();
        }
    }

    function calcularFirmaCentro_() {
        const act = (estado.conectados || [])
            .map(c => {
                const nl = String(estado.burbujaActivaEmp) === String(c.empNum) ? 0 : (c.noLeidos || 0);
                return `${c.empNum}:${c.estadoDia}:${c.detalleEstado || ''}:${nl}`;
            })
            .join('|');
        const des = (estado.noConectados || [])
            .map(c => {
                const nl = String(estado.burbujaActivaEmp) === String(c.empNum) ? 0 : (c.noLeidos || 0);
                return `${c.empNum}:${c.estadoDia}:${c.detalleEstado || ''}:${nl}`;
            })
            .join('|');
        return `${estado.miEstado}::${estado.miDetalle}::${act}::${des}`;
    }

    function ajustarRitmoSondeo_() {
        if (estado.sesionNoAutorizada) return;
        const objetivoMs = estado.burbujaActivaEmp ? POLL_BURBUJA_ABIERTA_MS : POLL_INTERVAL_MS;
        if (estado.pollTimer && estado.pollIntervaloActualMs === objetivoMs) return;
        if (estado.pollTimer) clearInterval(estado.pollTimer);
        estado.pollIntervaloActualMs = objetivoMs;
        estado.pollTimer = setInterval(() => {
            sincronizarTodo_(true);
        }, objetivoMs);
    }

    async function sincronizarTodo_(permitirToastNuevo = true) {
        if (estado.cargando && (Date.now() - (estado.cargandoDesdeTs || 0)) < 12000) return;
        if (estado.sesionNoAutorizada || Date.now() < (estado.bloqueadoHastaTs || 0)) return;
        const payload = obtenerPayloadSesion_();
        if (!payload.usuario) return;

        estado.cargando = true;
        estado.cargandoDesdeTs = Date.now();
        try {
            const res = await llamarAccion_('obtenerResumenChatYNotisSQL', {});
            if (!res || !res.success) {
                if (esRespuestaNoAutorizada_(res)) {
                    detenerSondeoPorNoAutorizado_();
                    return;
                }
                if (res && esErrorRateLimit_(res.message)) activarEnfriamientoRateLimit_(10000);
                return;
            }

            estado.sesionNoAutorizada = false;

            const proteccionCambioReciente = (Date.now() - (estado.ultimoCambioLocalTs || 0)) < PROTECCION_ESTADO_MS;
            const inputDetalleActivo = document.activeElement && document.activeElement.id === 'input-detalle-ocupado';
            if (!estado.cambiandoEstado && !estado.estadoPendienteCola && !inputDetalleActivo && !estado.detalleEditando && !proteccionCambioReciente) {
                estado.miEstado = normalizarEstadoDia_(res.miEstado || 'DISPONIBLE');
                estado.miDetalle = estado.miEstado === 'OCUPADO' ? String(res.miDetalle || '').trim() : '';
                actualizarBarraMiEstadoVisual_();
            }

            if (Array.isArray(res.notificaciones)) {
                res.notificaciones.forEach(n => {
                    const txtNoti = String(n?.texto || '').trim();
                    const esNotiReunion = txtNoti.includes('[PENDIENTE_REUNION');
                    if (esNotiReunion && !n.leido) {
                        incorporarAvisoReunionNormanYPendientes_(txtNoti, { sonar: permitirToastNuevo });
                    }
                });
            }

            const listaContactos = Array.isArray(res.contactos) ? res.contactos.map(normalizarContacto_) : [];
            if (estado.burbujaActivaEmp) {
                const actId = String(estado.burbujaActivaEmp).trim();
                listaContactos.forEach(c => {
                    if (String(c.empNum).trim() === actId && (Number(c.noLeidos) || 0) > 0) {
                        c.noLeidos = 0;
                    }
                });
            }

            const mapaNoLeidosActual = {};
            listaContactos.forEach(c => {
                mapaNoLeidosActual[String(c.empNum)] = Number(c.noLeidos) || 0;
            });

            let contactoMensajeNuevo = null;
            if (permitirToastNuevo && estado.noLeidosPorContactoPrev) {
                for (const c of listaContactos) {
                    const idC = String(c.empNum);
                    const nlActual = Number(c.noLeidos) || 0;
                    const nlPrev = Number(estado.noLeidosPorContactoPrev[idC]) || 0;
                    const firmaMsg = `${c.ultimoMensaje || ''}::${c.ultimaFecha || ''}`;
                    const firmaPrev = estado.ultimoMensajeEntrantePorEmp[idC] || '';

                    if (!c.ultimoMio && c.ultimoMensaje && (nlActual > nlPrev || (nlActual > 0 && firmaMsg !== firmaPrev))) {
                        contactoMensajeNuevo = c;
                        break;
                    }
                }
            }

            listaContactos.forEach(c => {
                const idC = String(c.empNum);
                if (!c.ultimoMio && c.ultimoMensaje) {
                    estado.ultimoMensajeEntrantePorEmp[idC] = `${c.ultimoMensaje}::${c.ultimaFecha || ''}`;
                }
            });
            estado.noLeidosPorContactoPrev = mapaNoLeidosActual;

            estado.contactos = listaContactos;
            estado.conectados = Array.isArray(res.conectados)
                ? res.conectados.map(c => {
                    const norm = normalizarContacto_(c);
                    if (estado.burbujaActivaEmp && String(norm.empNum).trim() === String(estado.burbujaActivaEmp).trim()) {
                        norm.noLeidos = 0;
                    }
                    return norm;
                })
                : [];
            estado.noConectados = Array.isArray(res.noConectados)
                ? res.noConectados.map(c => {
                    const norm = normalizarContacto_(c);
                    if (estado.burbujaActivaEmp && String(norm.empNum).trim() === String(estado.burbujaActivaEmp).trim()) {
                        norm.noLeidos = 0;
                    }
                    return norm;
                })
                : [];

            const sumaNoLeidos = estado.contactos.reduce((acc, c) => acc + (Number(c.noLeidos) || 0), 0);
            estado.contadores.chat = sumaNoLeidos;
            estado.contadores.asistente = Number(res.contadores?.asistente) || 0;
            recalcularContadorCampanita_();
            sincronizarAvisosConCampanita_();

            actualizarBadges_();

            if (contactoMensajeNuevo) {
                mostrarToastNotificacion_(
                    contactoMensajeNuevo.nombre || `Empleado ${contactoMensajeNuevo.empNum}`,
                    contactoMensajeNuevo.ultimoMensaje,
                    {
                        tag: 'sri-chat-' + String(contactoMensajeNuevo.empNum),
                        sonido: 'noti',
                        onClick: () => {
                            registrarChatEnBurbujas_(contactoMensajeNuevo, true);
                            abrirBurbujaChat_(contactoMensajeNuevo.empNum);
                        }
                    }
                );
            }

            guardarResumenCache_(res);

            estado.contactos.forEach(c => {
                if (c.chatId) guardarChatIdVivo_('HUMANO', c.empNum, c.chatId);
            });

            sincronizarDatosBurbujasDesdeContactos_();

            estado.contactos.forEach(c => {
                if ((Number(c.noLeidos) || 0) > 0) {
                    registrarChatEnBurbujas_(c, false);
                }
            });

            const idsActivosAhora = estado.conectados.map(c => String(c.empNum)).sort().join(',');

            if (estado.idsActivosPrevios !== null && permitirToastNuevo) {
                const setPrevio = new Set(estado.idsActivosPrevios.split(',').filter(Boolean));
                const setActual = new Set(estado.conectados.map(c => String(c.empNum)));

                const recienConectado = estado.conectados.find(c => !setPrevio.has(String(c.empNum)));
                const idDesconectado = !recienConectado
                    ? Array.from(setPrevio).find(id => !setActual.has(id))
                    : null;

                if (recienConectado) {
                    const firmaConn = `conectado:${recienConectado.empNum}`;
                    if (firmaConn !== ultimoAvisoConexionFirma_) {
                        ultimoAvisoConexionFirma_ = firmaConn;
                        mostrarAvisoConexionAsistente_(recienConectado, 'conectado');
                        setTimeout(() => {
                            if (ultimoAvisoConexionFirma_ === firmaConn) ultimoAvisoConexionFirma_ = '';
                        }, 4000);
                    }
                } else if (idDesconectado) {
                    const personaSalio = estado.noConectados.find(c => String(c.empNum) === idDesconectado)
                        || estado.contactos.find(c => String(c.empNum) === idDesconectado);
                    if (personaSalio) {
                        const firmaDesc = `desconectado:${personaSalio.empNum}`;
                        if (firmaDesc !== ultimoAvisoConexionFirma_) {
                            ultimoAvisoConexionFirma_ = firmaDesc;
                            mostrarAvisoConexionAsistente_(personaSalio, 'desconectado');
                            setTimeout(() => {
                                if (ultimoAvisoConexionFirma_ === firmaDesc) ultimoAvisoConexionFirma_ = '';
                            }, 4000);
                        }
                    }
                }
            }
            estado.idsActivosPrevios = idsActivosAhora;

            if ((Number(estado.contadores.asistente) || 0) > 0 && !estado.asistenteAbierto) {
                estado.hintAsistenteVisible = true;
                actualizarHintAsistente_();
                programarOcultadoHint_(7500);
            }

            if (estado.asistenteAbierto && (Number(estado.contadores.asistente) || 0) > 0) {
                await cargarConversacionIA_();
                renderizarAsistenteFlotante_();
            }

            renderizarBurbujasFlotantes_();

            if (estado.burbujaActivaEmp) {
                const activaStr = String(estado.burbujaActivaEmp).trim();
                const contactoAct = resolverContactoValido_(activaStr);
                if (contactoAct && contactoAct.ultimoMensaje && !contactoAct.ultimoMio) {
                    const previa = estado.mensajesBurbuja || [];
                    const actualizada = anexarUltimoMensajeRecibidoSiFalta_(activaStr, previa, contactoAct);
                    if (firmaMensajes_(previa) !== firmaMensajes_(actualizada)) {
                        estado.mensajesBurbuja = actualizada;
                        guardarHistorialCache_(activaStr, estado.mensajesBurbuja);
                        const inputActivo = document.activeElement && document.activeElement.id === 'input-texto-burbuja-sri';
                        renderizarPopoverBurbuja_(contactoAct, inputActivo);
                    }
                }
                cargarConversacionBurbuja_(activaStr);
            }

            if (estado.esIndex && !inputDetalleActivo && !estado.detalleEditando && estado.tabActiva === 'chat') {
                const firmaActual = calcularFirmaCentro_();
                if (firmaActual !== estado.firmaCentroPrevio) {
                    estado.firmaCentroPrevio = firmaActual;
                    renderizarCentro_();
                }
            }
        } catch (e) {
            if (esErrorRateLimit_(e)) activarEnfriamientoRateLimit_(10000);
        } finally {
            estado.cargando = false;
            estado.cargandoDesdeTs = 0;
        }
    }

    function iniciar_() {
        if (window.__sriChatPanelIniciado) return;
        window.__sriChatPanelIniciado = true;
        if (window.location.pathname.toLowerCase().includes('login.html')) return;
        inicializarIndicadorPestana_();
        cargarChatsAbiertosStorage_();
        cargarChatIdsStorage_();
        cargarPendientes_();
        cargarAvisosNorman_();
        const hayCache = cargarResumenCache_();
        montarLayoutPrincipal_();
        actualizarBadges_();
        sincronizarAvisosConCampanita_();
        renderizarBurbujasFlotantes_();
        if (estado.esIndex) {
            if (hayCache) estado.firmaCentroPrevio = calcularFirmaCentro_();
            renderizarCentro_();
        }
        renderizarAsistenteFlotante_();

        sincronizarTodo_(false);
        registrarIngresoChatInmediato_(false);

        setTimeout(() => dispararRecordatorioGranito_(), 3500);

        if (estado.recordatorioGranitoTimer) clearInterval(estado.recordatorioGranitoTimer);
        estado.recordatorioGranitoTimer = setInterval(() => {
            dispararRecordatorioGranito_();
        }, 45000);

        ajustarRitmoSondeo_();

        document.addEventListener('pointerdown', desbloquearNotisYAudio_, { passive: true });
        document.addEventListener('keydown', desbloquearNotisYAudio_, { passive: true });

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                estado.bloqueadoHastaTs = 0;
                sincronizarTodo_(true);
            }
        });

        window.addEventListener('focus', () => {
            estado.bloqueadoHastaTs = 0;
            sincronizarTodo_(true);
        });

        window.addEventListener('storage', (ev) => {
            if (ev.key === FLAG_PRESENCIA_DIRTY && ev.newValue && ev.newValue !== estado.ultimoFlagPresenciaVisto) {
                estado.ultimoFlagPresenciaVisto = ev.newValue;
                estado.bloqueadoHastaTs = 0;
                sincronizarTodo_(true);
            }
        });
    }

    window.SriComunicacionPanel = {
        abrirChat: () => mostrarCentroComunicacion('chat'),
        abrirPendientes: () => mostrarCentroComunicacion('pendientes'),
        abrirNotificaciones: () => {
            const np = notisPanel_();
            if (np && typeof np.alternarPanel === 'function') {
                np.alternarPanel(obtenerAvisosFormateados_());
            }
        },
        irASolicitudReunion: irAPantallaSolicitudReunion_,
        marcarLeidosNorman: marcarAvisosNormanLeidos_,
        eliminarAvisoNorman: eliminarAvisoNorman_,
        limpiarAvisosNorman: limpiarAvisosNorman_,
        registrarAvisoNorman: registrarAvisoNorman_,
        notificarSolicitudReunion: (texto, sonar = true) => incorporarAvisoReunionNormanYPendientes_(texto, { sonar }),
        probarSonidoNoti: reproducirSonidoNoti_,
        solicitarPermisos: desbloquearNotisYAudio_,
        abrirAsistente: abrirAsistenteFlotante,
        cerrarAsistente: cerrarAsistenteFlotante,
        abrirBurbuja: abrirBurbujaChat_,
        recordarPendiente: dispararRecordatorioGranito_,
        probarAvisoConexion: (nombre = 'Compañero de prueba') => mostrarAvisoConexionAsistente_({ empNum: '0', nombre }),
        registrarIngreso: () => registrarIngresoChatInmediato_(true),
        registrarSalida: registrarSalidaChatInmediata_,
        refrescar: refrescarManualCentro_,
        sincronizar: () => sincronizarTodo_(true)
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar_);
    } else {
        iniciar_();
    }
})();