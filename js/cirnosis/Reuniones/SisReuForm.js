(function (window) {
    'use strict';

    const LIFESIZE_URL = 'https://login.lifesizecloud.com/ls/login/?source=nucleus.webclient&next=https%3A%2F%2Fwebapp.lifesize.com%2F&lang=en';
    const LIFESIZE_CREDS = {
        usuario: 'soporte.cirno@inifap.gob.mx',
        contrasena: 'Inifap2026-*'
    };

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
        if (!r || typeof r !== 'object') return '';
        const raw = r.SRISReuId ?? r.reuId ?? r.folio ?? r.id ?? '';
        return String(raw).trim().replace(/^#/, '');
    }

    function formatearFechaInput_(rawFecha) {
        const txt = String(rawFecha || '').trim();
        if (!txt) return '';
        if (/^\d{4}-\d{2}-\d{2}/.test(txt)) return txt.slice(0, 10);
        const d = new Date(txt);
        if (!isNaN(d.getTime())) {
            return d.toISOString().slice(0, 10);
        }
        return txt;
    }

    function formatearHoraInput_(rawHora) {
        const txt = String(rawHora || '').trim();
        if (!txt) return '';
        const match = txt.match(/(\d{2}:\d{2})/);
        return match ? match[1] : txt;
    }

    function actualizarEstatusSuperiorDerecha_(estatus) {
        const badge = document.getElementById('sisreu-estatus-badge');
        if (!badge) return;
        const val = String(estatus || 'SOLICITADA').trim().toUpperCase();
        badge.textContent = `Estatus: ${val}`;
    }

    function renderizarParticipantesSeleccionados_() {
        const cont = document.getElementById('sisreu-participantes-chips');
        if (!cont || !window.SisReuCore) return;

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
                <button type="button" data-quitar-part="${escaparHtml_(p.empNum)}" class="text-emerald-700 hover:text-red-600 font-black cursor-pointer leading-none">&times;</button>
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
        if (!empNum || !window.SisReuCore) return false;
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

    function renderizarEncabezadoSolicitudAbierta_() {
        const box = document.getElementById('sisreu-detalle-solicitud-header');
        if (!box || !window.SisReuCore) return;

        const sol = window.SisReuCore.state.solicitudActiva;
        const folio = obtenerFolioDeRegistro_(sol) || String(window.SisReuCore.state.folioFoco || '').trim();

        if (!sol && !folio) {
            box.innerHTML = '';
            return;
        }

        const asunto = sol?.asunto || sol?.titulo || 'Solicitud de reunión';
        const solicitante = sol?.solicitanteNombre
            ? `${sol.solicitanteNombre}${sol.solicitanteEmpNum ? ` (${sol.solicitanteEmpNum})` : ''}`
            : (sol?.solicitanteEmpNum || 'No especificado');
        const fecha = formatearFechaInput_(sol?.fecha) || '—';
        const hIni = formatearHoraInput_(sol?.horaInicio);
        const hFin = formatearHoraInput_(sol?.horaFin);
        const horario = hIni ? `${hIni}${hFin ? ` - ${hFin}` : ''}` : '—';
        const estatus = sol?.estatus || 'SOLICITADA';
        const participantes = sol?.participantesTexto || '';

        box.innerHTML = `
            <div class="rounded-2xl bg-emerald-50/70 border border-emerald-200/90 p-4 space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-[#249444] text-white text-[11px] font-black">
                        FOLIO #${escaparHtml_(folio)}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full bg-white text-stone-700 border border-stone-200 text-[10px] font-extrabold uppercase">
                        Estatus: ${escaparHtml_(estatus)}
                    </span>
                </div>
                <p class="text-sm font-extrabold text-stone-800 break-words">${escaparHtml_(asunto)}</p>
                <p class="text-[11px] text-stone-600">
                    <span class="font-bold">Solicitante:</span> ${escaparHtml_(solicitante)} ·
                    <span class="font-bold">Fecha:</span> ${escaparHtml_(fecha)} ·
                    <span class="font-bold">Horario:</span> <span class="font-mono">${escaparHtml_(horario)}</span>
                </p>
                ${participantes ? `<p class="text-[11px] text-stone-600"><span class="font-bold">Participantes:</span> ${escaparHtml_(participantes)}</p>` : ''}
            </div>
        `;
    }

    function cargarRegistroEnFormulario_(reg) {
        const tituloEl = document.getElementById('sisreu-titulo');
        if (!tituloEl) return;

        const puedeResponder = Boolean(window.SisReuCore?.state?.contexto?.puedeResponder);
        const estatusVal = reg && reg.estatus ? String(reg.estatus).toUpperCase() : 'SOLICITADA';

        tituloEl.value = reg ? (reg.titulo || reg.asunto || '') : '';
        actualizarEstatusSuperiorDerecha_(estatusVal);

        document.getElementById('sisreu-fecha').value = reg ? formatearFechaInput_(reg.fecha) : '';
        document.getElementById('sisreu-hora-ini').value = reg ? formatearHoraInput_(reg.horaInicio) : '';
        document.getElementById('sisreu-hora-fin').value = reg ? formatearHoraInput_(reg.horaFin) : '';

        if (reg && reg.participantesTexto) {
            cargarParticipantesDesdeTexto_(reg.participantesTexto);
        } else if (window.SisReuCore) {
            window.SisReuCore.limpiarParticipantes_();
            renderizarParticipantesSeleccionados_();
        }

        const txtAcuerdos = document.getElementById('sisreu-acuerdos');
        if (txtAcuerdos && puedeResponder) {
            txtAcuerdos.value = reg ? (reg.respuestaSolicitud || reg.acuerdos || '') : '';
        }

        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
        if (btnCancelar) btnCancelar.classList.toggle('hidden', !reg);

        renderizarEncabezadoSolicitudAbierta_();
    }

    function enfocarFolioSolicitado_() {
        if (!window.SisReuCore) return;
        const folio = String(
            window.SisReuCore.state.folioFoco ||
            obtenerFolioDeRegistro_(window.SisReuCore.state.solicitudActiva) ||
            ''
        ).trim();

        if (!folio) {
            renderizarEncabezadoSolicitudAbierta_();
            return;
        }

        const registro = (window.SisReuCore.state.reuniones || []).find((r) => obtenerFolioDeRegistro_(r) === folio);
        if (registro) {
            window.SisReuCore.state.solicitudActiva = registro;
        }

        renderizarEncabezadoSolicitudAbierta_();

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
            window.SisReuCore.prepararEdicion_(idReal);
            cargarRegistroEnFormulario_(registro);
            mostrarMensaje_(`Reunión #${folio} cargada.`, false);
        } else if (folio) {
            mostrarMensaje_(`Consultando folio #${folio}.`, false);
        }

        window.SisReuCore.state.folioFoco = '';
    }

    function cambiarTabAtencion_(tabKey) {
        if (!window.SisReuCore) return;
        const tabNorm = tabKey === 'LIFESIZE' ? 'LIFESIZE' : 'LISTADO';
        window.SisReuCore.state.tabAtencion = tabNorm;

        const tabBtnList = document.getElementById('sisreu-tab-listado');
        const tabBtnLife = document.getElementById('sisreu-tab-lifesize');
        const panelList = document.getElementById('sisreu-panel-listado');
        const panelLife = document.getElementById('sisreu-panel-lifesize');

        const esLife = tabNorm === 'LIFESIZE';

        if (tabBtnList) {
            tabBtnList.className = !esLife
                ? 'px-4 py-2 rounded-xl text-xs font-extrabold uppercase bg-white text-[#249444] shadow-2xs border border-stone-200 cursor-pointer'
                : 'px-4 py-2 rounded-xl text-xs font-extrabold uppercase text-stone-600 hover:text-stone-800 cursor-pointer';
        }
        if (tabBtnLife) {
            tabBtnLife.className = esLife
                ? 'px-4 py-2 rounded-xl text-xs font-extrabold uppercase bg-white text-[#249444] shadow-2xs border border-stone-200 cursor-pointer'
                : 'px-4 py-2 rounded-xl text-xs font-extrabold uppercase text-stone-600 hover:text-stone-800 cursor-pointer';
        }
        if (panelList) panelList.classList.toggle('hidden', esLife);
        if (panelLife) panelLife.classList.toggle('hidden', !esLife);
    }

    function iniciarSesionLifesizeAlCargar_() {
        const iframeLife = document.getElementById('sisreu-lifesize-iframe');
        const estadoBox = document.getElementById('sisreu-lifesize-estado');

        try {
            sessionStorage.setItem('sri_lifesize_credenciales', JSON.stringify(LIFESIZE_CREDS));
        } catch (e) { }

        if (estadoBox) {
            estadoBox.textContent = `Sesión configurada para ${LIFESIZE_CREDS.usuario}.`;
        }

        if (iframeLife && !iframeLife.src) {
            iframeLife.src = LIFESIZE_URL;
        }
    }

    async function copiarTextoPortapapeles_(texto, etiqueta = 'Dato') {
        const valor = String(texto || '');
        if (!valor) return;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(valor);
                mostrarMensaje_(`${etiqueta} copiado al portapapeles.`, false);
                return;
            }
        } catch (e) { }

        const aux = document.createElement('textarea');
        aux.value = valor;
        document.body.appendChild(aux);
        aux.select();
        try {
            document.execCommand('copy');
            mostrarMensaje_(`${etiqueta} copiado al portapapeles.`, false);
        } catch (e) {
            mostrarMensaje_(`No se pudo copiar ${etiqueta.toLowerCase()}.`, true);
        } finally {
            document.body.removeChild(aux);
        }
    }

    function renderizarTablaReuniones_() {
        const cuerpo = document.getElementById('sisreu-tabla-body');
        const contadorFiltro = document.getElementById('sisreu-contador-filtro');
        if (!cuerpo || !window.SisReuCore) return;

        const filas = window.SisReuCore.obtenerReunionesFiltradas_();
        const esAtendedor = Boolean(window.SisReuCore.state.contexto.esAtendedor);
        const perms = window.SisReuCore.state.contexto.permisos;

        if (contadorFiltro) {
            contadorFiltro.textContent = `${filas.length} solicitud(es)`;
        }

        if (filas.length === 0) {
            cuerpo.innerHTML = `
                <tr>
                    <td colspan="${esAtendedor ? '5' : '4'}" class="px-4 py-8 text-center text-xs text-stone-400">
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
                : (r.solicitanteEmpNum || '');
            const metaLinea = [
                solicitanteFila ? `Solicitante: ${solicitanteFila}` : '',
                r.participantesTexto ? `Participantes: ${r.participantesTexto}` : ''
            ].filter(Boolean).join(' · ');

            const fechaTxt = formatearFechaInput_(r.fecha);
            const hIni = formatearHoraInput_(r.horaInicio);
            const hFin = formatearHoraInput_(r.horaFin);
            const fechaHoraTxt = `${fechaTxt || '—'}${hIni ? ` · ${hIni}${hFin ? `-${hFin}` : ''}` : ''}`;

            return `
                <tr data-reu-id="${escaparHtml_(folioFila)}" class="border-b border-stone-100 hover:bg-stone-50/70 text-xs text-stone-700 transition-colors">
                    <td class="px-3 py-2 font-mono text-[11px] font-bold text-stone-600 whitespace-nowrap">#${escaparHtml_(folioFila)}</td>
                    <td class="px-3 py-2 max-w-0 w-full">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="font-bold text-stone-800 shrink-0">${escaparHtml_(tituloFila)}</span>
                            ${metaLinea ? `<span class="text-[11px] text-stone-500 truncate whitespace-nowrap" title="${escaparHtml_(metaLinea)}">· ${escaparHtml_(metaLinea)}</span>` : ''}
                        </div>
                    </td>
                    <td class="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-stone-600">${escaparHtml_(fechaHoraTxt)}</td>
                    <td class="px-3 py-2 whitespace-nowrap">
                        <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#249444] border border-emerald-200/70">
                            ${escaparHtml_(r.estatus || 'SOLICITADA')}
                        </span>
                    </td>
                    ${esAtendedor ? `
                    <td class="px-3 py-2 text-right whitespace-nowrap">
                        <button type="button" data-accion="atender" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#249444] bg-emerald-50 hover:bg-emerald-100 mr-1.5 cursor-pointer">Atender</button>
                        ${perms.eliminar ? `<button type="button" data-accion="eliminar" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 cursor-pointer">Eliminar</button>` : ''}
                    </td>` : ''}
                </tr>
            `;
        }).join('');

        enfocarFolioSolicitado_();
    }

    function enlazarEventos_(esAtendedor, puedeResponder) {
        const inpPart = document.getElementById('sisreu-participante-input');
        const dropdownPart = document.getElementById('sisreu-participantes-dropdown');
        const wrapperPart = document.getElementById('sisreu-participantes-wrapper');
        const chipsPart = document.getElementById('sisreu-participantes-chips');
        const form = document.getElementById('sisreu-form');
        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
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
            if (wrapperPart && !wrapperPart.contains(e.target)) {
                cerrarDropdownParticipantes_();
            }
        });

        chipsPart?.addEventListener('click', (e) => {
            const btnQuitar = e.target.closest('button[data-quitar-part]');
            if (!btnQuitar) return;
            window.SisReuCore.quitarParticipante_(btnQuitar.getAttribute('data-quitar-part'));
            poblarListaParticipantes_(inpPart?.value || '');
            renderizarParticipantesSeleccionados_();
        });

        btnCancelar?.addEventListener('click', () => {
            window.SisReuCore.cancelarEdicion_();
            cargarRegistroEnFormulario_(null);
            mostrarMensaje_('Selección limpiada.');
        });

        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            intentarAgregarParticipanteDesdeInput_();
            const participantes = (window.SisReuCore.state.participantesSeleccionados || []).map((p) => p.empNum);

            if (!esAtendedor) {
                const respSol = await window.SisReuCore.solicitarReunion_({
                    asunto: document.getElementById('sisreu-titulo')?.value,
                    titulo: document.getElementById('sisreu-titulo')?.value,
                    fecha: document.getElementById('sisreu-fecha')?.value,
                    horaInicio: document.getElementById('sisreu-hora-ini')?.value,
                    horaFin: document.getElementById('sisreu-hora-fin')?.value,
                    participantes
                });
                if (!respSol.ok) {
                    mostrarMensaje_(respSol.mensaje, true);
                    return;
                }
                form.reset();
                window.SisReuCore.limpiarParticipantes_();
                poblarListaParticipantes_('');
                renderizarParticipantesSeleccionados_();
                actualizarEstatusSuperiorDerecha_('SOLICITADA');
                renderizarTablaReuniones_();
                mostrarMensaje_(respSol.mensaje, false);
                return;
            }

            const acuerdosVal = puedeResponder ? (document.getElementById('sisreu-acuerdos')?.value || '') : '';
            const estatusActual = String(window.SisReuCore.state.solicitudActiva?.estatus || 'PROGRAMADA').toUpperCase();
            const resp = await window.SisReuCore.guardarReunion_({
                titulo: document.getElementById('sisreu-titulo')?.value,
                asunto: document.getElementById('sisreu-titulo')?.value,
                estatus: estatusActual,
                fecha: document.getElementById('sisreu-fecha')?.value,
                horaInicio: document.getElementById('sisreu-hora-ini')?.value,
                horaFin: document.getElementById('sisreu-hora-fin')?.value,
                participantes,
                acuerdos: acuerdosVal,
                respuesta: acuerdosVal
            });

            if (!resp.ok) {
                mostrarMensaje_(resp.mensaje, true);
                return;
            }

            actualizarEstatusSuperiorDerecha_(window.SisReuCore.state.solicitudActiva?.estatus || estatusActual);
            renderizarTablaReuniones_();
            renderizarEncabezadoSolicitudAbierta_();
            mostrarMensaje_(resp.mensaje, false);
        });

        inputBuscar?.addEventListener('input', () => {
            window.SisReuCore.state.filtroTexto = inputBuscar.value;
            renderizarTablaReuniones_();
        });

        selectFiltroEst?.addEventListener('change', () => {
            window.SisReuCore.state.filtroEstatus = selectFiltroEst.value;
            renderizarTablaReuniones_();
        });

        if (esAtendedor) {
            document.getElementById('sisreu-tab-listado')?.addEventListener('click', () => cambiarTabAtencion_('LISTADO'));
            document.getElementById('sisreu-tab-lifesize')?.addEventListener('click', () => cambiarTabAtencion_('LIFESIZE'));
            document.getElementById('sisreu-btn-copiar-usr')?.addEventListener('click', () => copiarTextoPortapapeles_(LIFESIZE_CREDS.usuario, 'Usuario Lifesize'));
            document.getElementById('sisreu-btn-copiar-pwd')?.addEventListener('click', () => copiarTextoPortapapeles_(LIFESIZE_CREDS.contrasena, 'Contraseña Lifesize'));
            document.getElementById('sisreu-btn-abrir-lifesize')?.addEventListener('click', () => {
                window.open(LIFESIZE_URL, '_blank', 'noopener,noreferrer');
                const iframeLife = document.getElementById('sisreu-lifesize-iframe');
                if (iframeLife && !iframeLife.src) iframeLife.src = LIFESIZE_URL;
            });

            cuerpoTabla?.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-accion]');
                if (!btn) return;
                const accion = btn.getAttribute('data-accion');
                const id = btn.getAttribute('data-id');
                if (!id) return;

                if (accion === 'atender' || accion === 'editar') {
                    const reg = window.SisReuCore.prepararEdicion_(id);
                    if (reg) {
                        cargarRegistroEnFormulario_(reg);
                        mostrarMensaje_(`Reunión #${obtenerFolioDeRegistro_(reg)} cargada.`, false);
                        document.getElementById('sisreu-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                } else if (accion === 'eliminar') {
                    const resp = window.SisReuCore.eliminarReunion_(id);
                    renderizarTablaReuniones_();
                    mostrarMensaje_(resp.mensaje, !resp.ok);
                }
            });
        }
    }

    async function iniciarSubmoduloReunionesSis(opts = {}) {
        const contenedor = obtenerContenedor_();
        if (!contenedor || !window.SisReuCore || !window.SisReuCasc) return;

        const state = await window.SisReuCore.inicializar_(opts);
        const esAtendedor = Boolean(state.contexto.esAtendedor);
        const puedeResponder = Boolean(state.contexto.puedeResponder);
        const textoBoton = esAtendedor ? 'SOLICITUD AGENDADA' : 'SOLICITAR REUNION';
        const estatusInicial = String(state.solicitudActiva?.estatus || 'SOLICITADA').toUpperCase();

        contenedor.innerHTML = `
            <section class="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-stone-200/70 space-y-6">
                <div class="border-b border-stone-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="font-extrabold text-[#16a34a] text-xl uppercase tracking-wide">${escaparHtml_(state.contexto.titulo)}</h3>
                    </div>
                    <span id="sisreu-estatus-badge" class="text-xs font-extrabold uppercase px-3 py-1 rounded-full bg-emerald-50 text-[#249444] border border-emerald-200/80">
                        Estatus: ${escaparHtml_(estatusInicial)}
                    </span>
                </div>

                <div id="sisreu-detalle-solicitud-header"></div>
                <div id="sisreu-alerta" class="hidden"></div>

                <form id="sisreu-form" class="grid grid-cols-1 md:grid-cols-3 gap-4 bg-stone-50/70 p-4 rounded-2xl border border-stone-200/70">
                    <div class="md:col-span-3">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Asunto / Tema de la reunión *</label>
                        <input id="sisreu-titulo" type="text" required placeholder="Ej. Revisión de infraestructura y redes"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Fecha *</label>
                        <input id="sisreu-fecha" type="date" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora inicio *</label>
                        <input id="sisreu-hora-ini" type="time" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora fin *</label>
                        <input id="sisreu-hora-fin" type="time" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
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
                    <div class="md:col-span-3">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Respuesta de solicitud / Acuerdos</label>
                        <textarea id="sisreu-acuerdos" rows="2" placeholder="Escribe los detalles de agenda o acuerdos de la reunión..."
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800"></textarea>
                    </div>` : ''}

                    <div class="md:col-span-3 flex items-center justify-end gap-2 pt-1">
                        <button type="button" id="sisreu-btn-cancelar" class="hidden px-4 py-2 rounded-xl text-xs font-bold bg-stone-200 text-stone-700 hover:bg-stone-300 cursor-pointer">
                            Cancelar
                        </button>
                        <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold uppercase bg-[#249444] text-white hover:bg-[#1e7c38] cursor-pointer">
                            ${escaparHtml_(textoBoton)}
                        </button>
                    </div>
                </form>

                ${esAtendedor ? `
                <div class="space-y-4">
                    <div class="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-stone-100 border border-stone-200/80">
                        <button type="button" id="sisreu-tab-listado"
                            class="px-4 py-2 rounded-xl text-xs font-extrabold uppercase bg-white text-[#249444] shadow-2xs border border-stone-200 cursor-pointer">
                            Solicitudes
                        </button>
                        <button type="button" id="sisreu-tab-lifesize"
                            class="px-4 py-2 rounded-xl text-xs font-extrabold uppercase text-stone-600 hover:text-stone-800 cursor-pointer">
                            Lifesize
                        </button>
                    </div>

                    <div id="sisreu-panel-listado" class="space-y-3">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <input id="sisreu-buscar" type="search" placeholder="Buscar solicitud por folio, asunto, solicitante o participante..."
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
                                        <th class="px-3 py-2.5 w-20">Folio</th>
                                        <th class="px-3 py-2.5">Solicitud / Reunión</th>
                                        <th class="px-3 py-2.5 w-44">Fecha / Hora</th>
                                        <th class="px-3 py-2.5 w-32">Estatus</th>
                                        <th class="px-3 py-2.5 w-36 text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody id="sisreu-tabla-body"></tbody>
                            </table>
                        </div>
                    </div>

                    <div id="sisreu-panel-lifesize" class="hidden space-y-4 bg-stone-50/70 p-4 md:p-5 rounded-2xl border border-stone-200/80">
                        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 pb-3">
                            <div>
                                <h4 class="text-xs font-extrabold uppercase tracking-wide text-stone-800">Conexión Lifesize</h4>
                                <p id="sisreu-lifesize-estado" class="text-[11px] text-stone-500">Acceso directo a <span class="font-mono font-semibold text-stone-700">${escaparHtml_(LIFESIZE_URL)}</span></p>
                            </div>
                            <button type="button" id="sisreu-btn-abrir-lifesize"
                                class="px-4 py-2 rounded-xl text-xs font-bold uppercase bg-[#249444] text-white hover:bg-[#1e7c38] cursor-pointer">
                                Abrir Lifesize
                            </button>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div class="bg-white rounded-xl border border-stone-200 p-3 flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <span class="block text-[10px] font-bold uppercase text-stone-400">Usuario</span>
                                    <span id="sisreu-lifesize-usr" class="font-mono font-bold text-stone-800 break-all">${escaparHtml_(LIFESIZE_CREDS.usuario)}</span>
                                </div>
                                <button type="button" id="sisreu-btn-copiar-usr"
                                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer shrink-0">
                                    Copiar
                                </button>
                            </div>

                            <div class="bg-white rounded-xl border border-stone-200 p-3 flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <span class="block text-[10px] font-bold uppercase text-stone-400">Contraseña</span>
                                    <span id="sisreu-lifesize-pwd" class="font-mono font-bold text-stone-800 break-all">${escaparHtml_(LIFESIZE_CREDS.contrasena)}</span>
                                </div>
                                <button type="button" id="sisreu-btn-copiar-pwd"
                                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer shrink-0">
                                    Copiar
                                </button>
                            </div>
                        </div>

                        <div class="rounded-xl border border-stone-200 bg-white overflow-hidden">
                            <iframe id="sisreu-lifesize-iframe" title="Lifesize WebApp"
                                class="w-full h-[420px] border-0"></iframe>
                            <p class="px-3 py-2 text-[11px] text-stone-500 bg-stone-50 border-t border-stone-200">
                                Si Lifesize bloquea el inicio de sesión automático dentro del marco por seguridad del navegador, usa el botón <strong>Abrir Lifesize</strong> y pega las credenciales con <strong>Copiar</strong>.
                            </p>
                        </div>
                    </div>
                </div>
                ` : `
                <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <input id="sisreu-buscar" type="search" placeholder="Buscar solicitud por folio, asunto o participante..."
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
                                    <th class="px-3 py-2.5 w-20">Folio</th>
                                    <th class="px-3 py-2.5">Solicitud / Reunión</th>
                                    <th class="px-3 py-2.5 w-44">Fecha / Hora</th>
                                    <th class="px-3 py-2.5 w-32">Estatus</th>
                                </tr>
                            </thead>
                            <tbody id="sisreu-tabla-body"></tbody>
                        </table>
                    </div>
                </div>
                `}
            </section>
        `;

        poblarListaParticipantes_('');
        renderizarParticipantesSeleccionados_();
        enlazarEventos_(esAtendedor, puedeResponder);
        if (esAtendedor) {
            iniciarSesionLifesizeAlCargar_();
        }
        renderizarEncabezadoSolicitudAbierta_();
        renderizarTablaReuniones_();
    }

    window.SisReuForm = {
        iniciar: iniciarSubmoduloReunionesSis,
        renderizarTabla: renderizarTablaReuniones_,
        renderizarTablaSolicitante: renderizarTablaReuniones_
    };
    window.iniciarSubmoduloReunionesSis = iniciarSubmoduloReunionesSis;
})(window);