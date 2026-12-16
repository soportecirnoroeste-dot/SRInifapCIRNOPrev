(function (window) {
    'use strict';

    const STORAGE_PREFIX = 'sri_sisreu_cache_';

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
            esSolicitante: false,
            permisos: { nivel: 3, ver: true, agregar: true, editar: true, eliminar: true, puedeGuardar: true }
        },
        catalogoParticipantes: [],
        participantesSeleccionados: [],
        reuniones: [],
        solicitudActiva: null,
        tabAtencion: 'LISTADO',
        editandoId: null,
        folioFoco: '',
        filtroTexto: '',
        filtroEstatus: 'TODOS'
    };

    function getStorageKey_() {
        const emp = String(state.contexto.noEmp || 'anon').trim();
        const dep = String(state.contexto.claveDep || '7').trim();
        return `${STORAGE_PREFIX}${dep}_${emp}`;
    }

    function guardarCacheLocal_() {
        try {
            localStorage.setItem(getStorageKey_(), JSON.stringify(state.reuniones));
        } catch (err) {
            console.warn('SisReuCore: no se pudo guardar caché local:', err);
        }
    }

    function cargarCacheLocal_() {
        try {
            const raw = localStorage.getItem(getStorageKey_());
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            console.warn('SisReuCore: no se pudo leer caché local:', err);
            return [];
        }
    }

    async function llamarApiReuniones_(payload = {}) {
        if (window.API && typeof window.API.reuniones === 'function') {
            return await window.API.reuniones(payload);
        }
        return null;
    }

    function extraerArregloSolicitudes_(resp) {
        if (!resp) return null;
        if (Array.isArray(resp)) return resp;
        if (Array.isArray(resp.data)) return resp.data;
        if (Array.isArray(resp.registros)) return resp.registros;
        if (Array.isArray(resp.reuniones)) return resp.reuniones;
        if (Array.isArray(resp.solicitudes)) return resp.solicitudes;
        if (resp.data && typeof resp.data === 'object') {
            if (Array.isArray(resp.data.registros)) return resp.data.registros;
            if (Array.isArray(resp.data.reuniones)) return resp.data.reuniones;
            if (Array.isArray(resp.data.solicitudes)) return resp.data.solicitudes;
        }
        return null;
    }

    function obtenerFolioRegistro_(reg) {
        if (!reg || typeof reg !== 'object') return '';
        const raw = reg.SRISReuId ?? reg.srisreuid ?? reg.reuId ?? reg.folio ?? reg.Folio ?? reg.id ?? reg.Id ?? '';
        return String(raw).trim().replace(/^#/, '');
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

        state.solicitudActiva = encontrada;
        if (encontrada) {
            state.editandoId = encontrada.id ?? obtenerFolioRegistro_(encontrada);
        }
        return encontrada;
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

    async function inicializar_(opts = {}) {
        const permNorm = window.SisReuCasc
            ? window.SisReuCasc.normalizarPermisos_(opts.permisos)
            : { nivel: 3, ver: true, agregar: true, editar: true, eliminar: true, puedeGuardar: true };

        let folioDetectado = String(opts.reuId || '').trim().replace(/^#/, '');
        if (!folioDetectado && typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search || '');
            const hashMatch = String(window.location.hash || '').match(/^#reu-(\d+)$/);
            folioDetectado = String(
                params.get('reuId') ||
                (hashMatch ? hashMatch[1] : '') ||
                sessionStorage.getItem('sri_reu_foco_id') ||
                ''
            ).trim().replace(/^#/, '');
        }

        const contextoBase = {
            subId: String(opts.subId || '').trim(),
            titulo: String(opts.titulo || 'Reuniones').trim() || 'Reuniones',
            claveDep: String(opts.claveDep || '7').trim(),
            claveDepUsuario: String(opts.claveDepUsuario || '').trim(),
            noEmp: String(opts.noEmp || '').trim(),
            nombreEmp: String(opts.nombreEmp || '').trim(),
            regId: String(opts.regId || '').trim(),
            cenId: String(opts.cenId || '').trim(),
            modoVista: String(opts.modoVista || (folioDetectado ? 'SISTEMAS' : 'AUTO')).trim().toUpperCase(),
            permisos: permNorm
        };

        if (folioDetectado || contextoBase.modoVista === 'SISTEMAS') {
            contextoBase.esSolicitante = false;
            contextoBase.permisos = {
                ...permNorm,
                ver: true,
                agregar: true,
                editar: true,
                puedeGuardar: true
            };
        } else {
            contextoBase.esSolicitante = window.SisReuCasc
                ? window.SisReuCasc.esVistaSolicitante_(contextoBase)
                : false;
        }

        state.contexto = contextoBase;
        state.editandoId = null;
        state.solicitudActiva = null;
        state.tabAtencion = 'LISTADO';
        state.participantesSeleccionados = [];
        state.reuniones = cargarCacheLocal_();

        const empNumInt = parseInt(state.contexto.noEmp, 10) || 0;
        const regIdInt = parseInt(state.contexto.regId, 10) || 0;

        if (state.contexto.esSolicitante) {
            if (window.SisReuCasc) {
                state.catalogoParticipantes = await window.SisReuCasc.obtenerParticipantesRegional_(
                    state.contexto.regId,
                    state.contexto.noEmp
                ).catch(() => []);
            } else {
                state.catalogoParticipantes = [];
            }

            const respLista = await llamarApiReuniones_({
                accion: 'LISTAR_SOLICITANTE',
                empNum: empNumInt,
                regId: regIdInt,
                estatus: 'TODOS'
            }).catch(() => null);

            const arrLista = extraerArregloSolicitudes_(respLista);
            if (arrLista) {
                state.reuniones = arrLista;
                guardarCacheLocal_();
            }
        } else {
            state.catalogoParticipantes = [];
            let respLista = await llamarApiReuniones_({
                accion: 'LISTAR',
                empNum: empNumInt,
                regId: regIdInt,
                estatus: 'TODOS'
            }).catch(() => null);

            let arrLista = extraerArregloSolicitudes_(respLista);
            if (!arrLista || arrLista.length === 0) {
                const respAlt = await llamarApiReuniones_({
                    accion: 'LISTAR_SOLICITANTE',
                    empNum: empNumInt,
                    regId: regIdInt,
                    estatus: 'TODOS'
                }).catch(() => null);
                const arrAlt = extraerArregloSolicitudes_(respAlt);
                if (arrAlt && arrAlt.length > 0) {
                    arrLista = arrAlt;
                }
            }

            if (arrLista && arrLista.length > 0) {
                state.reuniones = arrLista;
                guardarCacheLocal_();
            }
        }

        state.folioFoco = folioDetectado;
        if (folioDetectado) {
            seleccionarSolicitudPorFolio_(folioDetectado);
            try {
                sessionStorage.removeItem('sri_reu_foco_id');
                sessionStorage.removeItem('sri_reu_abrir_modulo');
            } catch (e) { }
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

        const empNumInt = parseInt(state.contexto.noEmp, 10) || 0;
        const regIdInt = parseInt(payload.regId ?? state.contexto.regId ?? 0, 10) || 0;
        const cenIdInt = parseInt(payload.cenId ?? state.contexto.cenId ?? 0, 10) || 0;

        const registro = {
            id: `SOL-${Date.now()}`,
            solicitanteEmpNum: String(state.contexto.noEmp || '').trim(),
            solicitanteNombre: String(state.contexto.nombreEmp || state.contexto.noEmp || '').trim(),
            asunto: String(payload.asunto || payload.titulo).trim(),
            titulo: String(payload.asunto || payload.titulo).trim(),
            fecha: String(payload.fecha).trim(),
            horaInicio: String(payload.horaInicio).trim(),
            horaFin: String(payload.horaFin).trim(),
            estatus: 'SOLICITADA',
            regId: String(payload.regId ?? state.contexto.regId ?? '').trim(),
            cenId: String(payload.cenId ?? state.contexto.cenId ?? '').trim(),
            participantes: participantesLista,
            participantesTexto: participantesLista
                .map((p) => (typeof p === 'object' ? `${p.empNum} - ${p.nombre || p.empNum}` : String(p)))
                .join(', '),
            actualizadoEn: new Date().toISOString()
        };

        const respApi = await llamarApiReuniones_({
            accion: 'SOLICITAR',
            solicitanteEmpNum: empNumInt,
            empAutor: empNumInt,
            regId: regIdInt,
            cenId: cenIdInt,
            asunto: registro.asunto,
            fecha: registro.fecha,
            horaInicio: registro.horaInicio,
            horaFin: registro.horaFin,
            estatus: 'SOLICITADA',
            participantes: participantesLista.map((p) => (typeof p === 'object' ? p.empNum : p))
        }).catch((err) => ({ success: false, message: err?.message || 'Error al guardar en SQL Server.' }));

        if (respApi && respApi.success === false) {
            return { ok: false, mensaje: respApi.message || 'No se pudo enviar la solicitud de reunión.' };
        }

        if (respApi && respApi.reuId) {
            registro.id = respApi.reuId;
            registro.SRISReuId = respApi.reuId;
        }

        state.participantesSeleccionados = [];

        const respLista = await llamarApiReuniones_({
            accion: 'LISTAR_SOLICITANTE',
            empNum: empNumInt,
            regId: regIdInt,
            estatus: 'TODOS'
        }).catch(() => null);

        const arrLista = extraerArregloSolicitudes_(respLista);
        if (arrLista) {
            state.reuniones = arrLista;
        } else {
            state.reuniones = [registro, ...state.reuniones];
        }

        guardarCacheLocal_();

        return {
            ok: true,
            mensaje: respApi?.message || 'Solicitud de reunión enviada correctamente.',
            registro
        };
    }

    async function guardarReunion_(payload) {
        if (state.contexto.esSolicitante) {
            return solicitarReunion_(payload);
        }

        const esEdicion = Boolean(state.editandoId || state.solicitudActiva);
        if (esEdicion && !state.contexto.permisos.editar && !state.contexto.permisos.agregar) {
            return { ok: false, mensaje: 'No tienes permiso para responder o actualizar reuniones.' };
        }
        if (!esEdicion && !state.contexto.permisos.agregar) {
            return { ok: false, mensaje: 'No tienes permiso para registrar nuevas reuniones.' };
        }

        const validacion = validarDatosReunion_(payload);
        if (!validacion.valido) {
            return { ok: false, mensaje: validacion.mensaje };
        }

        const ahoraIso = new Date().toISOString();
        const baseActiva = state.solicitudActiva || {};
        const folioActual = state.editandoId || obtenerFolioRegistro_(baseActiva) || `REU-${Date.now()}`;
        const empNumInt = parseInt(state.contexto.noEmp, 10) || 0;
        const regIdInt = parseInt(payload.regId ?? baseActiva.regId ?? state.contexto.regId ?? 0, 10) || 0;
        const cenIdInt = parseInt(payload.cenId ?? baseActiva.cenId ?? state.contexto.cenId ?? 0, 10) || 0;

        const registro = {
            ...baseActiva,
            id: folioActual,
            SRISReuId: baseActiva.SRISReuId ?? folioActual,
            titulo: String(payload.titulo).trim(),
            asunto: String(payload.titulo).trim(),
            tipo: String(payload.tipo || baseActiva.tipo || 'ORDINARIA').trim().toUpperCase(),
            modalidad: String(payload.modalidad || baseActiva.modalidad || 'PRESENCIAL').trim().toUpperCase(),
            estatus: String(payload.estatus || 'PROGRAMADA').trim().toUpperCase(),
            fecha: String(payload.fecha).trim(),
            horaInicio: String(payload.horaInicio).trim(),
            horaFin: String(payload.horaFin || baseActiva.horaFin || '').trim(),
            regId: String(payload.regId ?? baseActiva.regId ?? '').trim(),
            cenId: String(payload.cenId ?? baseActiva.cenId ?? '').trim(),
            sedeOLugar: String(payload.sedeOLugar || '').trim(),
            atendidoPorEmp: String(state.contexto.noEmp || '').trim(),
            responsableEmp: String(payload.responsableEmp || baseActiva.responsableEmp || state.contexto.noEmp || '').trim(),
            participantes: String(payload.participantes || baseActiva.participantesTexto || baseActiva.participantes || '').trim(),
            acuerdos: String(payload.acuerdos || '').trim(),
            respuestaSolicitud: String(payload.respuesta || payload.acuerdos || '').trim(),
            actualizadoEn: ahoraIso
        };

        const respApi = await llamarApiReuniones_({
            accion: esEdicion ? 'RESPONDER' : 'GUARDAR',
            reuId: parseInt(folioActual, 10) || folioActual,
            empAutor: empNumInt,
            regId: regIdInt,
            cenId: cenIdInt,
            asunto: registro.titulo,
            fecha: registro.fecha,
            horaInicio: registro.horaInicio,
            horaFin: registro.horaFin,
            estatus: registro.estatus,
            modalidad: registro.modalidad,
            sedeOLugar: registro.sedeOLugar,
            respuesta: registro.respuestaSolicitud,
            acuerdos: registro.acuerdos
        }).catch(() => null);

        if (respApi && respApi.success === false) {
            return { ok: false, mensaje: respApi.message || 'No se pudo guardar la respuesta de la solicitud.' };
        }

        const existeEnLista = state.reuniones.some((item) => obtenerFolioRegistro_(item) === String(folioActual));
        if (existeEnLista) {
            state.reuniones = state.reuniones.map((item) => (obtenerFolioRegistro_(item) === String(folioActual) ? registro : item));
        } else {
            state.reuniones = [registro, ...state.reuniones];
        }

        state.solicitudActiva = registro;
        state.editandoId = null;
        guardarCacheLocal_();

        return {
            ok: true,
            mensaje: respApi?.message || (esEdicion ? 'Respuesta de solicitud guardada correctamente.' : 'Reunión registrada correctamente.'),
            registro
        };
    }

    function prepararEdicion_(id) {
        const clave = String(id || '').trim().replace(/^#/, '');
        const encontrada = state.reuniones.find((r) => obtenerFolioRegistro_(r) === clave || String(r.id) === clave) || null;
        state.solicitudActiva = encontrada;
        state.editandoId = encontrada ? (encontrada.id ?? obtenerFolioRegistro_(encontrada)) : null;
        return encontrada;
    }

    function cancelarEdicion_() {
        state.editandoId = null;
        state.solicitudActiva = null;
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
        const empActual = String(state.contexto.noEmp || '').trim();

        return state.reuniones.filter((r) => {
            if (state.contexto.esSolicitante && empActual) {
                const dueno = String(r.solicitanteEmpNum ?? r.responsableEmp ?? empActual).trim();
                if (dueno !== empActual) return false;
            }

            const cumpleEst = est === 'TODOS' || String(r.estatus || '').toUpperCase() === est;
            if (!cumpleEst) return false;
            if (!txt) return true;
            const bolsa = `${obtenerFolioRegistro_(r)} ${r.asunto || ''} ${r.titulo || ''} ${r.solicitanteNombre || ''} ${r.solicitanteEmpNum || ''} ${r.tipo || ''} ${r.sedeOLugar || ''} ${r.participantesTexto || r.participantes || ''}`.toLowerCase();
            return bolsa.includes(txt);
        });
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
        obtenerReunionesFiltradas_
    };
})(window);