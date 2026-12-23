(function (window) {
    'use strict';

    const LIFESIZE_URL_FALLBACK = 'https://login.lifesizecloud.com/ls/login';
    let modoEdicionCampos_ = false;
    let adjuntoPendiente_ = '';

    function obtenerContenedor_() {
        return document.getElementById('app-container') || document.querySelector('main') || document.body;
    }

    function escaparHtml_(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizarUrlFallback_(url) {
        const limpia = String(url || '').trim();
        if (!limpia) return '';
        return /^https?:\/\//i.test(limpia) ? limpia : `https://${limpia}`;
    }

    function obtenerUrlLifesize_(urlSala = '') {
        const panel = window.SriSoReuPanel;
        if (panel && typeof panel.obtenerUrlLifesize === 'function') {
            return panel.obtenerUrlLifesize(urlSala) || LIFESIZE_URL_FALLBACK;
        }
        if (panel && typeof panel.normalizarUrlLifesize === 'function') {
            return panel.normalizarUrlLifesize(urlSala) || panel.LIFESIZE_PORTAL_URL || LIFESIZE_URL_FALLBACK;
        }
        return normalizarUrlFallback_(urlSala) || panel?.LIFESIZE_PORTAL_URL || LIFESIZE_URL_FALLBACK;
    }

    function construirOpcionesSelect_(items, getVal, getLabel, seleccionado, placeholder = 'Selecciona una opción') {
        const opts = placeholder ? [`<option value="">${escaparHtml_(placeholder)}</option>`] : [];
        for (const item of (items || [])) {
            const val = String(getVal(item) ?? '').trim();
            const lbl = String(getLabel(item) ?? val).trim();
            if (!val) continue;
            const sel = val === String(seleccionado ?? '').trim() ? ' selected' : '';
            opts.push(`<option value="${escaparHtml_(val)}"${sel}>${escaparHtml_(lbl)}</option>`);
        }
        return opts.join('');
    }

    function mostrarMensaje_(texto, esError = false) {
        const box = document.getElementById('sisreu-alerta');
        if (!box) return;
        box.textContent = texto;
        box.className = esError
            ? 'mb-4 px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-50 text-red-700 border border-red-200'
            : 'mb-4 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-50 text-[#16a34a] border border-emerald-200';
    }

    function obtenerFolioDeRegistro_(r) {
        if (window.SisReuCasc && typeof window.SisReuCasc.obtenerFolioRegistro_ === 'function') {
            return window.SisReuCasc.obtenerFolioRegistro_(r);
        }
        if (!r || typeof r !== 'object') return '';
        const raw = r.SRISReuId ?? r.reuId ?? r.folio ?? r.id ?? '';
        return String(raw).trim().replace(/^#/, '');
    }

    function formatearFechaInput_(rawFecha) {
        if (window.SisReuCasc && typeof window.SisReuCasc.normalizarFechaIso_ === 'function') {
            return window.SisReuCasc.normalizarFechaIso_(rawFecha);
        }
        const txt = String(rawFecha || '').trim();
        if (!txt) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(txt)) return txt.slice(0, 10);
        const d = new Date(txt);
        return isNaN(d.getTime()) ? txt : d.toISOString().slice(0, 10);
    }

    function formatearHoraInput_(rawHora) {
        const txt = String(rawHora || '').trim();
        if (!txt) return '';
        const match = txt.match(/(\d{2}:\d{2})/);
        return match ? match[1] : txt;
    }

    function resolverEstatusVisual_(registro) {
        if (window.SisReuCasc && typeof window.SisReuCasc.resolverEstatusVisual_ === 'function') {
            return window.SisReuCasc.resolverEstatusVisual_(registro);
        }
        return String(registro?.estatus || 'SOLICITADA').trim().toUpperCase();
    }

    function clasesBadgeEstatus_(estatus) {
        if (estatus === 'VENCIDA') {
            return 'bg-amber-50 text-amber-700 border-amber-200/80';
        }
        if (estatus === 'CANCELADA' || estatus === 'RECHAZADA') {
            return 'bg-red-50 text-red-700 border-red-200/80';
        }
        return 'bg-emerald-50 text-[#249444] border-emerald-200/70';
    }

    function obtenerNivelAcceso_() {
        return Number(window.SisReuCore?.state?.contexto?.nivelAcceso ?? 0) || 0;
    }

    function puedeAtenderSolicitud_() {
        const state = window.SisReuCore?.state;
        if (typeof state?.contexto?.puedeResponder === 'boolean') {
            return state.contexto.puedeResponder;
        }
        return obtenerNivelAcceso_() >= 3;
    }

    function puedeEditarSolicitud_() {
        const perms = window.SisReuCore?.state?.contexto?.permisos;
        if (perms && typeof perms.editar === 'boolean') {
            return perms.editar;
        }
        return puedeAtenderSolicitud_();
    }

    function puedeVerLifesize_() {
        const nivel = obtenerNivelAcceso_();
        if (window.SisReuCasc && typeof window.SisReuCasc.puedeVerLifesize_ === 'function') {
            return window.SisReuCasc.puedeVerLifesize_(nivel);
        }
        return nivel > 3;
    }

    function puedeRechazar_() {
        return obtenerNivelAcceso_() > 3;
    }

    function estaEnModoAtencion_() {
        const state = window.SisReuCore?.state;
        return Boolean(state?.solicitudActiva || state?.editandoId);
    }

    function actualizarEstatusSuperiorDerecha_(estatus, folio = '') {
        const badge = document.getElementById('sisreu-estatus-badge');
        if (!badge) return;
        const val = String(estatus || 'SOLICITADA').trim().toUpperCase();
        const folioLimpio = String(folio || '').trim().replace(/^#/, '');
        badge.textContent = `Estatus: ${val} · Folio: ${folioLimpio || '--'}`;
    }

    function actualizarBotonesFormulario_() {
        const btnSubmit = document.getElementById('sisreu-btn-submit');
        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
        const btnNueva = document.getElementById('sisreu-btn-nueva');
        const btnRechazar = document.getElementById('sisreu-btn-rechazar');

        const esAtendedor = puedeAtenderSolicitud_();
        const activa = window.SisReuCore?.state?.solicitudActiva || null;
        const folioActiva = obtenerFolioDeRegistro_(activa);
        const estatusActiva = resolverEstatusVisual_(activa);
        const yaRegistradaSolicitante = !esAtendedor && Boolean(folioActiva) && (
            estatusActiva === 'SOLICITADA' ||
            estatusActiva === 'PROGRAMADA' ||
            estatusActiva === 'EFECTUADA'
        );

        if (btnSubmit) btnSubmit.classList.toggle('hidden', yaRegistradaSolicitante);
        if (btnNueva) btnNueva.classList.toggle('hidden', !yaRegistradaSolicitante);
        if (btnRechazar) btnRechazar.classList.toggle('hidden', !esAtendedor);
        if (btnCancelar) {
            if (yaRegistradaSolicitante) btnCancelar.classList.add('hidden');
            else if (estaEnModoAtencion_()) btnCancelar.classList.remove('hidden');
            else btnCancelar.classList.add('hidden');
        }
    }

    function limpiarAdjuntoPendiente_() {
        adjuntoPendiente_ = '';
        const inpAdj = document.getElementById('sisreu-adjunto-file');
        const lblAdj = document.getElementById('sisreu-adjunto-estado');
        if (inpAdj) inpAdj.value = '';
        if (lblAdj) lblAdj.textContent = '';
    }

    function leerArchivoAdjunto_(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('No se pudo leer el archivo adjunto.'));
            reader.readAsText(file, 'UTF-8');
        });
    }

    function descargarAdjuntoDeFila_(folio) {
        const folioLimpio = String(folio || '').trim();
        const reg = (window.SisReuCore?.state?.reuniones || []).find(
            (r) => obtenerFolioDeRegistro_(r) === folioLimpio || String(r.id) === folioLimpio
        ) || (
                obtenerFolioDeRegistro_(window.SisReuCore?.state?.solicitudActiva) === folioLimpio
                    ? window.SisReuCore.state.solicitudActiva
                    : null
            );
        const contenido = String(reg?.adjunto || reg?.SRISRDtSAdj || '').trim();
        if (!contenido) {
            if (window.SriSoReuPanel && typeof window.SriSoReuPanel.descargarAdjunto === 'function') {
                window.SriSoReuPanel.descargarAdjunto(folioLimpio);
                return;
            }
            mostrarMensaje_('Esta solicitud no tiene archivo adjunto.', true);
            return;
        }

        const esDataUrl = /^data:([^;]+);base64,(.+)$/i.test(contenido);
        let blob;
        if (esDataUrl) {
            const match = contenido.match(/^data:([^;]+);base64,(.+)$/i);
            const mime = match[1] || 'application/octet-stream';
            const bin = atob(match[2]);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            blob = new Blob([bytes], { type: mime });
        } else {
            blob = new Blob([contenido], { type: 'text/calendar;charset=utf-8' });
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lifesize_invite_${folioLimpio || 'adjunto'}.ics`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function renderizarBloqueRespuestaSolicitante_(reg = null) {
        const cont = document.getElementById('sisreu-solicitante-respuesta');
        if (!cont) return;

        if (puedeAtenderSolicitud_() || !reg) {
            cont.classList.add('hidden');
            cont.innerHTML = '';
            return;
        }

        const estatus = resolverEstatusVisual_(reg);
        const esProgramada = estatus === 'PROGRAMADA' || estatus === 'EFECTUADA';
        const respuesta = String(reg.respuestaSolicitud || reg.acuerdos || reg.SRISRDtSRes || '').trim();
        const adjunto = String(reg.adjunto || reg.SRISRDtSAdj || '').trim();
        const folio = obtenerFolioDeRegistro_(reg);

        if (!esProgramada && !respuesta && !adjunto) {
            cont.classList.add('hidden');
            cont.innerHTML = '';
            return;
        }

        const linkDescarga = adjunto
            ? `<button type="button" data-descargar-solicitud="${escaparHtml_(folio)}"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer">
                <span>Descargar invitación (.ics)</span>
               </button>`
            : '';

        cont.innerHTML = `
            <div class="space-y-2">
                <label class="block text-xs font-bold text-stone-700">Respuesta de Sistemas</label>
                <textarea readonly disabled rows="2"
                    class="w-full rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs text-stone-700 cursor-not-allowed">${escaparHtml_(respuesta || 'Sin comentarios adicionales.')}</textarea>
                ${linkDescarga ? `<div class="flex items-center justify-end">${linkDescarga}</div>` : ''}
            </div>
        `;
        cont.classList.remove('hidden');

        cont.querySelector('[data-descargar-solicitud]')?.addEventListener('click', () => {
            descargarAdjuntoDeFila_(folio);
        });
    }

    function renderizarParticipantesSeleccionados_() {
        const cont = document.getElementById('sisreu-participantes-chips');
        if (!cont || !window.SisReuCore) return;

        const bloqueado = estaEnModoAtencion_() && !modoEdicionCampos_;
        const lista = window.SisReuCore.state.participantesSeleccionados || [];
        if (lista.length === 0) {
            cont.innerHTML = '';
            return;
        }

        cont.innerHTML = lista.map((p) => `
            <span class="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 text-[#249444] border border-emerald-200/80 text-[11px] font-bold">
                <span>${escaparHtml_(p.nombre)}</span>
                <span class="px-1.5 py-0.5 rounded-full bg-white text-[#249444] border border-emerald-200/80 text-[10px] font-extrabold font-mono leading-none">
                    ${escaparHtml_(p.empNum)}
                </span>
                ${bloqueado ? '' : `<button type="button" data-quitar-part="${escaparHtml_(p.empNum)}" class="text-emerald-700 hover:text-red-600 font-black cursor-pointer leading-none">&times;</button>`}
            </span>
        `).join('');
    }

    function poblarListaParticipantes_(filtro = '') {
        const listaEl = document.getElementById('sisreu-participantes-dropdown');
        if (!listaEl || !window.SisReuCore) return;

        const base = window.SisReuCore.state.catalogoParticipantes || [];
        const seleccionados = new Set((window.SisReuCore.state.participantesSeleccionados || []).map((x) => String(x.empNum)));
        const filtrados = (window.SisReuCasc
            ? window.SisReuCasc.filtrarParticipantesPorTexto_(base, filtro)
            : base
        ).filter((p) => !seleccionados.has(String(p.empNum)));

        if (filtrados.length === 0) {
            listaEl.innerHTML = `<div class="px-3 py-2.5 text-xs text-stone-400">Sin coincidencias.</div>`;
            return;
        }

        listaEl.innerHTML = filtrados.map((p) => `
            <button type="button" data-pick-part="${escaparHtml_(p.empNum)}"
                class="w-full px-3 py-2 text-left flex items-center justify-between gap-3 hover:bg-emerald-50/80 transition-colors cursor-pointer border-b border-stone-100 last:border-b-0">
                <span class="text-xs font-semibold text-stone-800 truncate">${escaparHtml_(p.nombre)}</span>
                <span class="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#249444] border border-emerald-200/80 whitespace-nowrap shrink-0">
                    No. ${escaparHtml_(p.empNum)}
                </span>
            </button>
        `).join('');
    }

    function abrirDropdownParticipantes_(filtro = '') {
        if (estaEnModoAtencion_() && !modoEdicionCampos_) return;
        const listaEl = document.getElementById('sisreu-participantes-dropdown');
        if (!listaEl) return;
        poblarListaParticipantes_(filtro);
        listaEl.classList.remove('hidden');
    }

    function cerrarDropdownParticipantes_() {
        const listaEl = document.getElementById('sisreu-participantes-dropdown');
        if (listaEl) listaEl.classList.add('hidden');
    }

    function agregarParticipantePorId_(empNum) {
        if ((estaEnModoAtencion_() && !modoEdicionCampos_) || !empNum || !window.SisReuCore) return false;
        const agregado = window.SisReuCore.agregarParticipante_(String(empNum).trim());
        if (!agregado) return false;

        const inp = document.getElementById('sisreu-participante-input');
        if (inp) inp.value = '';
        poblarListaParticipantes_('');
        cerrarDropdownParticipantes_();
        renderizarParticipantesSeleccionados_();
        return true;
    }

    function intentarAgregarParticipanteDesdeInput_() {
        if (estaEnModoAtencion_() && !modoEdicionCampos_) return false;
        const inp = document.getElementById('sisreu-participante-input');
        if (!inp || !window.SisReuCore) return false;
        const val = String(inp.value || '').trim();
        if (!val) return false;

        const agregado = window.SisReuCore.agregarParticipante_(val);
        if (!agregado) return false;

        inp.value = '';
        poblarListaParticipantes_('');
        cerrarDropdownParticipantes_();
        renderizarParticipantesSeleccionados_();
        return true;
    }

    function cargarParticipantesDesdeTexto_(texto) {
        if (!window.SisReuCore) return;
        window.SisReuCore.limpiarParticipantes_();
        const partes = String(texto || '').split(',').map((s) => s.trim()).filter(Boolean);
        for (const parte of partes) {
            const matchNum = parte.match(/^(\d+)/);
            const clave = matchNum ? matchNum[1] : parte;
            const encontrado = (window.SisReuCore.state.catalogoParticipantes || []).find(
                (p) => String(p.empNum).trim() === clave || String(p.nombre).trim().toLowerCase() === parte.toLowerCase()
            );
            if (encontrado) {
                window.SisReuCore.agregarParticipante_(encontrado.empNum);
            }
        }
        renderizarParticipantesSeleccionados_();
    }

    function aplicarEstadoCamposPorModo_() {
        const enAtencion = estaEnModoAtencion_();
        const bloquearCamposBase = enAtencion && !modoEdicionCampos_;
        cerrarDropdownParticipantes_();

        const bloqueados = [
            'sisreu-titulo',
            'sisreu-fecha',
            'sisreu-hora-ini',
            'sisreu-hora-fin',
            'sisreu-participante-input'
        ];

        bloqueados.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.disabled = bloquearCamposBase;
            el.classList.toggle('bg-stone-100', bloquearCamposBase);
            el.classList.toggle('text-stone-500', bloquearCamposBase);
            el.classList.toggle('cursor-not-allowed', bloquearCamposBase);
            el.classList.toggle('bg-white', !bloquearCamposBase);
            el.classList.toggle('text-stone-800', !bloquearCamposBase);
        });

        const txtAcuerdos = document.getElementById('sisreu-acuerdos');
        if (txtAcuerdos && puedeAtenderSolicitud_()) {
            txtAcuerdos.disabled = false;
            txtAcuerdos.classList.remove('bg-stone-100', 'text-stone-500', 'cursor-not-allowed');
            txtAcuerdos.classList.add('bg-white', 'text-stone-800');
        }

        renderizarParticipantesSeleccionados_();
        actualizarBotonesFormulario_();
    }

    function setearFormularioParaNuevaCaptura_(mensaje = 'Formulario listo para una nueva solicitud.') {
        modoEdicionCampos_ = false;
        limpiarAdjuntoPendiente_();
        window.SisReuCore?.cancelarEdicion_?.();
        document.getElementById('sisreu-form')?.reset();
        window.SisReuCore?.limpiarParticipantes_?.();
        poblarListaParticipantes_('');
        actualizarEstatusSuperiorDerecha_('SOLICITADA', '');
        renderizarBloqueRespuestaSolicitante_(null);
        aplicarEstadoCamposPorModo_();
        document.getElementById('sisreu-titulo')?.focus();
        if (mensaje) mostrarMensaje_(mensaje);
    }

    function cargarDetalleEnFormulario_(reg) {
        if (!reg) return;

        const folio = obtenerFolioDeRegistro_(reg);
        if (reg.bloqueada || resolverEstatusVisual_(reg) === 'VENCIDA') {
            modoEdicionCampos_ = false;
            window.SisReuCore?.cancelarEdicion_?.();
            mostrarMensaje_(
                `La solicitud${folio ? ` #${folio}` : ''} está VENCIDA y ya no se puede atender ni editar.`,
                true
            );
            actualizarBotonesFormulario_();
            return;
        }

        const tituloEl = document.getElementById('sisreu-titulo');
        if (!tituloEl) return;

        const estatusVal = resolverEstatusVisual_(reg);

        tituloEl.value = reg.titulo || reg.asunto || '';
        actualizarEstatusSuperiorDerecha_(estatusVal, folio);

        document.getElementById('sisreu-fecha').value = formatearFechaInput_(reg.fecha);
        document.getElementById('sisreu-hora-ini').value = formatearHoraInput_(reg.horaInicio);
        document.getElementById('sisreu-hora-fin').value = formatearHoraInput_(reg.horaFin);

        if (reg.participantesTexto) {
            cargarParticipantesDesdeTexto_(reg.participantesTexto);
        } else if (window.SisReuCore) {
            window.SisReuCore.limpiarParticipantes_();
        }

        aplicarEstadoCamposPorModo_();
        renderizarBloqueRespuestaSolicitante_(reg);

        const txtAcuerdos = document.getElementById('sisreu-acuerdos');
        if (txtAcuerdos && puedeAtenderSolicitud_()) {
            txtAcuerdos.value = reg.respuestaSolicitud || reg.acuerdos || '';
            if (!modoEdicionCampos_) txtAcuerdos.focus();
        }

        const lblAdj = document.getElementById('sisreu-adjunto-estado');
        if (lblAdj) {
            const tieneAdj = Boolean(String(reg.adjunto || '').trim());
            lblAdj.textContent = tieneAdj ? 'Adjunto guardado en la solicitud' : '';
        }
    }

    function intentarEditarSolicitud_(id) {
        if (!puedeEditarSolicitud_()) {
            mostrarMensaje_('No tienes permisos para editar esta solicitud.', true);
            return;
        }

        const res = window.SisReuCore.prepararEdicion_(String(id || '').trim());
        if (!res) return;
        if (res.bloqueada) {
            modoEdicionCampos_ = false;
            const folio = obtenerFolioDeRegistro_(res.registro) || String(id || '').trim();
            mostrarMensaje_(
                `La solicitud${folio ? ` #${folio}` : ''} está VENCIDA y ya no se puede atender ni editar.`,
                true
            );
            return;
        }

        const estatusActual = resolverEstatusVisual_(res);
        if (res.bloqueada || estatusActual === 'VENCIDA') {
            modoEdicionCampos_ = false;
            const folio = obtenerFolioDeRegistro_(res.registro || res) || String(id || '').trim();
            mostrarMensaje_(
                `La solicitud${folio ? ` #${folio}` : ''} está VENCIDA y ya no se puede atender ni editar.`,
                true
            );
            return;
        }
        if (estatusActual === 'PROGRAMADA') {
            mostrarMensaje_('Esta solicitud ya está PROGRAMADA y no se puede editar.', true);
            return;
        }

        modoEdicionCampos_ = true;
        cargarDetalleEnFormulario_(res);
        document.getElementById('sisreu-titulo')?.focus();
        document.getElementById('sisreu-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function enfocarFolioSolicitado_() {
        if (!window.SisReuCore) return;
        const folio = String(
            window.SisReuCore.state.folioFoco ||
            obtenerFolioDeRegistro_(window.SisReuCore.state.solicitudActiva) ||
            ''
        ).trim();

        if (!folio) return;

        const registro = (window.SisReuCore.state.reuniones || []).find((r) => obtenerFolioDeRegistro_(r) === folio);
        const selectorSeguro = (typeof CSS !== 'undefined' && typeof CSS.escape === 'function')
            ? CSS.escape(folio)
            : folio.replace(/["\\]/g, '\\$&');
        const fila = document.querySelector(`[data-reu-id="${selectorSeguro}"]`);
        if (fila) {
            fila.scrollIntoView({ behavior: 'smooth', block: 'center' });
            fila.classList.add('ring-2', 'ring-[#249444]', 'bg-emerald-50/80');
        }

        if (registro && document.getElementById('sisreu-titulo')) {
            const idReal = registro.id ?? obtenerFolioDeRegistro_(registro);
            const res = window.SisReuCore.prepararEdicion_(idReal);
            if (res?.bloqueada) {
                mostrarMensaje_(`La solicitud #${folio} está VENCIDA y ya no se puede atender.`, true);
            } else if (res) {
                modoEdicionCampos_ = false;
                cargarDetalleEnFormulario_(res);
            }
        }

        window.SisReuCore.state.folioFoco = '';
    }

    function abrirLifesizeDesdeFila_(folio) {
        if (!puedeVerLifesize_()) return;
        const folioLimpio = String(folio || '').trim();
        const reg = (window.SisReuCore?.state?.reuniones || []).find(
            (r) => obtenerFolioDeRegistro_(r) === folioLimpio
        );
        const salaReg = String(reg?.salaUrl || reg?.urlLifesize || reg?.enlaceLifesize || '').trim();
        const destino = obtenerUrlLifesize_(salaReg);

        let abierta = null;
        if (window.SriSoReuPanel && typeof window.SriSoReuPanel.abrirLifesize === 'function') {
            abierta = window.SriSoReuPanel.abrirLifesize(salaReg, folioLimpio);
        }
        if (!abierta && destino) {
            window.open(destino, '_blank', 'noopener,noreferrer');
        }
    }

    function renderizarTablaReuniones_() {
        const cuerpo = document.getElementById('sisreu-tabla-body');
        const contadorFiltro = document.getElementById('sisreu-contador-filtro');
        const thAcciones = document.getElementById('sisreu-th-acciones');
        if (!cuerpo || !window.SisReuCore) return;

        const filas = window.SisReuCore.obtenerReunionesOrdenadas_
            ? window.SisReuCore.obtenerReunionesOrdenadas_()
            : (window.SisReuCore.obtenerReunionesFiltradas_() || []);
        const perms = window.SisReuCore.state.contexto.permisos || {};
        const mostrarColAcciones = puedeAtenderSolicitud_();
        const puedeEditar = puedeEditarSolicitud_();
        const mostrarLifesize = puedeVerLifesize_();
        const hayAdjuntos = filas.some((r) => Boolean(String(r?.adjunto || r?.SRISRDtSAdj || '').trim()));
        const mostrarColumna = mostrarColAcciones || hayAdjuntos;
        const colspanVacio = mostrarColumna ? 6 : 5;

        if (thAcciones) thAcciones.classList.toggle('hidden', !mostrarColumna);
        if (contadorFiltro) contadorFiltro.textContent = `${filas.length} solicitud(es)`;

        if (filas.length === 0) {
            cuerpo.innerHTML = `
                <tr>
                    <td colspan="${colspanVacio}" class="px-4 py-8 text-center text-xs text-stone-400">
                        No hay solicitudes de reunión registradas.
                    </td>
                </tr>
            `;
            enfocarFolioSolicitado_();
            return;
        }

        cuerpo.innerHTML = filas.map((r) => {
            const folioFila = obtenerFolioDeRegistro_(r);
            const tituloFila = r.titulo || r.asunto || '';
            const solicitanteFila = r.solicitanteNombre
                ? `${r.solicitanteNombre}${r.solicitanteEmpNum ? ` (${r.solicitanteEmpNum})` : ''}`
                : (r.solicitanteEmpNum || '—');
            const fechaTxt = formatearFechaInput_(r.fecha);
            const hIni = formatearHoraInput_(r.horaInicio);
            const hFin = formatearHoraInput_(r.horaFin);
            const fechaHoraTxt = `${fechaTxt || '—'}${hIni ? ` ${hIni}${hFin ? `-${hFin}` : ''}` : ''}`;
            const estatusVisual = resolverEstatusVisual_(r);
            const esVencida = estatusVisual === 'VENCIDA';
            const estatusBase = String(r?.estatus || r?.SRISReuSts || 'SOLICITADA').trim().toUpperCase();
            const esProgramada = estatusVisual === 'PROGRAMADA' || estatusBase === 'PROGRAMADA';
            const esEditable = puedeEditar && !esVencida && !esProgramada; const badgeClases = clasesBadgeEstatus_(estatusVisual);
            const tieneAdjunto = Boolean(String(r.adjunto || r.SRISRDtSAdj || '').trim());

            const btnAdjunto = tieneAdjunto
                ? `<button type="button" data-accion="descargar-adjunto" data-id="${escaparHtml_(folioFila)}" class="px-2 py-1 rounded-lg text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 cursor-pointer">.ICS</button>`
                : '';

            const botonesAccion = [
                esEditable
                    ? `<button type="button" data-accion="editar" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 cursor-pointer">Editar</button>`
                    : '',
                mostrarLifesize
                    ? `<button type="button" data-accion="lifesize" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#249444] bg-emerald-50 hover:bg-emerald-100 cursor-pointer">Lifesize</button>`
                    : '',
                btnAdjunto,
                perms.eliminar
                    ? `<button type="button" data-accion="eliminar" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 cursor-pointer">Eliminar</button>`
                    : ''
            ].filter(Boolean).join('');

            const celdaAcciones = mostrarColumna
                ? `<td class="px-3 py-2 text-right whitespace-nowrap">
                    <div class="inline-flex items-center justify-end gap-1.5">${botonesAccion}</div>
                </td>`
                : '';

            return `
                <tr data-reu-id="${escaparHtml_(folioFila)}" data-vencida="${esVencida ? '1' : '0'}" class="border-b border-stone-100 hover:bg-stone-50/70 text-xs text-stone-700 transition-colors cursor-pointer">
                    <td class="px-3 py-2 font-mono text-[11px] font-bold text-stone-600 whitespace-nowrap">${escaparHtml_(folioFila)}</td>
                    <td class="px-3 py-2 text-stone-700 truncate">${escaparHtml_(solicitanteFila)}</td>
                    <td class="px-3 py-2 font-bold text-stone-800 truncate">${escaparHtml_(tituloFila)}</td>
                    <td class="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-stone-600">${escaparHtml_(fechaHoraTxt)}</td>
                    <td class="px-3 py-2 whitespace-nowrap">
                        <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClases}">
                            ${escaparHtml_(estatusVisual)}
                        </span>
                    </td>
                    ${celdaAcciones}
                </tr>
            `;
        }).join('');

        enfocarFolioSolicitado_();
    }

    async function guardarConEstatus_(estatusObjetivo) {
        if (!estaEnModoAtencion_() || modoEdicionCampos_) {
            intentarAgregarParticipanteDesdeInput_();
        }
        const participantes = (window.SisReuCore.state.participantesSeleccionados || []).map((p) => p.empNum);
        const puedeResponder = puedeAtenderSolicitud_();
        const respuestaVal = puedeResponder ? (document.getElementById('sisreu-acuerdos')?.value || '') : '';
        const activa = window.SisReuCore.state.solicitudActiva || {};
        const adjuntoFinal = String(adjuntoPendiente_ || activa.adjunto || '').trim();
        const salaFinal = String(activa.salaUrl || activa.urlLifesize || activa.enlaceLifesize || '').trim();

        if (puedeResponder && estatusObjetivo === 'PROGRAMADA' && !adjuntoFinal && !salaFinal) {
            mostrarMensaje_(
                'Debes adjuntar el archivo (.ics) o indicar el enlace o sala virtual para programar la reunión.',
                true
            );
            return;
        }

        const resp = await window.SisReuCore.guardarReunion_({
            titulo: document.getElementById('sisreu-titulo')?.value,
            asunto: document.getElementById('sisreu-titulo')?.value,
            estatus: estatusObjetivo,
            fecha: document.getElementById('sisreu-fecha')?.value,
            horaInicio: document.getElementById('sisreu-hora-ini')?.value,
            horaFin: document.getElementById('sisreu-hora-fin')?.value,
            participantes,
            acuerdos: respuestaVal,
            respuesta: respuestaVal,
            adjunto: adjuntoFinal,
            salaUrl: salaFinal
        });

        if (!resp.ok) {
            mostrarMensaje_(resp.mensaje, true);
            return;
        }

        if (puedeResponder) {
            setearFormularioParaNuevaCaptura_(resp.mensaje);
            renderizarTablaReuniones_();
            return;
        }

        modoEdicionCampos_ = false;
        limpiarAdjuntoPendiente_();
        const estatusFinal = window.SisReuCore.state.solicitudActiva?.estatus || estatusObjetivo;
        actualizarEstatusSuperiorDerecha_(estatusFinal, obtenerFolioDeRegistro_(activa));
        aplicarEstadoCamposPorModo_();
        renderizarTablaReuniones_();
        mostrarMensaje_(resp.mensaje, false);
    }

    function enlazarEventos_(puedeRechazar, puedeResponder) {
        const inpPart = document.getElementById('sisreu-participante-input');
        const dropdownPart = document.getElementById('sisreu-participantes-dropdown');
        const wrapperPart = document.getElementById('sisreu-participantes-wrapper');
        const chipsPart = document.getElementById('sisreu-participantes-chips');
        const inpAdj = document.getElementById('sisreu-adjunto-file');
        const lblAdj = document.getElementById('sisreu-adjunto-estado');
        const form = document.getElementById('sisreu-form');
        const btnRechazar = document.getElementById('sisreu-btn-rechazar');
        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
        const btnNueva = document.getElementById('sisreu-btn-nueva');
        const inputBuscar = document.getElementById('sisreu-buscar');
        const selectFiltroEst = document.getElementById('sisreu-filtro-estatus');
        const cuerpoTabla = document.getElementById('sisreu-tabla-body');

        inpPart?.addEventListener('focus', () => abrirDropdownParticipantes_(inpPart.value));
        inpPart?.addEventListener('input', () => abrirDropdownParticipantes_(inpPart.value));
        inpPart?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                intentarAgregarParticipanteDesdeInput_();
            } else if (e.key === 'Escape') {
                cerrarDropdownParticipantes_();
            }
        });

        dropdownPart?.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-pick-part]');
            if (!btn) return;
            agregarParticipantePorId_(btn.getAttribute('data-pick-part'));
        });

        document.addEventListener('click', (e) => {
            if (wrapperPart && !wrapperPart.contains(e.target)) cerrarDropdownParticipantes_();
        });

        chipsPart?.addEventListener('click', (e) => {
            if (estaEnModoAtencion_() && !modoEdicionCampos_) return;
            const btnQuitar = e.target.closest('button[data-quitar-part]');
            if (!btnQuitar) return;
            window.SisReuCore.quitarParticipante_(btnQuitar.getAttribute('data-quitar-part'));
            poblarListaParticipantes_(inpPart?.value || '');
            renderizarParticipantesSeleccionados_();
        });

        inpAdj?.addEventListener('change', async () => {
            const file = inpAdj.files?.[0];
            if (!file) {
                adjuntoPendiente_ = '';
                if (lblAdj) lblAdj.textContent = '';
                return;
            }
            try {
                adjuntoPendiente_ = await leerArchivoAdjunto_(file);
                if (lblAdj) lblAdj.textContent = `Listo: ${file.name}`;
            } catch (err) {
                adjuntoPendiente_ = '';
                mostrarMensaje_(err.message, true);
            }
        });

        btnCancelar?.addEventListener('click', () => setearFormularioParaNuevaCaptura_('Selección limpiada.'));
        btnNueva?.addEventListener('click', () => setearFormularioParaNuevaCaptura_('Formulario listo para una nueva solicitud.'));

        if (puedeRechazar) {
            btnRechazar?.addEventListener('click', async () => { await guardarConEstatus_('CANCELADA'); });
        }

        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            await guardarConEstatus_('PROGRAMADA');
        });

        inputBuscar?.addEventListener('input', () => {
            window.SisReuCore.state.filtroTexto = inputBuscar.value;
            renderizarTablaReuniones_();
        });

        selectFiltroEst?.addEventListener('change', () => {
            window.SisReuCore.state.filtroEstatus = selectFiltroEst.value;
            renderizarTablaReuniones_();
        });

        cuerpoTabla?.addEventListener('click', (e) => {
            const btnAdj = e.target.closest('button[data-accion="descargar-adjunto"]');
            if (btnAdj) {
                e.stopPropagation();
                descargarAdjuntoDeFila_(btnAdj.getAttribute('data-id'));
                return;
            }
            const btnLife = e.target.closest('button[data-accion="lifesize"]');
            if (btnLife) {
                e.stopPropagation();
                abrirLifesizeDesdeFila_(btnLife.getAttribute('data-id'));
                return;
            }
            const btnEdit = e.target.closest('button[data-accion="editar"]');
            if (btnEdit) {
                e.stopPropagation();
                intentarEditarSolicitud_(btnEdit.getAttribute('data-id'));
                return;
            }
            if (puedeResponder) {
                const btnDel = e.target.closest('button[data-accion="eliminar"]');
                if (btnDel) {
                    e.stopPropagation();
                    const idDel = btnDel.getAttribute('data-id');
                    if (!idDel) return;
                    const resp = window.SisReuCore.eliminarReunion_(idDel);
                    renderizarTablaReuniones_();
                    mostrarMensaje_(resp.mensaje, !resp.ok);
                    return;
                }
            }
            const fila = e.target.closest('tr[data-reu-id]');
            if (!fila) return;
            const id = fila.getAttribute('data-reu-id');
            if (!id) return;
            if (fila.getAttribute('data-vencida') === '1') {
                mostrarMensaje_(`La solicitud #${id} está VENCIDA y ya no se puede atender.`, true);
                return;
            }
            const reg = window.SisReuCore.prepararEdicion_(id);
            if (reg?.bloqueada) {
                mostrarMensaje_(`La solicitud #${id} está VENCIDA y ya no se puede atender.`, true);
                return;
            }
            if (reg) {
                modoEdicionCampos_ = false;
                limpiarAdjuntoPendiente_();
                cargarDetalleEnFormulario_(reg);
                document.getElementById('sisreu-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    }

    async function iniciarSubmoduloReunionesSis(opts = {}) {
        modoEdicionCampos_ = false;
        adjuntoPendiente_ = '';
        const contenedor = obtenerContenedor_();
        if (!contenedor || !window.SisReuCore || !window.SisReuCasc) return;

        const state = await window.SisReuCore.inicializar_(opts);
        const folioInicial = obtenerFolioDeRegistro_(state.solicitudActiva) || String(state.folioFoco || '').trim();
        const estatusInicial = resolverEstatusVisual_(state.solicitudActiva);
        const puedeResponder = puedeAtenderSolicitud_();
        const puedeRechazar = puedeRechazar_();
        const hayAdjuntos = (state.reuniones || []).some((r) => Boolean(String(r?.adjunto || r?.SRISRDtSAdj || '').trim()));
        const mostrarColumna = puedeResponder || hayAdjuntos;

        contenedor.innerHTML = `
            <section class="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-stone-200/70 space-y-6">
                <div class="border-b border-stone-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="font-extrabold text-[#16a34a] text-xl uppercase tracking-wide">${escaparHtml_(state.contexto.titulo)}</h3>
                    </div>
                    <span id="sisreu-estatus-badge" class="text-xs font-extrabold uppercase px-3 py-1 rounded-full bg-emerald-50 text-[#249444] border border-emerald-200/80">
                        Estatus: ${escaparHtml_(estatusInicial)} · Folio: ${escaparHtml_(folioInicial || '--')}
                    </span>
                </div>
                <div id="sisreu-alerta" class="hidden"></div>
                <form id="sisreu-form" class="grid grid-cols-1 md:grid-cols-3 gap-4 bg-stone-50/70 p-4 rounded-2xl border border-stone-200/70">
                    <div class="md:col-span-3">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Asunto / Tema de la reunión *</label>
                        <input id="sisreu-titulo" type="text" required placeholder="Ej. Revisión de infraestructura y redes"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Fecha *</label>
                        <input id="sisreu-fecha" type="date" required class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora inicio *</label>
                        <input id="sisreu-hora-ini" type="time" required class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora fin *</label>
                        <input id="sisreu-hora-fin" type="time" required class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div id="sisreu-participantes-wrapper" class="md:col-span-3 space-y-1.5 relative">
                        <label class="block text-xs font-bold text-stone-700">Participantes / Asistentes</label>
                        <input id="sisreu-participante-input" type="text" autocomplete="off"
                            placeholder="Selecciona o escribe un empleado (orden alfabético)..."
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                        <div id="sisreu-participantes-dropdown"
                            class="hidden absolute left-0 right-0 top-[62px] z-40 max-h-56 overflow-y-auto rounded-xl bg-white border border-stone-200 shadow-lg">
                        </div>
                        <div id="sisreu-participantes-chips" class="flex flex-wrap gap-1.5"></div>
                    </div>
                    ${puedeResponder ? `
                    <div class="md:col-span-3 space-y-2.5">
                        <div>
                            <label class="block text-xs font-bold text-stone-700 mb-1">Respuesta de solicitud</label>
                            <textarea id="sisreu-acuerdos" rows="2" placeholder="Escribe la respuesta o acuerdos de la reunión..."
                                class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800"></textarea>
                        </div>
                        <div class="flex flex-wrap items-center gap-3">
                            <label class="text-xs font-bold text-stone-700">Adjuntar archivo (.ics)</label>
                            <input id="sisreu-adjunto-file" type="file" accept=".ics,text/calendar"
                                class="text-xs text-stone-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-[#249444] hover:file:bg-emerald-100 cursor-pointer">
                            <span id="sisreu-adjunto-estado" class="text-[11px] font-semibold text-stone-500"></span>
                        </div>
                    </div>` : `
                    <div id="sisreu-solicitante-respuesta" class="hidden md:col-span-3"></div>`}
                    <div class="md:col-span-3 flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button type="button" id="sisreu-btn-nueva" class="hidden px-4 py-2 rounded-xl text-xs font-bold uppercase bg-emerald-50 text-[#249444] border border-emerald-200 hover:bg-emerald-100 cursor-pointer">
                            Nueva solicitud
                        </button>
                        <button type="button" id="sisreu-btn-cancelar" class="hidden px-4 py-2 rounded-xl text-xs font-bold bg-stone-200 text-stone-700 hover:bg-stone-300 cursor-pointer">
                            Cancelar
                        </button>
                        ${puedeRechazar ? `
                        <button type="button" id="sisreu-btn-rechazar" class="px-4 py-2 rounded-xl text-xs font-bold uppercase bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer">
                            RECHAZAR
                        </button>` : ''}
                        <button id="sisreu-btn-submit" type="submit" class="px-5 py-2 rounded-xl text-xs font-bold uppercase bg-[#249444] text-white hover:bg-[#1e7c38] cursor-pointer">
                            SOLICITUD AGENDADA
                        </button>
                    </div>
                </form>
                <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <input id="sisreu-buscar" type="search" placeholder="Buscar solicitud por folio, solicitante o asunto..."
                            class="w-full md:w-80 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                        <div class="flex items-center gap-2.5">
                            <select id="sisreu-filtro-estatus" class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                                <option value="TODOS">Todos los estatus</option>
                                ${construirOpcionesSelect_(window.SisReuCasc.ESTATUS_REUNION, (e) => e.id, (e) => e.label, 'TODOS', '')}
                            </select>
                            <span id="sisreu-contador-filtro" class="text-xs font-semibold text-stone-500 whitespace-nowrap">0 solicitud(es)</span>
                        </div>
                    </div>
                    <div class="max-h-[340px] overflow-y-auto overflow-x-auto rounded-2xl border border-stone-200/80">
                        <table class="w-full text-left border-collapse table-fixed">
                            <thead class="bg-stone-50 border-b border-stone-200 text-[11px] font-extrabold uppercase text-stone-600 sticky top-0 z-10">
                                <tr>
                                    <th class="px-3 py-2.5 w-16">Folio</th>
                                    <th class="px-3 py-2.5 w-64 md:w-72">Solicitante</th>
                                    <th class="px-3 py-2.5">Asunto / Tema</th>
                                    <th class="px-3 py-2.5 w-40">Fecha / Hora</th>
                                    <th class="px-3 py-2.5 w-28">Estatus</th>
                                    <th id="sisreu-th-acciones" class="${mostrarColumna ? '' : 'hidden '}px-3 py-2.5 w-52 md:w-56 text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody id="sisreu-tabla-body"></tbody>
                        </table>
                    </div>
                </div>
            </section>
        `;

        poblarListaParticipantes_('');
        aplicarEstadoCamposPorModo_();
        enlazarEventos_(puedeRechazar, puedeResponder);
        renderizarTablaReuniones_();
    }

    window.SisReuForm = {
        iniciar: iniciarSubmoduloReunionesSis,
        renderizarTabla: renderizarTablaReuniones_,
        renderizarTablaSolicitante: renderizarTablaReuniones_
    };
    window.iniciarSubmoduloReunionesSis = iniciarSubmoduloReunionesSis;
})(window);
