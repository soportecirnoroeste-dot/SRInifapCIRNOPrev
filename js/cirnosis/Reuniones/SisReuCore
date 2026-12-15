(function (window) {
    'use strict';

    const STORAGE_PREFIX = 'sri_sisreu_cache_';

    const state = {
        contexto: {
            subId: '',
            titulo: 'Reuniones',
            claveDep: '7',
            noEmp: '',
            permisos: { ver: true, agregar: true, editar: true, eliminar: false, puedeGuardar: true }
        },
        reuniones: [],
        editandoId: null,
        filtroTexto: '',
        filtroEstatus: 'TODOS',
        ultimoAviso: null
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

    async function notificarReunionEnSistema_(reunion, esEdicion) {
        if (!window.API || typeof window.API.chatNotis !== 'function') return;
        const empActual = parseInt(state.contexto.noEmp, 10) || 0;
        if (empActual <= 0) return;

        const accionTexto = esEdicion ? 'Reunión actualizada' : 'Nueva reunión agendada';
        const detalleMsg = `[REUNIÓN · ${reunion.estatus}] ${accionTexto}: "${reunion.titulo}" (${reunion.fecha} ${reunion.horaInicio}) - ${reunion.modalidad}`;

        try {
            await window.API.chatNotis({
                accion: 'ENVIAR',
                canal: 'SISTEMA',
                empActual,
                empDestino: parseInt(reunion.responsableEmp, 10) || empActual,
                texto: detalleMsg.slice(0, 500)
            });
        } catch (err) {
            console.warn('SisReuCore: aviso al enviar notificación de reunión:', err);
        }
    }

    function validarDatosReunion_(datos) {
        const titulo = String(datos.titulo || '').trim();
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
            : { ver: true, agregar: true, editar: true, eliminar: false, puedeGuardar: true };

        state.contexto = {
            subId: String(opts.subId || '').trim(),
            titulo: String(opts.titulo || 'Reuniones').trim() || 'Reuniones',
            claveDep: String(opts.claveDep || '7').trim(),
            noEmp: String(opts.noEmp || '').trim(),
            permisos: permNorm
        };
        state.editandoId = null;
        state.reuniones = cargarCacheLocal_();
        return state;
    }

    async function guardarReunion_(payload) {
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
        await notificarReunionEnSistema_(registro, esEdicion);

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

        return state.reuniones.filter((r) => {
            const cumpleEst = est === 'TODOS' || String(r.estatus || '').toUpperCase() === est;
            if (!cumpleEst) return false;
            if (!txt) return true;
            const bolsa = `${r.id} ${r.titulo} ${r.tipo} ${r.sedeOLugar} ${r.participantes} ${r.acuerdos}`.toLowerCase();
            return bolsa.includes(txt);
        });
    }

    window.SisReuCore = {
        state,
        inicializar_,
        guardarReunion_,
        prepararEdicion_,
        cancelarEdicion_,
        eliminarReunion_,
        obtenerReunionesFiltradas_
    };
})(window);