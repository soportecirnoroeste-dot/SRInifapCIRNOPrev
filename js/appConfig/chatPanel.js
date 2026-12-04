function renderizarCentro_() {
        const cuerpo = document.getElementById('sri-centro-cuerpo');
        if (!cuerpo) return;
        estilosTabsCentro_();

        if (estado.tabActiva === 'notificaciones') {
            renderizarNotificacionesCentro_(cuerpo);
            return;
        }

        if (estado.contactoSeleccionado) {
            renderizarConversacionCentro_(cuerpo, estado.contactoSeleccionado);
            return;
        }

        renderizarContactosSeparados_(cuerpo);
    }

    function renderizarContactosSeparados_(cuerpo) {
        const miEst = infoEstado_(estado.miEstado);
        const miEstClave = String(estado.miEstado || 'DISPONIBLE').toUpperCase();
        const esMiOcupado = miEstClave === 'OCUPADO' || miEstClave === 'EN_JUNTA';

        const opcionesSelect = Object.keys(ESTADOS_DIA).map(k => {
            const sel = miEstClave === k ? 'selected' : '';
            return `<option value="${k}" ${sel}>${ESTADOS_DIA[k].label}</option>`;
        }).join('');

        const barraEstadoHtml = `
            <div class="mb-3.5 p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ${miEst.dotClass}"></span>
                        <span class="text-[11px] font-bold uppercase tracking-wide text-stone-600 truncate">Mi estado:</span>
                    </div>
                    <select id="select-mi-estado-dia"
                        class="bg-white border border-stone-300 text-stone-700 text-[11px] font-bold rounded-lg px-2 py-1 focus:outline-none focus:border-[#249444] cursor-pointer">
                        ${opcionesSelect}
                    </select>
                </div>
                <div id="caja-detalle-ocupado" class="${esMiOcupado ? 'flex' : 'hidden'} items-center gap-1.5">
                    <input id="input-detalle-ocupado" type="text" maxlength="120"
                        value="${escapHtml_(estado.miDetalle || '')}"
                        placeholder="Detalle de ocupado (ej. En junta, soporte)..."
                        class="flex-1 bg-white border border-amber-300 text-stone-700 text-[11px] rounded-lg px-2.5 py-1 focus:outline-none focus:border-amber-500">
                    <button id="btn-guardar-detalle-ocupado" type="button"
                        class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold uppercase cursor-pointer shrink-0">
                        Guardar
                    </button>
                </div>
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
            const val = e.target.value;
            const caja = document.getElementById('caja-detalle-ocupado');
            if (val === 'OCUPADO') {
                if (caja) {
                    caja.classList.remove('hidden');
                    caja.classList.add('flex');
                }
                const detActual = document.getElementById('input-detalle-ocupado')?.value || estado.miDetalle || '';
                guardarEstadoDia_('OCUPADO', detActual);
            } else {
                if (caja) {
                    caja.classList.add('hidden');
                    caja.classList.remove('flex');
                }
                guardarEstadoDia_(val, '');
            }
        });

        document.getElementById('btn-guardar-detalle-ocupado')?.addEventListener('click', () => {
            const det = document.getElementById('input-detalle-ocupado')?.value || '';
            guardarEstadoDia_('OCUPADO', det);
        });

        document.getElementById('input-detalle-ocupado')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                guardarEstadoDia_('OCUPADO', e.target.value || '');
            }
        });

        cuerpo.querySelectorAll('[data-emp-chat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const empId = btn.getAttribute('data-emp-chat');
                const contacto = estado.contactos.find(x => String(x.empNum) === String(empId));
                if (contacto) abrirConversacionContacto_(contacto);
            });
        });
    }