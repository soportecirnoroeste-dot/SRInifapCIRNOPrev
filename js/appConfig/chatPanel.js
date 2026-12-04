// ========================================================
// PANEL LATERAL DE CHAT, ASISTENTE (SEMILLA INIFAP) Y NOTIS
// ========================================================
(function () {
    const POLL_INTERVAL_MS = 20000;
    const SEMILLA_ICON_SRC = './favicon.ico';

    const estado = {
        abierto: false,
        tabActiva: 'chat', // 'chat' | 'asistente' | 'notificaciones'
        contactos: [],
        notificaciones: [],
        contadores: { chat: 0, asistente: 0, notificaciones: 0 },
        contactoSeleccionado: null,
        mensajesActivos: [],
        ultimoTotalNotis: null,
        cargando: false,
        enviando: false,
        pollTimer: null
    };

    function escapHtml_(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatearHoraCorta_(rawFecha) {
        if (!rawFecha) return '';
        const d = new Date(String(rawFecha).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(rawFecha).slice(11, 16);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function obtenerPayloadSesion_() {
        const emp = (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function')
            ? window.SistemaGlobal.obtenerNumeroEmpleadoActual()
            : (sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || localStorage.getItem('usuario_sesion') || '');
        const empLimpio = String(emp || '').trim();
        return empLimpio ? { empAutor: empLimpio, noEmpleadoSesion: empLimpio, usuario: empLimpio } : {};
    }

    async function llamarAccion_(accion, extra = {}) {
        if (typeof window.callAppsScript !== 'function') {
            throw new Error('Servicio de conexión no disponible.');
        }
        return await window.callAppsScript(accion, {
            ...obtenerPayloadSesion_(),
            ...extra
        });
    }

    function iconoSemillaInifap_(size = 18) {
        return `<img src="${SEMILLA_ICON_SRC}" alt="Asistente INIFAP" width="${size}" height="${size}" style="width:${size}px;height:${size}px;" class="object-contain shrink-0 select-none pointer-events-none">`;
    }

    function svgChat_(size = 17) {
        return `
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
            </svg>
        `;
    }

    function svgCampana_(size = 17) {
        return `
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
        `;
    }

    function mostrarToastNotificacion_(titulo, texto, onClickToast) {
        let stack = document.getElementById('sri-toast-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'sri-toast-stack';
            stack.className = 'fixed bottom-5 right-5 z-[140] flex flex-col gap-2 max-w-xs w-full pointer-events-none';
            document.body.appendChild(stack);
        }

        const toast = document.createElement('div');
        toast.className = 'pointer-events-auto bg-white border-l-4 border-[#249444] rounded-xl shadow-xl p-3.5 border border-stone-200 flex items-start gap-2.5 cursor-pointer transition-all hover:bg-emerald-50/40';
        toast.innerHTML = `
            <div class="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0 mt-0.5">
                ${iconoSemillaInifap_(18)}
            </div>
            <div class="min-w-0 flex-1">
                <p class="text-[11px] font-black uppercase tracking-wide text-[#249444] truncate">${escapHtml_(titulo)}</p>
                <p class="text-xs text-stone-700 line-clamp-2 mt-0.5">${escapHtml_(texto)}</p>
            </div>
        `;

        toast.addEventListener('click', () => {
            toast.remove();
            if (typeof onClickToast === 'function') onClickToast();
        });

        stack.appendChild(toast);

        setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 5000);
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

        setBadge('badge-btn-asistente', estado.contadores.asistente);
        setBadge('badge-btn-chat', estado.contadores.chat);
        setBadge('badge-btn-notis', estado.contadores.notificaciones);

        setBadge('badge-tab-asistente', estado.contadores.asistente);
        setBadge('badge-tab-chat', estado.contadores.chat);
        setBadge('badge-tab-notis', estado.contadores.notificaciones);
    }

    function inyectarControlesHeaderYDrawer_() {
        const btnEngrane = document.getElementById('btn-menu-salir');
        if (!btnEngrane || !btnEngrane.parentElement) return;

        const contenedorEngrane = btnEngrane.parentElement;
        const barraDerecha = contenedorEngrane.parentElement;

        if (barraDerecha) {
            barraDerecha.classList.remove('gap-4');
            barraDerecha.classList.add('gap-3', 'shrink-0');
        }

        if (!document.getElementById('sri-header-comm-tools')) {
            const grupo = document.createElement('div');
            grupo.id = 'sri-header-comm-tools';
            grupo.className = 'inline-flex items-center gap-1 shrink-0 border-l border-stone-200 pl-2.5';
            grupo.innerHTML = `
                <button id="btn-abrir-asistente" type="button" title="Asistente INIFAP"
                    class="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-700 hover:bg-amber-50/90 transition-all cursor-pointer shrink-0">
                    ${iconoSemillaInifap_(18)}
                    <span id="badge-btn-asistente" class="hidden absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-black flex items-center justify-center leading-none"></span>
                </button>

                <button id="btn-abrir-chat" type="button" title="Chat Interno"
                    class="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-600 hover:text-[#249444] hover:bg-emerald-50 transition-all cursor-pointer shrink-0">
                    ${svgChat_(16)}
                    <span id="badge-btn-chat" class="hidden absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#249444] text-white text-[9px] font-black flex items-center justify-center leading-none"></span>
                </button>

                <button id="btn-abrir-notis" type="button" title="Notificaciones"
                    class="relative w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-600 hover:text-[#249444] hover:bg-emerald-50 transition-all cursor-pointer shrink-0">
                    ${svgCampana_(16)}
                    <span id="badge-btn-notis" class="hidden absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center leading-none"></span>
                </button>
            `;

            if (barraDerecha) {
                barraDerecha.insertBefore(grupo, contenedorEngrane);
            } else {
                contenedorEngrane.insertBefore(grupo, btnEngrane);
            }

            btnEngrane.classList.remove('px-3', 'py-2', 'flex-col', 'md:flex-row');
            btnEngrane.classList.add('w-8', 'h-8', 'inline-flex', 'items-center', 'justify-center', 'p-0');

            document.getElementById('btn-abrir-asistente')?.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirPanel('asistente');
            });
            document.getElementById('btn-abrir-chat')?.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirPanel('chat');
            });
            document.getElementById('btn-abrir-notis')?.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirPanel('notificaciones');
            });
        }

        if (!document.getElementById('sri-lateral-drawer')) {
            const drawer = document.createElement('aside');
            drawer.id = 'sri-lateral-drawer';
            drawer.className = 'hidden fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl border-l-4 border-[#249444] z-[125] flex flex-col';
            drawer.innerHTML = `
                <div class="px-4 py-3 bg-white border-b border-stone-200 flex items-center justify-between">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
                            ${iconoSemillaInifap_(19)}
                        </span>
                        <div>
                            <h4 class="text-xs font-black uppercase tracking-wider text-stone-800">Centro de Comunicación</h4>
                            <p class="text-[10px] text-stone-400 font-semibold">Chat • Asistente • Notificaciones</p>
                        </div>
                    </div>
                    <button id="btn-cerrar-drawer-sri" type="button" title="Cerrar"
                        class="w-8 h-8 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-lg font-bold cursor-pointer">&times;</button>
                </div>

                <div class="grid grid-cols-3 border-b border-stone-200 bg-stone-50/70 text-[11px] font-bold uppercase tracking-wide">
                    <button id="tab-sri-chat" type="button"
                        class="py-2.5 px-2 flex items-center justify-center gap-1.5 border-b-2 border-[#249444] text-[#249444] bg-white cursor-pointer">
                        <span>Chat</span>
                        <span id="badge-tab-chat" class="hidden px-1.5 py-0.2 rounded-full bg-[#249444] text-white text-[9px] font-black"></span>
                    </button>
                    <button id="tab-sri-asistente" type="button"
                        class="py-2.5 px-2 flex items-center justify-center gap-1.5 border-b-2 border-transparent text-stone-500 hover:text-stone-800 cursor-pointer">
                        ${iconoSemillaInifap_(14)}
                        <span>Asistente</span>
                        <span id="badge-tab-asistente" class="hidden px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[9px] font-black"></span>
                    </button>
                    <button id="tab-sri-notis" type="button"
                        class="py-2.5 px-2 flex items-center justify-center gap-1.5 border-b-2 border-transparent text-stone-500 hover:text-stone-800 cursor-pointer">
                        <span>Notis</span>
                        <span id="badge-tab-notis" class="hidden px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-black"></span>
                    </button>
                </div>

                <div id="sri-drawer-cuerpo" class="flex-1 overflow-y-auto p-4 bg-stone-50/40"></div>
            `;

            document.body.appendChild(drawer);

            document.getElementById('btn-cerrar-drawer-sri')?.addEventListener('click', cerrarPanel);
            document.getElementById('tab-sri-chat')?.addEventListener('click', () => cambiarTab('chat'));
            document.getElementById('tab-sri-asistente')?.addEventListener('click', () => cambiarTab('asistente'));
            document.getElementById('tab-sri-notis')?.addEventListener('click', () => cambiarTab('notificaciones'));
        }
    }

    function estilosTabs_() {
        const tabs = [
            { id: 'tab-sri-chat', key: 'chat' },
            { id: 'tab-sri-asistente', key: 'asistente' },
            { id: 'tab-sri-notis', key: 'notificaciones' }
        ];
        tabs.forEach(t => {
            const btn = document.getElementById(t.id);
            if (!btn) return;
            const activa = estado.tabActiva === t.key;
            btn.classList.toggle('border-[#249444]', activa);
            btn.classList.toggle('text-[#249444]', activa);
            btn.classList.toggle('bg-white', activa);
            btn.classList.toggle('border-transparent', !activa);
            btn.classList.toggle('text-stone-500', !activa);
        });
    }

    function renderizarCuerpo_() {
        const cuerpo = document.getElementById('sri-drawer-cuerpo');
        if (!cuerpo) return;
        estilosTabs_();

        if (estado.tabActiva === 'notificaciones') {
            renderizarNotificaciones_(cuerpo);
            return;
        }

        if (estado.tabActiva === 'asistente') {
            renderizarConversacion_(cuerpo, {
                esIA: true,
                titulo: 'Asistente INIFAP',
                subtitulo: 'Asistente personal en preparación',
                bienvenida: 'Hola, soy tu Asistente INIFAP. Aquí podrás consultar pendientes, notas y avisos directamente en el sistema.'
            });
            return;
        }

        if (estado.contactoSeleccionado) {
            renderizarConversacion_(cuerpo, {
                esIA: false,
                titulo: estado.contactoSeleccionado.nombre || `Empleado ${estado.contactoSeleccionado.empNum}`,
                subtitulo: estado.contactoSeleccionado.puesto || `No. ${estado.contactoSeleccionado.empNum}`,
                bienvenida: 'Inicia una conversación directa con este compañero de tu regional.'
            });
            return;
        }

        renderizarListaContactos_(cuerpo);
    }

    function renderizarListaContactos_(cuerpo) {
        if (!estado.contactos || estado.contactos.length === 0) {
            cuerpo.innerHTML = `
                <div class="text-center py-10 text-xs text-stone-400">
                    No hay compañeros activos disponibles para chat en tu regional.
                </div>
            `;
            return;
        }

        const itemsHtml = estado.contactos.map(c => {
            const badge = c.noLeidos > 0
                ? `<span class="px-2 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black">${c.noLeidos}</span>`
                : '';
            const preview = c.ultimoMensaje
                ? `<p class="text-[11px] text-stone-500 truncate mt-0.5">${c.ultimoMio ? 'Tú: ' : ''}${escapHtml_(c.ultimoMensaje)}</p>`
                : `<p class="text-[11px] text-stone-400 italic mt-0.5">Sin mensajes recientes</p>`;

            return `
                <button type="button" data-emp-chat="${escapHtml_(c.empNum)}"
                    class="w-full text-left p-3 rounded-xl bg-white border border-stone-200/80 hover:border-[#249444] hover:bg-emerald-50/30 transition-all flex items-center justify-between gap-3 cursor-pointer shadow-2xs">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-bold text-stone-800 truncate">${escapHtml_(c.nombre)}</span>
                            <span class="text-[10px] font-semibold text-stone-400 shrink-0">#${escapHtml_(c.empNum)}</span>
                        </div>
                        ${preview}
                    </div>
                    <div class="shrink-0">${badge}</div>
                </button>
            `;
        }).join('');

        cuerpo.innerHTML = `
            <div class="mb-3 flex items-center justify-between">
                <span class="text-[11px] font-bold uppercase tracking-wider text-stone-500">Compañeros de Regional</span>
                <button id="btn-refrescar-chat-sri" type="button" class="text-[11px] font-bold text-[#249444] hover:underline cursor-pointer">Actualizar</button>
            </div>
            <div class="space-y-2">${itemsHtml}</div>
        `;

        cuerpo.querySelectorAll('[data-emp-chat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const empId = btn.getAttribute('data-emp-chat');
                const contacto = estado.contactos.find(x => String(x.empNum) === String(empId));
                if (contacto) abrirConversacionContacto_(contacto);
            });
        });

        document.getElementById('btn-refrescar-chat-sri')?.addEventListener('click', () => {
            sincronizarTodo_(false);
        });
    }

    function renderizarConversacion_(cuerpo, cfg) {
        const burbujasHtml = (estado.mensajesActivos && estado.mensajesActivos.length > 0)
            ? estado.mensajesActivos.map(m => {
                const claseBurbuja = m.esMio
                    ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                    : (cfg.esIA
                        ? 'mr-auto bg-amber-50/90 border border-amber-200/80 text-stone-800 rounded-2xl rounded-bl-xs'
                        : 'mr-auto bg-white border border-stone-200 text-stone-800 rounded-2xl rounded-bl-xs');
                const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

                return `
                    <div class="max-w-[85%] px-3.5 py-2 shadow-2xs ${claseBurbuja}">
                        <p class="text-xs whitespace-pre-wrap break-words">${escapHtml_(m.texto)}</p>
                        <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                    </div>
                `;
            }).join('')
            : `
                <div class="text-center py-8 px-4 text-xs text-stone-400">
                    ${escapHtml_(cfg.bienvenida)}
                </div>
            `;

        const barraSuperior = cfg.esIA
            ? `
                <div class="pb-2.5 mb-3 border-b border-stone-200 flex items-center gap-2.5">
                    <span class="w-8 h-8 rounded-full bg-amber-100 border border-amber-300/70 flex items-center justify-center shrink-0">
                        ${iconoSemillaInifap_(19)}
                    </span>
                    <div class="min-w-0">
                        <p class="text-xs font-black text-stone-800 truncate">${escapHtml_(cfg.titulo)}</p>
                        <p class="text-[10px] text-amber-700 font-semibold truncate">${escapHtml_(cfg.subtitulo)}</p>
                    </div>
                </div>
            `
            : `
                <div class="pb-2.5 mb-3 border-b border-stone-200 flex items-center gap-2">
                    <button id="btn-volver-contactos-sri" type="button"
                        class="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 cursor-pointer">&larr;</button>
                    <div class="min-w-0">
                        <p class="text-xs font-black text-stone-800 truncate">${escapHtml_(cfg.titulo)}</p>
                        <p class="text-[10px] text-stone-400 font-semibold truncate">${escapHtml_(cfg.subtitulo)}</p>
                    </div>
                </div>
            `;

        cuerpo.innerHTML = `
            <div class="h-full flex flex-col">
                ${barraSuperior}
                <div id="sri-lista-mensajes" class="flex-1 overflow-y-auto space-y-2.5 pr-1 mb-3">
                    ${burbujasHtml}
                </div>
                <form id="form-enviar-chat-sri" class="flex items-center gap-2 pt-2 border-t border-stone-200">
                    <input id="input-texto-chat-sri" type="text" autocomplete="off"
                        placeholder="${cfg.esIA ? 'Escribe un pendiente o mensaje para el asistente...' : 'Escribe un mensaje...'}"
                        class="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-[#249444]">
                    <button type="submit"
                        class="px-3.5 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Enviar
                    </button>
                </form>
            </div>
        `;

        const listaEl = document.getElementById('sri-lista-mensajes');
        if (listaEl) listaEl.scrollTop = listaEl.scrollHeight;

        document.getElementById('btn-volver-contactos-sri')?.addEventListener('click', () => {
            estado.contactoSeleccionado = null;
            estado.mensajesActivos = [];
            renderizarCuerpo_();
            sincronizarTodo_(false);
        });

        document.getElementById('form-enviar-chat-sri')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const inp = document.getElementById('input-texto-chat-sri');
            const txt = (inp?.value || '').trim();
            if (!txt || estado.enviando) return;

            estado.enviando = true;
            if (inp) inp.value = '';

            try {
                const payloadEnvio = cfg.esIA
                    ? { canal: 'IA', texto: txt }
                    : { canal: 'HUMANO', empDestino: estado.contactoSeleccionado.empNum, texto: txt };

                const res = await llamarAccion_('enviarMensajeChatSQL', payloadEnvio);
                if (res && res.success) {
                    if (cfg.esIA) {
                        await cargarConversacionIA_();
                    } else {
                        await cargarConversacionHumana_(estado.contactoSeleccionado.empNum);
                    }
                    renderizarCuerpo_();
                    await sincronizarTodo_(false);
                } else {
                    mostrarToastNotificacion_('Aviso', res?.message || 'No se pudo enviar el mensaje.');
                }
            } catch (e) {
                mostrarToastNotificacion_('Error', 'No hubo comunicación para enviar el mensaje.');
            } finally {
                estado.enviando = false;
            }
        });
    }

    function renderizarNotificaciones_(cuerpo) {
        if (!estado.notificaciones || estado.notificaciones.length === 0) {
            cuerpo.innerHTML = `
                <div class="text-center py-10 text-xs text-stone-400">
                    No tienes notificaciones registradas por ahora.
                </div>
            `;
            return;
        }

        const listaHtml = estado.notificaciones.map(n => {
            const esIA = n.canal === 'IA';
            const estiloCard = n.leido
                ? 'bg-white border-stone-200/70 opacity-75'
                : 'bg-emerald-50/40 border-[#249444]/40';

            return `
                <button type="button" data-noti-canal="${escapHtml_(n.canal)}" data-noti-emisor="${escapHtml_(n.empEmisor)}"
                    class="w-full text-left p-3 rounded-xl border transition-all hover:border-[#249444] cursor-pointer ${estiloCard}">
                    <div class="flex items-center justify-between gap-2">
                        <span class="inline-flex items-center gap-1.5 text-[11px] font-black uppercase text-stone-800 truncate">
                            ${esIA ? iconoSemillaInifap_(14) : ''}
                            <span>${escapHtml_(n.nombreEmisor || (esIA ? 'Asistente INIFAP' : 'Mensaje interno'))}</span>
                        </span>
                        <span class="text-[10px] text-stone-400 shrink-0">${escapHtml_(formatearHoraCorta_(n.fecha))}</span>
                    </div>
                    <p class="text-xs text-stone-700 mt-1 line-clamp-2">${escapHtml_(n.texto)}</p>
                </button>
            `;
        }).join('');

        cuerpo.innerHTML = `
            <div class="mb-3 flex items-center justify-between">
                <span class="text-[11px] font-bold uppercase tracking-wider text-stone-500">Avisos Recientes</span>
                <button id="btn-marcar-todas-leidas" type="button" class="text-[11px] font-bold text-[#249444] hover:underline cursor-pointer">Marcar leídas</button>
            </div>
            <div class="space-y-2">${listaHtml}</div>
        `;

        document.getElementById('btn-marcar-todas-leidas')?.addEventListener('click', async () => {
            try {
                await llamarAccion_('marcarChatLeidoSQL', {});
                await sincronizarTodo_(false);
                renderizarCuerpo_();
            } catch (e) { }
        });

        cuerpo.querySelectorAll('[data-noti-canal]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const canal = btn.getAttribute('data-noti-canal');
                const emisor = btn.getAttribute('data-noti-emisor');
                if (canal === 'IA') {
                    await cambiarTab('asistente');
                } else {
                    const contacto = estado.contactos.find(c => String(c.empNum) === String(emisor)) || {
                        empNum: emisor,
                        nombre: `Empleado ${emisor}`,
                        puesto: ''
                    };
                    estado.tabActiva = 'chat';
                    await abrirConversacionContacto_(contacto);
                }
            });
        });
    }

    async function cargarConversacionHumana_(empDestino) {
        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'HUMANO',
            empDestino: empDestino
        });
        estado.mensajesActivos = (res && res.success && Array.isArray(res.mensajes)) ? res.mensajes : [];
    }

    async function cargarConversacionIA_() {
        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'IA'
        });
        estado.mensajesActivos = (res && res.success && Array.isArray(res.mensajes)) ? res.mensajes : [];
    }

    async function abrirConversacionContacto_(contacto) {
        estado.contactoSeleccionado = contacto;
        await cargarConversacionHumana_(contacto.empNum);
        renderizarCuerpo_();
        await sincronizarTodo_(false);
    }

    async function cambiarTab(tab) {
        estado.tabActiva = tab;
        if (tab === 'asistente') {
            estado.contactoSeleccionado = null;
            await cargarConversacionIA_();
            await sincronizarTodo_(false);
        } else if (tab === 'chat') {
            if (estado.contactoSeleccionado) {
                await cargarConversacionHumana_(estado.contactoSeleccionado.empNum);
            }
            await sincronizarTodo_(false);
        } else {
            await sincronizarTodo_(false);
        }
        renderizarCuerpo_();
    }

    function abrirPanel(tabInicial = null) {
        inyectarControlesHeaderYDrawer_();
        const drawer = document.getElementById('sri-lateral-drawer');
        if (!drawer) return;

        document.getElementById('dropdown-salir')?.classList.add('hidden');
        estado.abierto = true;
        drawer.classList.remove('hidden');

        if (tabInicial) {
            cambiarTab(tabInicial);
        } else {
            renderizarCuerpo_();
            sincronizarTodo_(false);
        }
    }

    function cerrarPanel() {
        const drawer = document.getElementById('sri-lateral-drawer');
        if (drawer) drawer.classList.add('hidden');
        estado.abierto = false;
    }

    async function sincronizarTodo_(permitirToastNuevo = true) {
        if (estado.cargando) return;
        const payload = obtenerPayloadSesion_();
        if (!payload.usuario) return;

        estado.cargando = true;
        try {
            const res = await llamarAccion_('obtenerResumenChatYNotisSQL', {});
            if (!res || !res.success) return;

            estado.contactos = Array.isArray(res.contactos) ? res.contactos : [];
            estado.notificaciones = Array.isArray(res.notificaciones) ? res.notificaciones : [];
            estado.contadores = res.contadores || { chat: 0, asistente: 0, notificaciones: 0 };

            const totalActual = Number(estado.contadores.notificaciones) || 0;
            if (permitirToastNuevo && estado.ultimoTotalNotis !== null && totalActual > estado.ultimoTotalNotis) {
                const reciente = estado.notificaciones.find(n => !n.leido) || estado.notificaciones[0];
                if (reciente) {
                    mostrarToastNotificacion_(
                        reciente.nombreEmisor || 'Nueva notificación',
                        reciente.texto || 'Tienes un aviso nuevo.',
                        () => abrirPanel(reciente.canal === 'IA' ? 'asistente' : 'notificaciones')
                    );
                }
            }
            estado.ultimoTotalNotis = totalActual;

            actualizarBadges_();

            if (estado.abierto && estado.tabActiva !== 'asistente' && !estado.contactoSeleccionado) {
                renderizarCuerpo_();
            } else if (estado.abierto && estado.tabActiva === 'notificaciones') {
                renderizarCuerpo_();
            }
        } catch (e) {
            // Silencioso en polling para no interrumpir la vista
        } finally {
            estado.cargando = false;
        }
    }

    function iniciar_() {
        if (window.location.pathname.toLowerCase().includes('login.html')) return;
        inyectarControlesHeaderYDrawer_();
        sincronizarTodo_(false);

        if (estado.pollTimer) clearInterval(estado.pollTimer);
        estado.pollTimer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                sincronizarTodo_(true);
            }
        }, POLL_INTERVAL_MS);
    }

    window.SriComunicacionPanel = {
        abrir: abrirPanel,
        cerrar: cerrarPanel,
        refrescar: () => sincronizarTodo_(false)
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar_);
    } else {
        iniciar_();
    }
})();