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
            permisos: { nivel: 2, ver: true, agregar: true, editar: false, eliminar: false, puedeGuardar: true }
        },
        catalogoParticipantes: [],
        participantesSeleccionados: [],
        reuniones: [],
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
        const modalidad = String(datos.modalidad || 'PRESENCIAL').trim().toUpperCase();
        const sedeOLugar = String(datos.sedeOLugar || '').trim();

        if (!titulo) return { valido: false, mensaje: 'Ingresa el asunto o título de la reunión.' };
        if (!fecha) return { valido: false, mensaje: 'Selecciona la fecha de la reunión.' };
        if (!horaInicio) return { valido: false, mensaje: 'Indica la hora de inicio.' };

        const reglasLugar = window.SisReuCasc
            ? window.SisReuCasc.resolverCamposRequeridos_(modalidad)
            : { requiereSede: true, requiereEnlace: false };

        if ((reglasLugar.requiereSede || reglasLugar.requiereEnlace) && !sedeOLugar) {
            return { valido: false, mensaje: 'Especifica la sala, sede o enlace de la reunión.' };
        }

        return { valido: true, mensaje: '' };
    }

    async function inicializar_(opts = {}) {
        const permNorm = window.SisReuCasc
            ? window.SisReuCasc.normalizarPermisos_(opts.permisos)
            : { nivel: 2, ver: true, agregar: true, editar: false, eliminar: false, puedeGuardar: true };

        const contextoBase = {
            subId: String(opts.subId || '').trim(),
            titulo: String(opts.titulo || 'Reuniones').trim() || 'Reuniones',
            claveDep: String(opts.claveDep || '7').trim(),
            claveDepUsuario: String(opts.claveDepUsuario || '').trim(),
            noEmp: String(opts.noEmp || '').trim(),
            nombreEmp: String(opts.nombreEmp || '').trim(),
            regId: String(opts.regId || '').trim(),
            cenId: String(opts.cenId || '').trim(),
            modoVista: String(opts.modoVista || 'AUTO').trim().toUpperCase(),
            permisos: permNorm
        };

        contextoBase.esSolicitante = window.SisReuCasc
            ? window.SisReuCasc.esVistaSolicitante_(contextoBase)
            : false;

        state.contexto = contextoBase;
        state.editandoId = null;
        state.participantesSeleccionados = [];
        state.reuniones = cargarCacheLocal_();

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
                empNum: parseInt(state.contexto.noEmp, 10) || 0,
                regId: parseInt(state.contexto.regId, 10) || 0,
                estatus: 'TODOS'
            }).catch(() => null);

            if (respLista && respLista.success && Array.isArray(respLista.data)) {
                state.reuniones = respLista.data;
                guardarCacheLocal_();
            }
        } else {
            state.catalogoParticipantes = [];
        }

        let folioDetectado = String(opts.reuId || '').trim();
        if (!folioDetectado && typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search || '');
            const hashMatch = String(window.location.hash || '').match(/^#reu-(\d+)$/);
            folioDetectado = String(
                params.get('reuId') ||
                (hashMatch ? hashMatch[1] : '') ||
                sessionStorage.getItem('sri_reu_foco_id') ||
                ''
            ).trim();
        }

        state.folioFoco = folioDetectado;
        if (folioDetectado) {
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

        if (respLista && respLista.success && Array.isArray(respLista.data)) {
            state.reuniones = respLista.data;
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

        const esEdicion = Boolean(state.editandoId);
        if (esEdicion && !state.contexto.permisos.editar) {
            return { ok: false, mensaje: 'No tienes permiso para editar reuniones.' };
        }
        if (!esEdicion && !state.contexto.permisos.agregar) {
            return { ok: false, mensaje: 'No tienes permiso para registrar nuevas reuniones.' };
        }

        const validacion = validarDatosReunion_(payload);
        if (!validacion.valido) {
            return { ok: false, mensaje: validacion.mensaje };
        }

        const ahoraIso = new Date().toISOString();
        const registro = {
            id: esEdicion ? state.editandoId : `REU-${Date.now()}`,
            titulo: String(payload.titulo).trim(),
            asunto: String(payload.titulo).trim(),
            tipo: String(payload.tipo || 'ORDINARIA').trim().toUpperCase(),
            modalidad: String(payload.modalidad || 'PRESENCIAL').trim().toUpperCase(),
            estatus: String(payload.estatus || 'PROGRAMADA').trim().toUpperCase(),
            fecha: String(payload.fecha).trim(),
            horaInicio: String(payload.horaInicio).trim(),
            horaFin: String(payload.horaFin || '').trim(),
            regId: String(payload.regId || '').trim(),
            cenId: String(payload.cenId || '').trim(),
            sedeOLugar: String(payload.sedeOLugar || '').trim(),
            responsableEmp: String(payload.responsableEmp || state.contexto.noEmp || '').trim(),
            participantes: String(payload.participantes || '').trim(),
            acuerdos: String(payload.acuerdos || '').trim(),
            actualizadoEn: ahoraIso
        };

        if (esEdicion) {
            state.reuniones = state.reuniones.map((item) => (item.id === registro.id ? registro : item));
        } else {
            state.reuniones = [registro, ...state.reuniones];
        }

        state.editandoId = null;
        guardarCacheLocal_();

        return {
            ok: true,
            mensaje: esEdicion ? 'Reunión actualizada correctamente.' : 'Reunión registrada correctamente.',
            registro
        };
    }

    function prepararEdicion_(id) {
        const encontrada = state.reuniones.find((r) => r.id === id) || null;
        state.editandoId = encontrada ? encontrada.id : null;
        return encontrada;
    }

    function cancelarEdicion_() {
        state.editandoId = null;
    }

    function eliminarReunion_(id) {
        if (!state.contexto.permisos.eliminar) {
            return { ok: false, mensaje: 'No tienes permiso para eliminar reuniones.' };
        }
        state.reuniones = state.reuniones.filter((r) => r.id !== id);
        if (state.editandoId === id) state.editandoId = null;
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
            const bolsa = `${r.id} ${r.asunto || ''} ${r.titulo || ''} ${r.tipo || ''} ${r.sedeOLugar || ''} ${r.participantesTexto || r.participantes || ''}`.toLowerCase();
            return bolsa.includes(txt);
        });
    }

    window.SisReuCore = {
        state,
        inicializar_,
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
