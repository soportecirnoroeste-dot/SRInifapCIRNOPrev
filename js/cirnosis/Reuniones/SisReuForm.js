(function (window) {
    'use strict';

    function esc_(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function obtenerContenedor_() {
        return document.getElementById('app-container') || document.querySelector('main');
    }

    function puedeVerLifesize_(contexto = {}) {
        const nivel = Number(contexto.nivelAcceso ?? contexto.permisos?.nivel ?? 0) || 0;
        if (window.SisReuCasc && typeof window.SisReuCasc.puedeVerLifesize_ === 'function') {
            return window.SisReuCasc.puedeVerLifesize_(nivel);
        }
        return nivel > 3;
    }

    function renderizar(mensajeFeedback = '', tipoFeedback = 'info') {
        const contenedor = obtenerContenedor_();
        const core = window.SisReuCore;
        if (!contenedor || !core) return;

        const { contexto, reuniones, participantesSeleccionados, folioFoco } = core.state;
        const mostrarTabLifesize = puedeVerLifesize_(contexto);
        const tabActiva = (core.state.tabActiva === 'LIFESIZE' && mostrarTabLifesize) ? 'LIFESIZE' : 'SOLICITUDES';

        const lista = typeof core.obtenerReunionesFiltradas_ === 'function'
            ? core.obtenerReunionesFiltradas_()
            : (reuniones || []);

        const colorBanner = tipoFeedback === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : tipoFeedback === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : tipoFeedback === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-stone-50 border-stone-200 text-stone-700';

        const tabsHtml = `
            <div class="flex items-center gap-2 border-b border-stone-200 pb-3">
                <button type="button" data-tab-reu="SOLICITUDES"
                    class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tabActiva === 'SOLICITUDES' ? 'bg-[#249444] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}">
                    Solicitudes
                </button>
                ${mostrarTabLifesize ? `
                    <button type="button" data-tab-reu="LIFESIZE"
                        class="px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${tabActiva === 'LIFESIZE' ? 'bg-stone-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}">
                        Lifesize
                    </button>
                ` : ''}
            </div>
        `;

        const chipsParticipantes = (participantesSeleccionados || []).map((p) => `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
                ${esc_(p.empNum)} - ${esc_(p.nombre)}
                <button type="button" data-quitar-emp="${esc_(p.empNum)}" class="text-emerald-700 hover:text-rose-600 font-bold cursor-pointer">&times;</button>
            </span>
        `).join('');

        const filasHtml = lista.length > 0
            ? lista.map((r) => {
                const folio = String(r.SRISReuId ?? r.reuId ?? r.folio ?? r.id ?? '').trim();
                const esFoco = folioFoco && String(folioFoco) === folio;
                const salaUrl = String(r.salaUrl || r.urlLifesize || r.enlaceLifesize || '').trim();
                return `
                    <tr class="border-b border-stone-100 ${esFoco ? 'bg-amber-50/80' : 'hover:bg-stone-50/70'}">
                        <td class="py-2.5 px-3 text-xs font-bold text-stone-800">#${esc_(folio)}</td>
                        <td class="py-2.5 px-3 text-xs text-stone-700">${esc_(r.asunto || r.titulo || '')}</td>
                        <td class="py-2.5 px-3 text-xs text-stone-600">${esc_(r.fecha || '')} ${esc_(r.horaInicio || '')}${r.horaFin ? ` - ${esc_(r.horaFin)}` : ''}</td>
                        <td class="py-2.5 px-3 text-xs font-semibold text-[#249444]">${esc_(r.estatus || 'SOLICITADA')}</td>
                        <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                            ${mostrarTabLifesize ? `
                                <button type="button" data-abrir-lifesize="${esc_(folio)}" data-sala-url="${esc_(salaUrl)}"
                                    class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[11px] font-bold text-[#249444] cursor-pointer">
                                    Lifesize
                                </button>
                            ` : ''}
                            ${contexto.puedeResponder ? `
                                <button type="button" data-editar-reu="${esc_(folio)}"
                                    class="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-[11px] font-bold text-stone-700 cursor-pointer">
                                    Atender
                                </button>
                            ` : ''}
                        </td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="5" class="py-6 text-center text-xs text-stone-400">No hay solicitudes de reunión registradas.</td></tr>`;

        const contenidoSolicitudes = `
            <form id="form-solicitar-reunion-sis" class="grid grid-cols-1 md:grid-cols-4 gap-3 bg-stone-50/80 p-4 rounded-2xl border border-stone-200/70">
                <div class="md:col-span-2">
                    <label class="block text-[11px] font-bold text-stone-600 mb-1">Asunto</label>
                    <input id="reu-asunto" type="text" required placeholder="Ej. Revisión de red regional"
                        class="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                </div>
                <div>
                    <label class="block text-[11px] font-bold text-stone-600 mb-1">Fecha</label>
                    <input id="reu-fecha" type="date" required
                        class="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <div>
                        <label class="block text-[11px] font-bold text-stone-600 mb-1">Inicio</label>
                        <input id="reu-hora-ini" type="time" required
                            class="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                    </div>
                    <div>
                        <label class="block text-[11px] font-bold text-stone-600 mb-1">Fin</label>
                        <input id="reu-hora-fin" type="time" required
                            class="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                    </div>
                </div>

                <div class="md:col-span-3">
                    <label class="block text-[11px] font-bold text-stone-600 mb-1">Participante (empleado o nombre)</label>
                    <div class="flex gap-2">
                        <input id="reu-participante-input" list="reu-catalogo-participantes" type="text"
                            placeholder="Escribe número o nombre..."
                            class="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                        <datalist id="reu-catalogo-participantes">
                            ${(core.state.catalogoParticipantes || []).map((p) =>
                                `<option value="${esc_(p.empNum)} - ${esc_(p.nombre)}"></option>`
                            ).join('')}
                        </datalist>
                        <button type="button" id="btn-agregar-participante-reu"
                            class="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-xs font-bold text-[#249444] cursor-pointer">
                            Agregar
                        </button>
                    </div>
                    <div id="reu-chips-participantes" class="flex flex-wrap gap-1.5 mt-2">${chipsParticipantes}</div>
                </div>

                <div class="flex items-end">
                    <button type="submit"
                        class="w-full px-4 py-2.5 rounded-xl bg-[#249444] hover:bg-[#1e7a37] text-white text-xs font-bold uppercase cursor-pointer">
                        Solicitar reunión
                    </button>
                </div>
            </form>

            <div class="overflow-x-auto border border-stone-200/80 rounded-2xl">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-stone-50 text-[11px] font-bold uppercase text-stone-500 border-b border-stone-200">
                        <tr>
                            <th class="py-2.5 px-3">Folio</th>
                            <th class="py-2.5 px-3">Asunto</th>
                            <th class="py-2.5 px-3">Horario</th>
                            <th class="py-2.5 px-3">Estatus</th>
                            <th class="py-2.5 px-3 text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>${filasHtml}</tbody>
                </table>
            </div>
        `;

        const folioInicial = String(core.state.solicitudActiva?.SRISReuId ?? folioFoco ?? '').trim();
        const urlInicial = String(core.state.solicitudActiva?.salaUrl || '').trim();

        const contenidoLifesize = `
            <div class="bg-stone-50/80 p-5 rounded-2xl border border-stone-200/70 space-y-4">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                        <label class="block text-[11px] font-bold text-stone-600 mb-1">Folio de solicitud</label>
                        <input id="lifesize-folio" type="text" value="${esc_(folioInicial)}" placeholder="Ej. 104"
                            class="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                    </div>
                    <div class="md:col-span-2">
                        <label class="block text-[11px] font-bold text-stone-600 mb-1">URL de sala Lifesize</label>
                        <input id="lifesize-url" type="url" value="${esc_(urlInicial)}" placeholder="https://call.lifesizecloud.com/..."
                            class="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl">
                    </div>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" id="btn-lifesize-abrir-tab"
                        class="px-4 py-2 rounded-xl bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold cursor-pointer">
                        Abrir sala / portal Lifesize
                    </button>
                    <button type="button" id="btn-lifesize-guardar-enlace"
                        class="px-4 py-2 rounded-xl bg-[#249444] hover:bg-[#1e7a37] text-white text-xs font-bold cursor-pointer">
                        Guardar enlace en folio
                    </button>
                </div>
            </div>
        `;

        contenedor.innerHTML = `
            <section class="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-stone-200/80 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                    <div>
                        <h3 class="text-xl font-black text-[#249444] uppercase tracking-wide">${esc_(contexto.titulo || 'Reuniones')}</h3>
                        <p class="text-xs text-stone-500">Nivel de acceso: ${esc_(contexto.nivelAcceso ?? 0)}</p>
                    </div>
                </div>

                ${tabsHtml}
                ${mensajeFeedback ? `<div class="px-4 py-2.5 rounded-xl border text-xs font-semibold ${colorBanner}">${esc_(mensajeFeedback)}</div>` : ''}
                ${tabActiva === 'LIFESIZE' ? contenidoLifesize : contenidoSolicitudes}
            </section>
        `;

        contenedor.querySelectorAll('[data-tab-reu]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const destino = btn.getAttribute('data-tab-reu');
                core.state.tabActiva = (destino === 'LIFESIZE' && mostrarTabLifesize) ? 'LIFESIZE' : 'SOLICITUDES';
                renderizar();
            });
        });

        document.getElementById('btn-lifesize-abrir-tab')?.addEventListener('click', () => {
            const folio = document.getElementById('lifesize-folio')?.value || folioFoco || '';
            const sala = document.getElementById('lifesize-url')?.value || '';
            window.SriSoReuPanel?.abrirLifesize?.(sala, folio);
        });

        document.getElementById('btn-lifesize-guardar-enlace')?.addEventListener('click', async () => {
            const folio = document.getElementById('lifesize-folio')?.value || '';
            const sala = document.getElementById('lifesize-url')?.value || '';
            const res = await window.SriSoReuPanel?.guardarEnlaceLifesize?.(folio, sala);
            renderizar(res?.message || 'Enlace guardado.', res?.success ? 'ok' : 'error');
        });

        document.getElementById('btn-agregar-participante-reu')?.addEventListener('click', () => {
            const inp = document.getElementById('reu-participante-input');
            const agregado = core.agregarParticipante_(inp?.value || '');
            if (!agregado) {
                renderizar('Selecciona un participante válido del catálogo.', 'warn');
                return;
            }
            renderizar();
        });

        contenedor.querySelectorAll('[data-quitar-emp]').forEach((btn) => {
            btn.addEventListener('click', () => {
                core.quitarParticipante_(btn.getAttribute('data-quitar-emp'));
                renderizar();
            });
        });

        contenedor.querySelectorAll('[data-abrir-lifesize]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (!mostrarTabLifesize) return;
                const folio = btn.getAttribute('data-abrir-lifesize') || '';
                const salaUrl = btn.getAttribute('data-sala-url') || '';
                core.prepararEdicion_(folio);
                core.state.tabActiva = 'LIFESIZE';
                window.SriSoReuPanel?.abrirLifesize?.(salaUrl, folio);
                renderizar(`Folio #${folio} listo para vincular enlace de Lifesize.`, 'info');
            });
        });

        contenedor.querySelectorAll('[data-editar-reu]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const folio = btn.getAttribute('data-editar-reu');
                core.prepararEdicion_(folio);
                core.state.folioFoco = folio;
                renderizar(`Solicitud #${folio} seleccionada para atención.`, 'info');
            });
        });

        document.getElementById('form-solicitar-reunion-sis')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const res = await core.solicitarReunion_({
                asunto: document.getElementById('reu-asunto')?.value || '',
                fecha: document.getElementById('reu-fecha')?.value || '',
                horaInicio: document.getElementById('reu-hora-ini')?.value || '',
                horaFin: document.getElementById('reu-hora-fin')?.value || ''
            });
            renderizar(res?.mensaje || 'Operación completada.', res?.ok ? 'ok' : 'error');
        });
    }

    async function iniciar(params = {}) {
        if (!window.SisReuCore || typeof window.SisReuCore.inicializar_ !== 'function') {
            return;
        }
        await window.SisReuCore.inicializar_(params);
        renderizar();
    }

    window.SisReuForm = { iniciar, renderizar };
    window.iniciarSubmoduloReunionesSis = iniciar;
    window.mostrarVistaReunionesSis = iniciar;
})(window);
