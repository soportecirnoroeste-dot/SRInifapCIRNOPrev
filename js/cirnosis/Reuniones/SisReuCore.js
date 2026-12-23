(function (window) {
    'use strict';

    const STORAGE_PREFIX = 'sri_sisreu_cache_';
    const MAX_INT = 2147483647;

    const state = {
        contexto: {
            subId: '',
            titulo: 'Reuniones',
            claveDep: '7',
            claveDepUsuario: '',
            noEmp: '',
            nombreEmp: '',
            regId: '',
            cenId: '',
            modoVista: 'AUTO',
            nivelAcceso: 2,
            puedeResponder: false,
            puedeVerLifesize: false,
            esAtendedor: false,
            esSolicitante: true,
            permisos: { nivel: 2, ver: true, agregar: true, editar: false, eliminar: false, lifesize: false, puedeGuardar: true }
        },
        catalogoParticipantes: [],
        participantesSeleccionados: [],
        reuniones: [],
        solicitudActiva: null,
        tabActiva: 'SOLICITUDES',
        tabAtencion: 'LISTADO',
        editandoId: null,
        folioFoco: '',
        filtroTexto: '',
        filtroEstatus: 'TODOS'
    };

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
        if (A) {
            A.setItem(clave, valor);
            return;
        }
        try { sessionStorage.setItem(clave, String(valor ?? '')); } catch (_) { }
    }

    function borrarNs_(clave) {
        const A = storageNs_();
        if (A) {
            A.removeItem(clave, { removeLegacy: false });
            return;
        }
        try { sessionStorage.removeItem(clave); } catch (_) { }
    }

    function normalizarEnteroSeguro_(val) {
        const n = parseInt(String(val ?? '').trim(), 10);
        if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_INT) return 0;
        return n;
    }

    function sanitizarParticipantes_(lista = []) {
        const vistos = new Set();
        const limpios = [];
        for (const p of (lista || [])) {
            const raw = typeof p === 'object' ? p?.empNum : p;
            const num = normalizarEnteroSeguro_(raw);
            if (!num || vistos.has(num)) continue;
            vistos.add(num);
            limpios.push(num);
        }
        return limpios;
    }

    function getStorageKey_() {
        const emp = String(state.contexto.noEmp || 'anon').trim();
        const dep = String(state.contexto.claveDep || '7').trim();
        return `${STORAGE_PREFIX}${dep}_${emp}`;
    }

    function guardarCacheLocal_() {
        const key = getStorageKey_();
        try {
            localStorage.setItem(key, JSON.stringify(state.reuniones));
        } catch (err) {
            console.warn('SisReuCore: no se pudo guardar caché local:', err);
        }
        try {
            if (window.SriAislamiento?.setItem) {
                window.SriAislamiento.setItem(key, JSON.stringify(state.reuniones));
            }
        } catch (_) { }
    }

    function cargarCacheLocal_() {
        const key = getStorageKey_();
        try {
            const raw = localStorage.getItem(key);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (err) {
            console.warn('SisReuCore: no se pudo leer caché local:', err);
        }
        try {
            const rawNs = leerNs_(key);
            if (!rawNs) return [];
            const parsedNs = JSON.parse(rawNs);
            return Array.isArray(parsedNs) ? parsedNs : [];
        } catch (_) {
            return [];
        }
    }

    function limpiarCacheLocal_() {
        const key = getStorageKey_();
        state.reuniones = [];
        try { localStorage.removeItem(key); } catch (_) { }
        borrarNs_(key);
    }

    async function llamarApiReuniones_(payload = {}) {
        if (window.API && typeof window.API.reuniones === 'function') {
            return await window.API.reuniones(payload);
        }
        return null;
    }

    function extraerUrlSalaDesdeAdjunto_(contenidoAdj) {
        const txt = String(contenidoAdj || '');
        if (!txt) return '';
        const loc = txt.match(/LOCATION:([^\r\n]+)/i);
        if (loc && loc[1]) return loc[1].trim();
        const url = txt.match(/https?:\/\/[^\s\\]+lifesize[^\s\\]*/i);
        return url ? url[0].trim() : '';
    }

    function normalizarRegistro_(r) {
        if (!r || typeof r !== 'object') return r;
        const idNorm = r.SRISReuId ?? r.reuId ?? r.folio ?? r.id ?? '';
        const respTxt = String(
            r.respuestaSolicitud ??
            r.SRISRDtSRes ??
            r.SRISRDtSResp ??
            r.observacionSistemas ??
            r.acuerdos ??
            ''
        ).trim();
        const adjTxt = String(
            r.adjunto ??
            r.SRISRDtSAdj ??
            ''
        ).trim();

        return {
            ...r,
            id: idNorm,
            SRISReuId: idNorm,
            solicitanteEmpNum: String(r.solicitanteEmpNum ?? r.SRIEmpNum ?? '').trim(),
            solicitanteNombre: String(r.nombreSolicitante ?? r.solicitanteNombre ?? r.NombreSolicitante ?? '').trim(),
            asunto: String(r.asunto ?? r.titulo ?? r.SRISReuAsu ?? '').trim(),
            titulo: String(r.titulo ?? r.asunto ?? r.SRISReuAsu ?? '').trim(),
            fecha: String(r.fecha ?? r.SRISReuFec ?? '').trim(),
            horaInicio: String(r.horaInicio ?? r.SRISReuHrI ?? '').trim(),
            horaFin: String(r.horaFin ?? r.SRISReuHrF ?? '').trim(),
            estatus: String(r.estatus ?? r.SRISReuSts ?? 'SOLICITADA').trim().toUpperCase(),
            acuerdos: respTxt,
            respuestaSolicitud: respTxt,
            adjunto: adjTxt,
            participantesTexto: String(r.participantesTexto ?? '').trim(),
            salaUrl: String(r.salaUrl ?? r.urlLifesize ?? r.enlaceLifesize ?? '').trim()
        };
    }

    function extraerArregloSolicitudes_(resp) {
        if (!resp) return null;
        if (Array.isArray(resp)) return resp.map(normalizarRegistro_);
        if (Array.isArray(resp.data)) return resp.data.map(normalizarRegistro_);
        return null;
    }

    function obtenerFolioRegistro_(reg) {
        if (window.SisReuCasc && typeof window.SisReuCasc.obtenerFolioRegistro_ === 'function') {
            return window.SisReuCasc.obtenerFolioRegistro_(reg);
        }
        if (!reg || typeof reg !== 'object') return '';
        const raw = reg.SRISReuId ?? reg.reuId ?? reg.folio ?? reg.id ?? '';
        return String(raw).trim().replace(/^#/, '');
    }

    function esRegistroVencido_(reg) {
        if (!reg) return false;
        if (window.SisReuCasc && typeof window.SisReuCasc.esRegistroVencido_ === 'function') {
            return window.SisReuCasc.esRegistroVencido_(reg);
        }
        return String(reg.estatus || '').trim().toUpperCase() === 'VENCIDA';
    }

    function conciliarEstadoExterno_() {
        if (!window.SriSoReuPanel) return;
        if (typeof window.SriSoReuPanel.conciliarPendientesPorEstatus === 'function') {
            window.SriSoReuPanel.conciliarPendientesPorEstatus(state.reuniones);
        }
    }

    function seleccionarSolicitudPorFolio_(folio) {
        const clave = String(folio || '').trim().replace(/^#/, '');
        if (!clave) {
            state.solicitudActiva = null;
            return null;
        }
        const encontrada = (state.reuniones || []).find((r) => {
            const idReg = obtenerFolioRegistro_(r);
            return idReg === clave || String(r?.id ?? '').trim() === clave;
        }) || null;

        if (encontrada && esRegistroVencido_(encontrada)) {
            state.solicitudActiva = null;
            state.editandoId = null;
            return null;
        }

        state.solicitudActiva = encontrada;
        if (encontrada) {
            state.editandoId = encontrada.id ?? obtenerFolioRegistro_(encontrada);
        }
        return encontrada;
    }

    function resolverNivelSubmodulo_(opts = {}, permNorm = {}) {
        const dep = String(opts.claveDep || state.contexto.claveDep || '7').trim();
        const sub = String(opts.subId || state.contexto.subId || '3').trim();

        const permMapa = window.AppPermisos && typeof window.AppPermisos.obtenerPermiso === 'function'
            ? window.AppPermisos.obtenerPermiso(dep, sub)
            : null;

        const nivelDirecto = Number(
            opts.permisos?.nivper ??
            opts.permisos?.nivPer ??
            opts.permisos?.nivel ??
            permMapa?.nivper ??
            permMapa?.nivPer ??
            permMapa?.nivel ??
            permNorm.nivel ??
            0
        ) || 0;

        if (nivelDirecto > 0) return nivelDirecto;
        if (permNorm.eliminar || permNorm.editar) return 3;
        return 2;
    }

    function resolverParticipanteDesdeEntrada_(entrada) {
        const raw = String(entrada || '').trim();
        if (!raw) return null;

        const matchPrefijo = raw.match(/^(\d+)\s*[-–—:]/);
        const claveCandidata = matchPrefijo ? matchPrefijo[1].trim() : raw;

        const porExacto = state.catalogoParticipantes.find(
            (p) => String(p.empNum).trim() === claveCandidata ||
                String(p.nombre).trim().toLowerCase() === raw.toLowerCase() ||
                `${String(p.empNum).trim()} - ${String(p.nombre).trim()}`.toLowerCase() === raw.toLowerCase()
        );
        if (porExacto) return porExacto;

        const filtrados = window.SisReuCasc
            ? window.SisReuCasc.filtrarParticipantesPorTexto_(state.catalogoParticipantes, raw)
            : state.catalogoParticipantes.filter(
                (p) => String(p.empNum).toLowerCase().includes(raw.toLowerCase()) ||
                    String(p.nombre).toLowerCase().includes(raw.toLowerCase())
            );

        return filtrados.length === 1 ? filtrados[0] : null;
    }

    function agregarParticipante_(entrada) {
        const participante = resolverParticipanteDesdeEntrada_(entrada);
        if (!participante) return null;

        const clave = String(participante.empNum || '').trim();
        if (!clave) return null;

        if (!state.participantesSeleccionados.some((p) => p.empNum === clave)) {
            state.participantesSeleccionados.push({
                empNum: clave,
                nombre: participante.nombre
            });
            state.participantesSeleccionados = window.SisReuCasc
                ? window.SisReuCasc.ordenarParticipantesAlfabetico_(state.participantesSeleccionados)
                : state.participantesSeleccionados;
        }
        return participante;
    }

    function quitarParticipante_(empNum) {
        const clave = String(empNum || '').trim();
        state.participantesSeleccionados = state.participantesSeleccionados.filter((p) => p.empNum !== clave);
        return state.participantesSeleccionados;
    }

    function limpiarParticipantes_() {
        state.participantesSeleccionados = [];
    }

    function validarSolicitudReunion_(datos) {
        const asunto = String(datos.asunto || datos.titulo || '').trim();
        const fecha = String(datos.fecha || '').trim();
        const horaInicio = String(datos.horaInicio || '').trim();
        const horaFin = String(datos.horaFin || '').trim();

        if (!asunto) return { valido: false, mensaje: 'Ingresa el asunto de la reunión.' };
        if (!fecha) return { valido: false, mensaje: 'Selecciona la fecha de la reunión.' };
        if (!horaInicio) return { valido: false, mensaje: 'Indica la hora de inicio.' };
        if (!horaFin) return { valido: false, mensaje: 'Indica la hora fin.' };
        if (horaFin <= horaInicio) return { valido: false, mensaje: 'La hora fin debe ser mayor que la hora de inicio.' };

        return { valido: true, mensaje: '' };
    }

    function validarDatosReunion_(datos) {
        const titulo = String(datos.titulo || datos.asunto || '').trim();
        const fecha = String(datos.fecha || '').trim();
        const horaInicio = String(datos.horaInicio || '').trim();

        if (!titulo) return { valido: false, mensaje: 'Ingresa el asunto o título de la reunión.' };
        if (!fecha) return { valido: false, mensaje: 'Selecciona la fecha de la reunión.' };
        if (!horaInicio) return { valido: false, mensaje: 'Indica la hora de inicio.' };

        return { valido: true, mensaje: '' };
    }

    function anunciarAtencionSolicitante_(reg, estatusFinal) {
        const folio = obtenerFolioRegistro_(reg);
        if (!folio) return;

        const asunto = String(reg?.asunto || reg?.titulo || 'Reunión').trim();
        const est = String(estatusFinal || reg?.estatus || 'PROGRAMADA').trim().toUpperCase();
        const etiqueta = est === 'CANCELADA'
            ? 'rechazada/cancelada'
            : (est === 'EFECTUADA' ? 'marcada como efectuada' : 'programada');

        const claveDedup = `sri_reu_at_noti_${folio}_${est}`;
        if (leerNs_(claveDedup) === '1') return;
        escribirNs_(claveDedup, '1');

        const textoAviso = `[ATENDIDA_REUNION #${folio}] Tu solicitud #${folio} (${asunto}) fue ${etiqueta}.`;

        if (window.SriSoReuPanel && typeof window.SriSoReuPanel.incorporarAviso === 'function') {
            window.SriSoReuPanel.incorporarAviso(textoAviso, {
                sonar: true,
                titulo: 'Norman • Solicitud atendida',
                accion: 'solicitud',
                folio,
                estatus: est
            });
        } else {
            window.SriNotisPanel?.preparar?.();
            window.SriNotisPanel?.reproducirNoti?.();
        }

        window.SriNotisPanel?.notificarEscritorio?.('Norman • Solicitud atendida', textoAviso, {
            tag: `reu-at-${folio}-${est}`,
            onClick: () => window.SriSoReuPanel?.irA?.(folio)
        });
    }

    async function inicializar_(opts = {}) {
        const permNorm = window.SisReuCasc
            ? window.SisReuCasc.normalizarPermisos_(opts.permisos)
            : { nivel: 2, ver: true, agregar: true, editar: false, eliminar: false, lifesize: false, puedeGuardar: true };

        let folioDetectado = String(opts.reuId || '').trim().replace(/^#/, '');
        if (!folioDetectado && typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search || '');
            const hashMatch = String(window.location.hash || '').match(/^#reu-(\d+)$/);
            folioDetectado = String(
                params.get('reuId') ||
                (hashMatch ? hashMatch[1] : '') ||
                leerNs_('sri_reu_foco_id') ||
                ''
            ).trim().replace(/^#/, '');
        }

        const nivelResuelto = resolverNivelSubmodulo_(opts, permNorm);
        const puedeResponder = window.SisReuCasc
            ? window.SisReuCasc.puedeResponderSolicitud_(nivelResuelto)
            : (nivelResuelto >= 3 && nivelResuelto <= 5);
        const puedeVerLifesize = window.SisReuCasc
            ? window.SisReuCasc.puedeVerLifesize_(nivelResuelto)
            : (nivelResuelto > 3);
        const esAtendedor = puedeResponder || Boolean(folioDetectado);

        const regSolicitante = String(opts.regId ?? window.usuarioActivo?.SRIRegId ?? '').trim();
        const cenSolicitante = String(opts.cenId ?? window.usuarioActivo?.SRICenId ?? '').trim();

        state.contexto = {
            subId: String(opts.subId || '').trim(),
            titulo: String(opts.titulo || 'Reuniones').trim() || 'Reuniones',
            claveDep: String(opts.claveDep || '7').trim(),
            claveDepUsuario: String(opts.claveDepUsuario || '').trim(),
            noEmp: String(opts.noEmp || '').trim(),
            nombreEmp: String(opts.nombreEmp || '').trim(),
            regId: regSolicitante,
            cenId: cenSolicitante,
            modoVista: esAtendedor ? 'ATENCION' : 'SOLICITANTE',
            nivelAcceso: nivelResuelto,
            puedeResponder,
            puedeVerLifesize,
            esAtendedor,
            esSolicitante: !esAtendedor,
            permisos: {
                ...permNorm,
                nivel: nivelResuelto,
                ver: true,
                agregar: true,
                editar: puedeResponder,
                eliminar: nivelResuelto >= 4 || Boolean(permNorm.eliminar),
                lifesize: puedeVerLifesize,
                puedeGuardar: true
            }
        };

        state.editandoId = null;
        state.solicitudActiva = null;
        state.tabActiva = 'SOLICITUDES';
        state.tabAtencion = 'LISTADO';
        state.participantesSeleccionados = [];
        state.reuniones = cargarCacheLocal_().map(normalizarRegistro_);

        if (window.SisReuCasc && typeof window.SisReuCasc.obtenerParticipantesRegional_ === 'function') {
            state.catalogoParticipantes = await window.SisReuCasc.obtenerParticipantesRegional_(
                state.contexto.regId,
                state.contexto.noEmp
            ).catch(() => []);
        } else {
            state.catalogoParticipantes = [];
        }

        const empNumInt = normalizarEnteroSeguro_(state.contexto.noEmp);
        const regIdInt = normalizarEnteroSeguro_(state.contexto.regId);

        const accionLista = state.contexto.esAtendedor ? 'LISTAR_SISTEMAS' : 'LISTAR_SOLICITANTE';
        const respLista = await llamarApiReuniones_({
            accion: accionLista,
            empNum: empNumInt,
            regId: regIdInt,
            estatus: 'TODOS'
        }).catch(() => null);

        const arrLista = extraerArregloSolicitudes_(respLista);
        if (Array.isArray(arrLista)) {
            if (arrLista.length === 0) limpiarCacheLocal_();
            else {
                state.reuniones = arrLista;
                guardarCacheLocal_();
            }
        }

        conciliarEstadoExterno_();

        state.folioFoco = folioDetectado;
        if (folioDetectado) {
            seleccionarSolicitudPorFolio_(folioDetectado);
            borrarNs_('sri_reu_foco_id');
            borrarNs_('sri_reu_abrir_modulo');
        }

        return state;
    }

    async function solicitarReunion_(payload) {
        if (!state.contexto.permisos.agregar) {
            return { ok: false, mensaje: 'No tienes permiso para solicitar reuniones.' };
        }

        const validacion = validarSolicitudReunion_(payload);
        if (!validacion.valido) {
            return { ok: false, mensaje: validacion.mensaje };
        }

        const participantesLista = Array.isArray(payload.participantes) && payload.participantes.length > 0
            ? payload.participantes
            : state.participantesSeleccionados.map((p) => ({ empNum: p.empNum, nombre: p.nombre }));

        const empNumInt = normalizarEnteroSeguro_(state.contexto.noEmp);
        const regIdInt = normalizarEnteroSeguro_(state.contexto.regId);
        const cenIdInt = normalizarEnteroSeguro_(state.contexto.cenId);

        const respApi = await llamarApiReuniones_({
            accion: 'SOLICITAR',
            solicitanteEmpNum: empNumInt,
            empAutor: empNumInt,
            regId: regIdInt,
            cenId: cenIdInt,
            asunto: String(payload.asunto || payload.titulo).trim(),
            fecha: String(payload.fecha).trim(),
            horaInicio: String(payload.horaInicio).trim(),
            horaFin: String(payload.horaFin).trim(),
            estatus: 'SOLICITADA',
            participantes: sanitizarParticipantes_(participantesLista)
        }).catch((err) => ({ success: false, message: err?.message || 'Error al guardar en SQL Server.' }));

        if (!respApi) {
            return { ok: false, mensaje: 'No se recibió respuesta del servidor al enviar la solicitud.' };
        }
        if (respApi.success === false || Number(respApi.status) >= 400) {
            return {
                ok: false,
                mensaje: respApi.message || `Error del servidor (${respApi.status || 500}) al enviar la solicitud.`
            };
        }

        state.participantesSeleccionados = [];

        const respLista = await llamarApiReuniones_({
            accion: 'LISTAR_SOLICITANTE',
            empNum: empNumInt,
            regId: regIdInt,
            estatus: 'TODOS'
        }).catch(() => null);

        const arrLista = extraerArregloSolicitudes_(respLista);
        if (Array.isArray(arrLista)) {
            if (arrLista.length === 0) limpiarCacheLocal_();
            else {
                state.reuniones = arrLista;
                guardarCacheLocal_();
            }
        }

        conciliarEstadoExterno_();

        return {
            ok: true,
            mensaje: respApi?.message || 'Solicitud de reunión enviada correctamente.'
        };
    }

    async function guardarReunion_(payload) {
        if (!state.contexto.esAtendedor) {
            return solicitarReunion_(payload);
        }

        if (state.solicitudActiva && esRegistroVencido_(state.solicitudActiva)) {
            const folio = obtenerFolioRegistro_(state.solicitudActiva);
            return {
                ok: false,
                mensaje: `La solicitud${folio ? ` #${folio}` : ''} está VENCIDA y ya no se puede atender.`
            };
        }

        const validacion = validarDatosReunion_(payload);
        if (!validacion.valido) {
            return { ok: false, mensaje: validacion.mensaje };
        }

        const baseActiva = state.solicitudActiva || {};
        const folioActual = state.editandoId || obtenerFolioRegistro_(baseActiva) || 0;
        const empNumInt = normalizarEnteroSeguro_(state.contexto.noEmp);
        const regIdInt = normalizarEnteroSeguro_(baseActiva.regId ?? state.contexto.regId);
        const cenIdInt = normalizarEnteroSeguro_(baseActiva.cenId ?? state.contexto.cenId);
        const estatusUpper = String(payload.estatus || baseActiva.estatus || 'PROGRAMADA').trim().toUpperCase();

        const accionSql = estatusUpper === 'CANCELADA'
            ? 'CANCELAR'
            : (estatusUpper === 'EFECTUADA' ? 'EFECTUAR' : 'PROGRAMAR');

        const participantesLista = Array.isArray(payload.participantes) && payload.participantes.length > 0
            ? payload.participantes
            : state.participantesSeleccionados.map((p) => ({ empNum: p.empNum, nombre: p.nombre }));

        const respuestaLimpias = state.contexto.puedeResponder
            ? String(payload.acuerdos ?? payload.respuesta ?? '').trim()
            : '';
        const adjuntoLimpio = state.contexto.puedeResponder
            ? String(payload.adjunto ?? baseActiva.adjunto ?? '').trim()
            : '';

        const salaExtraida = extraerUrlSalaDesdeAdjunto_(adjuntoLimpio);
        const salaUrlFinal = String(
            payload.salaUrl ||
            baseActiva.salaUrl ||
            salaExtraida ||
            ''
        ).trim();

        if (accionSql === 'PROGRAMAR' && !adjuntoLimpio && !salaUrlFinal) {
            return {
                ok: false,
                mensaje: 'Debes adjuntar el archivo (.ics) o indicar el enlace o sala virtual para programar la reunión.'
            };
        }

        const respApi = await llamarApiReuniones_({
            accion: accionSql,
            reuId: normalizarEnteroSeguro_(folioActual),
            empAutor: empNumInt,
            regId: regIdInt,
            cenId: cenIdInt,
            asunto: String(payload.titulo || payload.asunto).trim(),
            fecha: String(payload.fecha).trim(),
            horaInicio: String(payload.horaInicio).trim(),
            horaFin: String(payload.horaFin || baseActiva.horaFin || '').trim(),
            estatus: estatusUpper,
            obs: respuestaLimpias,
            respuesta: respuestaLimpias,
            adjunto: adjuntoLimpio,
            ...(salaUrlFinal ? { salaUrl: salaUrlFinal, urlLifesize: salaUrlFinal } : {}),
            participantes: sanitizarParticipantes_(participantesLista)
        }).catch(() => null);

        if (!respApi) {
            return { ok: false, mensaje: 'No se recibió respuesta del servidor al programar la reunión.' };
        }
        if (respApi.success === false || Number(respApi.status) >= 400) {
            return {
                ok: false,
                mensaje: respApi.message || `Error del servidor (${respApi.status || 500}) al programar la reunión.`
            };
        }

        let regActualizado = normalizarRegistro_({
            ...baseActiva,
            SRISReuId: folioActual || baseActiva.SRISReuId,
            asunto: String(payload.titulo || payload.asunto).trim(),
            titulo: String(payload.titulo || payload.asunto).trim(),
            estatus: estatusUpper,
            respuestaSolicitud: respuestaLimpias || baseActiva.respuestaSolicitud,
            acuerdos: respuestaLimpias || baseActiva.acuerdos,
            adjunto: adjuntoLimpio || baseActiva.adjunto,
            salaUrl: salaUrlFinal || baseActiva.salaUrl
        });

        const respLista = await llamarApiReuniones_({
            accion: 'LISTAR_SISTEMAS',
            empNum: empNumInt,
            regId: regIdInt,
            estatus: 'TODOS'
        }).catch(() => null);

        const arrLista = extraerArregloSolicitudes_(respLista);
        if (Array.isArray(arrLista)) {
            if (arrLista.length === 0) limpiarCacheLocal_();
            else {
                state.reuniones = arrLista;
                guardarCacheLocal_();
            }
            if (folioActual) {
                const encontrada = seleccionarSolicitudPorFolio_(folioActual);
                if (encontrada) regActualizado = encontrada;
            }
        } else if (folioActual) {
            const clave = String(folioActual).trim().replace(/^#/, '');
            state.reuniones = state.reuniones.map((r) => {
                if (obtenerFolioRegistro_(r) !== clave && String(r.id) !== clave) return r;
                const fusionado = normalizarRegistro_({
                    ...r,
                    estatus: estatusUpper,
                    respuestaSolicitud: respuestaLimpias || r.respuestaSolicitud,
                    acuerdos: respuestaLimpias || r.acuerdos,
                    adjunto: adjuntoLimpio || r.adjunto,
                    salaUrl: salaUrlFinal || r.salaUrl
                });
                regActualizado = fusionado;
                return fusionado;
            });
            guardarCacheLocal_();
        }

        if (estatusUpper === 'PROGRAMADA' && folioActual) {
            const folioStr = String(folioActual).trim().replace(/^#/, '');
            window.SriSoReuPanel?.marcarFolioProgramado?.(folioStr);
            window.SriComunicacionPanel?.marcarAvisosNormanPorCriterio?.({
                folio: folioStr,
                refKey: `reu_${folioStr}`
            });
        }

        conciliarEstadoExterno_();

        state.editandoId = null;
        anunciarAtencionSolicitante_(regActualizado, estatusUpper);

        return {
            ok: true,
            mensaje: respApi?.message || 'Solicitud agendada correctamente.'
        };
    }

    function prepararEdicion_(id) {
        const clave = String(id || '').trim().replace(/^#/, '');
        const encontrada = state.reuniones.find((r) => obtenerFolioRegistro_(r) === clave || String(r.id) === clave) || null;
        if (encontrada && esRegistroVencido_(encontrada)) {
            return { bloqueada: true, estatus: 'VENCIDA', registro: encontrada };
        }
        state.solicitudActiva = encontrada;
        state.editandoId = encontrada ? (encontrada.id ?? obtenerFolioRegistro_(encontrada)) : null;
        return encontrada;
    }

    function cancelarEdicion_() {
        state.editandoId = null;
        state.solicitudActiva = null;
        state.participantesSeleccionados = [];
    }

    function eliminarReunion_(id) {
        if (!state.contexto.permisos.eliminar) {
            return { ok: false, mensaje: 'No tienes permiso para eliminar reuniones.' };
        }
        const clave = String(id || '').trim().replace(/^#/, '');
        state.reuniones = state.reuniones.filter((r) => obtenerFolioRegistro_(r) !== clave && String(r.id) !== clave);
        if (String(state.editandoId) === clave) state.editandoId = null;
        if (obtenerFolioRegistro_(state.solicitudActiva) === clave) state.solicitudActiva = null;
        guardarCacheLocal_();
        return { ok: true, mensaje: 'Reunión eliminada.' };
    }

    function obtenerReunionesFiltradas_() {
        const txt = String(state.filtroTexto || '').trim().toLowerCase();
        const est = String(state.filtroEstatus || 'TODOS').trim().toUpperCase();
        const fechaSis = window.SisReuCasc?.obtenerFechaSistemaIso_
            ? window.SisReuCasc.obtenerFechaSistemaIso_()
            : '';

        return state.reuniones.filter((r) => {
            const estVisual = window.SisReuCasc?.resolverEstatusVisual_
                ? window.SisReuCasc.resolverEstatusVisual_(r, fechaSis)
                : String(r.estatus || '').toUpperCase();
            const cumpleEst = est === 'TODOS' || estVisual === est || String(r.estatus || '').toUpperCase() === est;
            if (!cumpleEst) return false;
            if (!txt) return true;
            const bolsa = `${obtenerFolioRegistro_(r)} ${r.asunto || ''} ${r.titulo || ''} ${r.solicitanteNombre || ''} ${r.solicitanteEmpNum || ''} ${r.participantesTexto || ''}`.toLowerCase();
            return bolsa.includes(txt);
        });
    }

    function obtenerReunionesOrdenadas_() {
        const base = obtenerReunionesFiltradas_();
        if (!window.SisReuCasc?.compararPorEstatusYCercania_) return base;
        const fechaSis = window.SisReuCasc.obtenerFechaSistemaIso_();
        return [...base].sort((a, b) => window.SisReuCasc.compararPorEstatusYCercania_(a, b, fechaSis));
    }

    window.SisReuCore = {
        state,
        inicializar_,
        seleccionarSolicitudPorFolio_,
        agregarParticipante_,
        quitarParticipante_,
        limpiarParticipantes_,
        solicitarReunion_,
        guardarReunion_,
        prepararEdicion_,
        cancelarEdicion_,
        eliminarReunion_,
        limpiarCacheLocal_,
        obtenerReunionesFiltradas_,
        obtenerReunionesOrdenadas_
    };
})(window);
