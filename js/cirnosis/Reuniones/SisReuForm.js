(function (window) {
    'use strict';

    const LIFESIZE_URL = 'https://webapp.lifesize.com/';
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
        const raw = r.SRISReuId ?? r.srisreuid ?? r.reuId ?? r.folio ?? r.Folio ?? r.id ?? r.Id ?? '';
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

    function renderizarEncabezadoSolicitudAbierta_() {
        const box = document.getElementById('sisreu-detalle-solicitud-header');
        if (!box || !window.SisReuCore) return;

        const sol = window.SisReuCore.state.solicitudActiva;
        const folio = obtenerFolioDeRegistro_(sol) || String(window.SisReuCore.state.folioFoco || '').trim();

        if (!sol && !folio) {
            box.innerHTML = `
                <div class="rounded-2xl bg-stone-50 border border-stone-200/80 px-4 py-3 text-xs text-stone-500">
                    Selecciona una solicitud del listado para ver sus datos y marcarla como solicitud agendada.
                </div>
            `;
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
        const participantes = sol?.participantesTexto || (Array.isArray(sol?.participantes)
            ? sol.participantes.map((p) => (typeof p === 'object' ? `${p.empNum} - ${p.nombre || p.empNum}` : p)).join(', ')
            : String(sol?.participantes || ''));

        box.innerHTML = `
            <div class="rounded-2xl bg-emerald-50/70 border border-emerald-200/90 p-4 space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-[#249444] text-white text-[11px] font-black">
                        FOLIO #${escaparHtml_(folio)}
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full bg-white text-stone-700 border border-stone-200 text-[10px] font-extrabold uppercase">
                        ${escaparHtml_(estatus)}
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
            mostrarMensaje_(`Reunión #${folio} cargada para agendar.`, false);
        } else if (folio) {
            mostrarMensaje_(`Consultando folio #${folio}.`, false);
        }

        window.SisReuCore.state.folioFoco = '';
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

    function renderChipsParticipantesSolicitante_() {
        const cont = document.getElementById('sisreu-chips-participantes');
        if (!cont || !window.SisReuCore) return;

        const lista = window.SisReuCore.state.participantesSeleccionados || [];
        if (lista.length === 0) {
            cont.innerHTML = `<span class="text-[11px] text-stone-400 italic">Sin participantes agregados aún.</span>`;
            return;
        }

        cont.innerHTML = lista.map((p) => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-[#16a34a] border border-emerald-200">
                <span>${escaparHtml_(p.empNum)} - ${escaparHtml_(p.nombre)}</span>
                <button type="button" data-quitar-part="${escaparHtml_(p.empNum)}" class="text-emerald-700 hover:text-red-600 font-black cursor-pointer" title="Quitar">×</button>
            </span>
        `).join('');
    }

    function renderSugerenciasParticipantesSolicitante_(filtro = '', mostrarTodo = false) {
        const box = document.getElementById('sisreu-sugerencias-part');
        if (!box || !window.SisReuCore || !window.SisReuCasc) return;

        const q = String(filtro || '').trim();
        if (!q && !mostrarTodo) {
            box.classList.add('hidden');
            box.innerHTML = '';
            return;
        }

        const coincidencias = window.SisReuCasc.filtrarParticipantesPorTexto_(
            window.SisReuCore.state.catalogoParticipantes || [],
            q
        );

        if (coincidencias.length === 0) {
            box.innerHTML = `<div class="px-3 py-2 text-[11px] text-stone-400">Sin coincidencias para "${escaparHtml_(q)}".</div>`;
            box.classList.remove('hidden');
            return;
        }

        box.innerHTML = coincidencias.map((p) => `
            <button type="button" data-elegir-part="${escaparHtml_(p.empNum)}"
                class="w-full text-left px-3 py-2 text-xs text-stone-700 hover:bg-emerald-50 hover:text-[#16a34a] flex items-center justify-between gap-2 border-b border-stone-100 last:border-b-0 cursor-pointer">
                <span class="font-semibold">${escaparHtml_(p.nombre)}</span>
                <span class="font-mono text-[11px] font-bold text-stone-500">#${escaparHtml_(p.empNum)}</span>
            </button>
        `).join('');
        box.classList.remove('hidden');
    }

    function renderizarTablaSolicitante_() {
        const cuerpo = document.getElementById('sisreu-tabla-solicitante-body');
        const contador = document.getElementById('sisreu-contador');
        if (!cuerpo || !window.SisReuCore) return;

        const filas = window.SisReuCore.obtenerReunionesFiltradas_();
        if (contador) contador.textContent = `${filas.length} solicitud(es)`;

        if (filas.length === 0) {
            cuerpo.innerHTML = `
                <tr>
                    <td colspan="6" class="px-4 py-8 text-center text-xs text-stone-400">
                        No has enviado solicitudes de reunión.
                    </td>
                </tr>
            `;
            enfocarFolioSolicitado_();
            return;
        }

        cuerpo.innerHTML = filas.map((r) => {
            const folioFila = obtenerFolioDeRegistro_(r);
            const asunto = r.asunto || r.titulo || '';
            const participantes = r.participantesTexto || (Array.isArray(r.participantes)
                ? r.participantes.map((p) => (typeof p === 'object' ? `${p.empNum} - ${p.nombre || p.empNum}` : p)).join(', ')
                : String(r.participantes || ''));

            return `
                <tr data-reu-id="${escaparHtml_(folioFila)}" class="border-b border-stone-100 hover:bg-stone-50/70 text-xs text-stone-700 transition-colors">
                    <td class="px-3 py-2.5 font-bold text-stone-800">${escaparHtml_(asunto)}</td>
                    <td class="px-3 py-2.5 whitespace-nowrap">${escaparHtml_(formatearFechaInput_(r.fecha))}</td>
                    <td class="px-3 py-2.5 whitespace-nowrap font-mono">${escaparHtml_(formatearHoraInput_(r.horaInicio))}</td>
                    <td class="px-3 py-2.5 whitespace-nowrap font-mono">${escaparHtml_(formatearHoraInput_(r.horaFin) || '—')}</td>
                    <td class="px-3 py-2.5">
                        <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            ${escaparHtml_(r.estatus || 'SOLICITADA')}
                        </span>
                    </td>
                    <td class="px-3 py-2.5 text-stone-600">${escaparHtml_(participantes || '—')}</td>
                </tr>
            `;
        }).join('');

        enfocarFolioSolicitado_();
    }

    function renderizarVistaSolicitante_(contenedor, state) {
        contenedor.innerHTML = `
            <section class="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-stone-200/70 space-y-6">
                <div class="border-b border-stone-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="font-extrabold text-[#16a34a] text-xl uppercase tracking-wide">${escaparHtml_(state.contexto.titulo)}</h3>
                    </div>
                    <span id="sisreu-contador" class="text-xs font-bold text-stone-600 bg-stone-100 px-3 py-1 rounded-full">0 solicitud(es)</span>
                </div>

                <div id="sisreu-alerta" class="hidden"></div>

                <form id="sisreu-form-solicitante" class="grid grid-cols-1 md:grid-cols-4 gap-4 bg-stone-50/70 p-4 rounded-2xl border border-stone-200/70">
                    <div class="md:col-span-2">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Asunto *</label>
                        <input id="sisreu-sol-asunto" type="text" required placeholder="Asunto de la reunión"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Fecha *</label>
                        <input id="sisreu-sol-fecha" type="date" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Estatus</label>
                        <input id="sisreu-sol-estatus" type="text" value="SOLICITADA" readonly
                            class="w-full rounded-xl border border-stone-200 bg-stone-100 px-3 py-2 text-xs font-bold text-stone-600">
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora de inicio *</label>
                        <input id="sisreu-sol-hora-ini" type="time" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora fin *</label>
                        <input id="sisreu-sol-hora-fin" type="time" required
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div id="sisreu-wrap-part" class="md:col-span-2 relative">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Participantes (Regional)</label>
                        <div class="flex gap-2">
                            <input id="sisreu-sol-buscar-part" type="text" autocomplete="off"
                                placeholder="Escribe número o nombre del empleado..."
                                class="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            <button type="button" id="sisreu-btn-add-part" class="px-4 py-2 rounded-xl text-xs font-bold bg-stone-800 text-white hover:bg-stone-700 cursor-pointer shrink-0">
                                Agregar
                            </button>
                        </div>
                        <div id="sisreu-sugerencias-part" class="hidden absolute left-0 right-16 top-full mt-1 bg-white rounded-xl border border-stone-200 shadow-lg max-h-56 overflow-y-auto z-20"></div>
                    </div>

                    <div id="sisreu-chips-participantes" class="md:col-span-4 flex flex-wrap gap-2 pt-1"></div>

                    <div class="md:col-span-4 flex justify-end pt-1">
                        <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#249444] text-white hover:bg-[#1e7c38] cursor-pointer">
                            SOLICITAR REUNION
                        </button>
                    </div>
                </form>

                <div class="space-y-3">
                    <h4 class="text-xs font-extrabold uppercase text-stone-700">Mis reuniones solicitadas</h4>
                    <div class="overflow-x-auto rounded-2xl border border-stone-200/80">
                        <table class="w-full text-left border-collapse">
                            <thead class="bg-stone-50 border-b border-stone-200 text-[11px] font-extrabold uppercase text-stone-600">
                                <tr>
                                    <th class="px-3 py-2.5">Asunto</th>
                                    <th class="px-3 py-2.5">Fecha</th>
                                    <th class="px-3 py-2.5">Hora inicio</th>
                                    <th class="px-3 py-2.5">Hora fin</th>
                                    <th class="px-3 py-2.5">Estatus</th>
                                    <th class="px-3 py-2.5">Participantes</th>
                                </tr>
                            </thead>
                            <tbody id="sisreu-tabla-solicitante-body"></tbody>
                        </table>
                    </div>
                </div>
            </section>
        `;

        const wrapPart = document.getElementById('sisreu-wrap-part');
        const inpPart = document.getElementById('sisreu-sol-buscar-part');
        const boxSug = document.getElementById('sisreu-sugerencias-part');

        const intentarAgregarDesdeInput = (valorForzado = null) => {
            const texto = valorForzado !== null ? String(valorForzado) : String(inpPart?.value || '');
            if (!texto.trim()) return false;
            const agregado = window.SisReuCore.agregarParticipante_(texto);
            if (!agregado) {
                mostrarMensaje_('Selecciona o escribe una coincidencia válida de un participante de tu regional.', true);
                return false;
            }
            if (inpPart) inpPart.value = '';
            renderSugerenciasParticipantesSolicitante_('', false);
            renderChipsParticipantesSolicitante_();
            return true;
        };

        inpPart?.addEventListener('focus', () => {
            renderSugerenciasParticipantesSolicitante_(inpPart.value, true);
        });

        inpPart?.addEventListener('input', () => {
            renderSugerenciasParticipantesSolicitante_(inpPart.value, true);
        });

        inpPart?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                intentarAgregarDesdeInput();
            } else if (e.key === 'Escape') {
                renderSugerenciasParticipantesSolicitante_('', false);
            }
        });

        document.addEventListener('click', (e) => {
            if (!wrapPart || wrapPart.contains(e.target)) return;
            renderSugerenciasParticipantesSolicitante_('', false);
        });

        boxSug?.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-elegir-part]');
            if (!btn) return;
            const empNum = btn.getAttribute('data-elegir-part');
            intentarAgregarDesdeInput(empNum);
        });

        document.getElementById('sisreu-btn-add-part')?.addEventListener('click', () => {
            intentarAgregarDesdeInput();
        });

        document.getElementById('sisreu-chips-participantes')?.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-quitar-part]');
            if (!btn) return;
            window.SisReuCore.quitarParticipante_(btn.getAttribute('data-quitar-part'));
            renderChipsParticipantesSolicitante_();
        });

        document.getElementById('sisreu-form-solicitante')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const resp = await window.SisReuCore.solicitarReunion_({
                asunto: document.getElementById('sisreu-sol-asunto')?.value,
                fecha: document.getElementById('sisreu-sol-fecha')?.value,
                horaInicio: document.getElementById('sisreu-sol-hora-ini')?.value,
                horaFin: document.getElementById('sisreu-sol-hora-fin')?.value,
                estatus: 'SOLICITADA'
            });

            if (!resp.ok) {
                mostrarMensaje_(resp.mensaje, true);
                return;
            }

            e.target.reset();
            const inpEst = document.getElementById('sisreu-sol-estatus');
            if (inpEst) inpEst.value = 'SOLICITADA';
            renderSugerenciasParticipantesSolicitante_('', false);
            renderChipsParticipantesSolicitante_();
            renderizarTablaSolicitante_();
            mostrarMensaje_(resp.mensaje, false);
        });

        renderChipsParticipantesSolicitante_();
        renderizarTablaSolicitante_();
    }

    function poblarSelectCentros_(regId, cenSeleccionado = '') {
        const selectCentro = document.getElementById('sisreu-centro');
        if (!selectCentro || !window.SisReuCasc) return;

        const centros = window.SisReuCasc.filtrarCentrosPorRegional_(regId);
        selectCentro.innerHTML = construirOpcionesSelect_(
            centros,
            (c) => c.SRICenId ?? c.CenId ?? c.id,
            (c) => c.SRICenNom ?? c.CenNom ?? c.nombre,
            cenSeleccionado,
            'Todos / Sin centro específico'
        );
    }

    function actualizarEtiquetaLugar_(modalidad) {
        const lblLugar = document.getElementById('sisreu-lbl-lugar');
        const inputLugar = document.getElementById('sisreu-lugar');
        if (!lblLugar || !inputLugar || !window.SisReuCasc) return;

        const reglas = window.SisReuCasc.resolverCamposRequeridos_(modalidad);
        lblLugar.textContent = reglas.etiquetaLugar;
        inputLugar.placeholder = modalidad === 'VIRTUAL'
            ? LIFESIZE_URL
            : 'Ej. Sala de juntas / Centro experimental';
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
        const contador = document.getElementById('sisreu-contador');
        if (!cuerpo || !window.SisReuCore) return;

        const filas = window.SisReuCore.obtenerReunionesFiltradas_();
        const perms = window.SisReuCore.state.contexto.permisos;

        if (contador) contador.textContent = `${filas.length} solicitud(es)`;

        if (filas.length === 0) {
            cuerpo.innerHTML = `
                <tr>
                    <td colspan="6" class="px-4 py-8 text-center text-xs text-stone-400">
                        No hay solicitudes de reunión registradas con los filtros actuales.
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

            return `
                <tr data-reu-id="${escaparHtml_(folioFila)}" class="border-b border-stone-100 hover:bg-stone-50/70 text-xs text-stone-700 transition-colors">
                    <td class="px-3 py-2.5 font-mono text-[11px] font-bold text-stone-600">#${escaparHtml_(folioFila)}</td>
                    <td class="px-3 py-2.5">
                        <div class="font-bold text-stone-800">${escaparHtml_(tituloFila)}</div>
                        <div class="text-[11px] text-stone-500">
                            ${solicitanteFila ? `Solicitante: ${escaparHtml_(solicitanteFila)} · ` : ''}${escaparHtml_(r.tipo || 'ORDINARIA')} · ${escaparHtml_(r.modalidad || 'PRESENCIAL')}
                        </div>
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                        <div>${escaparHtml_(formatearFechaInput_(r.fecha))}</div>
                        <div class="text-[11px] text-stone-500">${escaparHtml_(formatearHoraInput_(r.horaInicio))}${r.horaFin ? ` - ${escaparHtml_(formatearHoraInput_(r.horaFin))}` : ''}</div>
                    </td>
                    <td class="px-3 py-2.5">${escaparHtml_(r.sedeOLugar || '—')}</td>
                    <td class="px-3 py-2.5">
                        <span class="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-[#249444] border border-emerald-200/70">
                            ${escaparHtml_(r.estatus || 'SOLICITADA')}
                        </span>
                    </td>
                    <td class="px-3 py-2.5 text-right whitespace-nowrap">
                        <button type="button" data-accion="atender" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#249444] bg-emerald-50 hover:bg-emerald-100 mr-1.5 cursor-pointer">Atender</button>
                        ${perms.eliminar ? `<button type="button" data-accion="eliminar" data-id="${escaparHtml_(folioFila)}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 cursor-pointer">Eliminar</button>` : ''}
                    </td>
                </tr>
            `;
        }).join('');

        enfocarFolioSolicitado_();
    }

    function cargarRegistroEnFormulario_(reg) {
        const tituloEl = document.getElementById('sisreu-titulo');
        if (!tituloEl) return;

        const tituloValor = reg ? (reg.titulo || reg.asunto || '') : '';
        const modalidadVal = reg && reg.modalidad ? String(reg.modalidad).toUpperCase() : 'PRESENCIAL';
        const estatusVal = reg && reg.estatus ? String(reg.estatus).toUpperCase() : 'PROGRAMADA';
        const regIdVal = reg ? String(reg.regId ?? reg.SRIRegId ?? '').trim() : '';
        const cenIdVal = reg ? String(reg.cenId ?? reg.SRICenId ?? '').trim() : '';

        tituloEl.value = tituloValor;
        document.getElementById('sisreu-tipo').value = reg && reg.tipo ? String(reg.tipo).toUpperCase() : 'ORDINARIA';
        document.getElementById('sisreu-modalidad').value = modalidadVal;
        document.getElementById('sisreu-estatus').value = estatusVal;
        document.getElementById('sisreu-fecha').value = reg ? formatearFechaInput_(reg.fecha) : '';
        document.getElementById('sisreu-hora-ini').value = reg ? formatearHoraInput_(reg.horaInicio) : '';
        document.getElementById('sisreu-hora-fin').value = reg ? formatearHoraInput_(reg.horaFin) : '';
        document.getElementById('sisreu-regional').value = regIdVal;
        poblarSelectCentros_(regIdVal, cenIdVal);
        actualizarEtiquetaLugar_(modalidadVal);
        document.getElementById('sisreu-lugar').value = reg ? (reg.sedeOLugar || reg.lugar || '') : '';
        document.getElementById('sisreu-participantes').value = reg
            ? (reg.participantesTexto || (Array.isArray(reg.participantes)
                ? reg.participantes.map((p) => (typeof p === 'object' ? `${p.empNum} - ${p.nombre || p.empNum}` : p)).join(', ')
                : String(reg.participantes || '')))
            : '';
        document.getElementById('sisreu-acuerdos').value = reg ? (reg.respuestaSolicitud || reg.acuerdos || '') : '';

        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
        if (btnCancelar) btnCancelar.classList.toggle('hidden', !reg);

        renderizarEncabezadoSolicitudAbierta_();
    }

    function enlazarEventosSistemas_() {
        const selectReg = document.getElementById('sisreu-regional');
        const selectMod = document.getElementById('sisreu-modalidad');
        const form = document.getElementById('sisreu-form');
        const btnCancelar = document.getElementById('sisreu-btn-cancelar');
        const inputBuscar = document.getElementById('sisreu-buscar');
        const selectFiltroEst = document.getElementById('sisreu-filtro-estatus');
        const cuerpoTabla = document.getElementById('sisreu-tabla-body');
        const tabBtnList = document.getElementById('sisreu-tab-listado');
        const tabBtnLife = document.getElementById('sisreu-tab-lifesize');
        const btnCopiarUsr = document.getElementById('sisreu-btn-copiar-usr');
        const btnCopiarPwd = document.getElementById('sisreu-btn-copiar-pwd');
        const btnAbrirLife = document.getElementById('sisreu-btn-abrir-lifesize');

        selectReg?.addEventListener('change', () => poblarSelectCentros_(selectReg.value, ''));
        selectMod?.addEventListener('change', () => actualizarEtiquetaLugar_(selectMod.value));

        tabBtnList?.addEventListener('click', () => cambiarTabAtencion_('LISTADO'));
        tabBtnLife?.addEventListener('click', () => cambiarTabAtencion_('LIFESIZE'));

        btnCopiarUsr?.addEventListener('click', () => copiarTextoPortapapeles_(LIFESIZE_CREDS.usuario, 'Usuario Lifesize'));
        btnCopiarPwd?.addEventListener('click', () => copiarTextoPortapapeles_(LIFESIZE_CREDS.contrasena, 'Contraseña Lifesize'));

        btnAbrirLife?.addEventListener('click', () => {
            window.open(LIFESIZE_URL, '_blank', 'noopener,noreferrer');
            const iframeLife = document.getElementById('sisreu-lifesize-iframe');
            if (iframeLife && !iframeLife.src) {
                iframeLife.src = LIFESIZE_URL;
            }
        });

        btnCancelar?.addEventListener('click', () => {
            window.SisReuCore.cancelarEdicion_();
            cargarRegistroEnFormulario_(null);
            mostrarMensaje_('Edición cancelada.');
        });

        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const acuerdosVal = document.getElementById('sisreu-acuerdos')?.value || '';
            const resp = await window.SisReuCore.guardarReunion_({
                titulo: document.getElementById('sisreu-titulo')?.value,
                tipo: document.getElementById('sisreu-tipo')?.value,
                modalidad: document.getElementById('sisreu-modalidad')?.value,
                estatus: document.getElementById('sisreu-estatus')?.value,
                fecha: document.getElementById('sisreu-fecha')?.value,
                horaInicio: document.getElementById('sisreu-hora-ini')?.value,
                horaFin: document.getElementById('sisreu-hora-fin')?.value,
                regId: document.getElementById('sisreu-regional')?.value,
                cenId: document.getElementById('sisreu-centro')?.value,
                sedeOLugar: document.getElementById('sisreu-lugar')?.value,
                participantes: document.getElementById('sisreu-participantes')?.value,
                acuerdos: acuerdosVal,
                respuesta: acuerdosVal
            });

            if (!resp.ok) {
                mostrarMensaje_(resp.mensaje, true);
                return;
            }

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
                    mostrarMensaje_(`Reunión #${obtenerFolioDeRegistro_(reg)} cargada para agendar.`, false);
                    document.getElementById('sisreu-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            } else if (accion === 'eliminar') {
                const resp = window.SisReuCore.eliminarReunion_(id);
                renderizarTablaReuniones_();
                mostrarMensaje_(resp.mensaje, !resp.ok);
            }
        });
    }

    async function iniciarSubmoduloReunionesSis(opts = {}) {
        const contenedor = obtenerContenedor_();
        if (!contenedor || !window.SisReuCore || !window.SisReuCasc) return;

        const state = await window.SisReuCore.inicializar_(opts);
        if (state.contexto.esSolicitante) {
            renderizarVistaSolicitante_(contenedor, state);
            return;
        }

        const catalogo = window.SisReuCasc.obtenerCatalogoBase_();
        const perms = state.contexto.permisos;

        contenedor.innerHTML = `
            <section class="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-stone-200/70 space-y-6">
                <div class="border-b border-stone-100 pb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="font-extrabold text-[#16a34a] text-xl uppercase tracking-wide">${escaparHtml_(state.contexto.titulo)}</h3>
                    </div>
                    <span id="sisreu-contador" class="text-xs font-bold text-stone-600 bg-stone-100 px-3 py-1 rounded-full">0 solicitud(es)</span>
                </div>

                <div id="sisreu-detalle-solicitud-header"></div>
                <div id="sisreu-alerta" class="hidden"></div>

                ${perms.puedeGuardar ? `
                <form id="sisreu-form" class="grid grid-cols-1 md:grid-cols-3 gap-4 bg-stone-50/70 p-4 rounded-2xl border border-stone-200/70">
                    <div class="md:col-span-2">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Asunto / Tema de la reunión *</label>
                        <input id="sisreu-titulo" type="text" required placeholder="Ej. Revisión de infraestructura y redes"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Tipo</label>
                        <select id="sisreu-tipo" class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            ${construirOpcionesSelect_(window.SisReuCasc.TIPOS_REUNION, (t) => t.id, (t) => t.label, 'ORDINARIA', '')}
                        </select>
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
                        <label class="block text-xs font-bold text-stone-700 mb-1">Hora fin</label>
                        <input id="sisreu-hora-fin" type="time"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Regional</label>
                        <select id="sisreu-regional" class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            ${construirOpcionesSelect_(catalogo.regionales, (r) => r.SRIRegId ?? r.regId ?? r.id, (r) => r.SRIRegNom ?? r.regNom ?? r.nombre, '', 'Todas las regionales')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Campo / Centro</label>
                        <select id="sisreu-centro" class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            <option value="">Todos / Sin centro específico</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Estatus</label>
                        <select id="sisreu-estatus" class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            ${construirOpcionesSelect_(window.SisReuCasc.ESTATUS_REUNION, (e) => e.id, (e) => e.label, 'PROGRAMADA', '')}
                        </select>
                    </div>

                    <div>
                        <label class="block text-xs font-bold text-stone-700 mb-1">Modalidad</label>
                        <select id="sisreu-modalidad" class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                            ${construirOpcionesSelect_(window.SisReuCasc.MODALIDADES_REUNION, (m) => m.id, (m) => m.label, 'PRESENCIAL', '')}
                        </select>
                    </div>
                    <div class="md:col-span-2">
                        <label id="sisreu-lbl-lugar" class="block text-xs font-bold text-stone-700 mb-1">Sala / Lugar presencial</label>
                        <input id="sisreu-lugar" type="text" placeholder="Ej. Sala de juntas / Centro experimental"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>

                    <div class="md:col-span-3">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Participantes / Asistentes</label>
                        <input id="sisreu-participantes" type="text" placeholder="Nombres o números de empleado separados por coma"
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                    </div>

                    <div class="md:col-span-3">
                        <label class="block text-xs font-bold text-stone-700 mb-1">Respuesta de solicitud / Acuerdos</label>
                        <textarea id="sisreu-acuerdos" rows="2" placeholder="Escribe los detalles de agenda o acuerdos de la reunión..."
                            class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800"></textarea>
                    </div>

                    <div class="md:col-span-3 flex items-center justify-end gap-2 pt-1">
                        <button type="button" id="sisreu-btn-cancelar" class="hidden px-4 py-2 rounded-xl text-xs font-bold bg-stone-200 text-stone-700 hover:bg-stone-300 cursor-pointer">
                            Cancelar
                        </button>
                        <button type="submit" class="px-5 py-2 rounded-xl text-xs font-bold uppercase bg-[#249444] text-white hover:bg-[#1e7c38] cursor-pointer">
                            SOLICITUD AGENDADA
                        </button>
                    </div>
                </form>
                ` : ''}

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
                            <select id="sisreu-filtro-estatus" class="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800">
                                <option value="TODOS">Todos los estatus</option>
                                ${construirOpcionesSelect_(window.SisReuCasc.ESTATUS_REUNION, (e) => e.id, (e) => e.label, 'TODOS', '')}
                            </select>
                        </div>

                        <div class="overflow-x-auto rounded-2xl border border-stone-200/80">
                            <table class="w-full text-left border-collapse">
                                <thead class="bg-stone-50 border-b border-stone-200 text-[11px] font-extrabold uppercase text-stone-600">
                                    <tr>
                                        <th class="px-3 py-2.5">Folio</th>
                                        <th class="px-3 py-2.5">Solicitud / Reunión</th>
                                        <th class="px-3 py-2.5">Fecha / Hora</th>
                                        <th class="px-3 py-2.5">Lugar / Enlace</th>
                                        <th class="px-3 py-2.5">Estatus</th>
                                        <th class="px-3 py-2.5 text-right">Acciones</th>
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
            </section>
        `;

        poblarSelectCentros_('', '');
        actualizarEtiquetaLugar_('PRESENCIAL');
        enlazarEventosSistemas_();
        iniciarSesionLifesizeAlCargar_();
        renderizarEncabezadoSolicitudAbierta_();
        renderizarTablaReuniones_();
    }

    window.SisReuForm = {
        iniciar: iniciarSubmoduloReunionesSis,
        renderizarTabla: renderizarTablaReuniones_,
        renderizarTablaSolicitante: renderizarTablaSolicitante_
    };
    window.iniciarSubmoduloReunionesSis = iniciarSubmoduloReunionesSis;
})(window);