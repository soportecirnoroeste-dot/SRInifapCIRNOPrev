// ========================================================
// ASISTENTE NORMAN, PENDIENTES DE TRABAJO Y AVISOS
// ========================================================
(function () {
    const SECRETARIA_IMG_SRC = './IA_SRI.png';
    const STORAGE_PENDIENTES_PREFIX = 'sri_pendientes_trabajar_';
    const STORAGE_AVISOS_NORMAN_PREFIX = 'sri_avisos_norman_v1_';
    const STORAGE_CHAT_IDS_PREFIX = 'sri_chat_ids_v1_';
    const RECORDATORIO_INTERVAL_MS = 45000;

    const estadoNorman = {
        abierto: false,
        hintVisible: true,
        mensajesIA: [],
        chatIdIA: null,
        pendientes: [],
        avisos: [],
        enviandoIA: false,
        hintTimer: null,
        intervaloTimer: null,
        alertaTimer: null
    };

    function notisPanel_() {
        return window.SriNotisPanel || null;
    }

    function prepararNotis_() {
        notisPanel_()?.preparar?.();
    }

    function dispararAlertaEscritorio_(titulo, texto, { tag = 'sri-norman', onClick = null } = {}) {
        prepararNotis_();
        notisPanel_()?.reproducirNoti?.();
        notisPanel_()?.notificarEscritorio?.('Sistema regional interno', `${titulo}: ${texto}`, {
            tag,
            onClick
        });
    }

    function escapHtml_(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function obtenerIdUsuarioActual_() {
        const emp = (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function')
            ? window.SistemaGlobal.obtenerNumeroEmpleadoActual()
            : (sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || localStorage.getItem('usuario_sesion') || '');
        return String(emp || '').trim();
    }

    function obtenerPayloadSesion_() {
        const empLimpio = obtenerIdUsuarioActual_();
        return empLimpio ? { empAutor: empLimpio, noEmpleadoSesion: empLimpio, usuario: empLimpio } : {};
    }

    function formatearHoraCorta_(rawFecha) {
        if (!rawFecha) return '';
        const d = new Date(String(rawFecha).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(rawFecha).slice(11, 16);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function clavePendientes_() {
        return STORAGE_PENDIENTES_PREFIX + (obtenerIdUsuarioActual_() || 'general');
    }

    function claveAvisos_() {
        return STORAGE_AVISOS_NORMAN_PREFIX + (obtenerIdUsuarioActual_() || 'general');
    }

    function claveChatIds_() {
        return STORAGE_CHAT_IDS_PREFIX + (obtenerIdUsuarioActual_() || 'anon');
    }

    function cargarPendientes_() {
        try {
            const raw = localStorage.getItem(clavePendientes_());
            const arr = raw ? JSON.parse(raw) : [];
            estadoNorman.pendientes = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estadoNorman.pendientes = [];
        }
    }

    function guardarPendientes_() {
        try {
            localStorage.setItem(clavePendientes_(), JSON.stringify(estadoNorman.pendientes));
        } catch (e) { }
    }

    function cargarAvisos_() {
        try {
            const raw = localStorage.getItem(claveAvisos_());
            const arr = raw ? JSON.parse(raw) : [];
            estadoNorman.avisos = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estadoNorman.avisos = [];
        }
    }

    function guardarAvisos_() {
        try {
            localStorage.setItem(claveAvisos_(), JSON.stringify((estadoNorman.avisos || []).slice(0, 30)));
        } catch (e) { }
    }

    function cargarChatIdIA_() {
        try {
            const raw = sessionStorage.getItem(claveChatIds_());
            const parsed = raw ? JSON.parse(raw) : {};
            estadoNorman.chatIdIA = parsed?.ia || null;
        } catch (e) {
            estadoNorman.chatIdIA = null;
        }
    }

    function guardarChatIdIA_(chatId) {
        const idNum = parseInt(chatId, 10) || 0;
        if (idNum <= 0) return;
        estadoNorman.chatIdIA = idNum;
        try {
            const raw = sessionStorage.getItem(claveChatIds_());
            const parsed = raw ? JSON.parse(raw) : {};
            sessionStorage.setItem(claveChatIds_(), JSON.stringify({
                ...parsed,
                ia: idNum
            }));
        } catch (e) { }
    }

    function actualizarBadgesNorman_() {
        const abiertos = (estadoNorman.pendientes || []).filter(p => !p.hecho).length;
        const noLeidosAvisos = (estadoNorman.avisos || []).filter(a => !a.leido).length;

        const badgeTabPend = document.getElementById('badge-tab-pendientes');
        if (badgeTabPend) {
            if (abiertos > 0) {
                badgeTabPend.textContent = abiertos > 99 ? '99+' : String(abiertos);
                badgeTabPend.classList.remove('hidden');
            } else {
                badgeTabPend.textContent = '';
                badgeTabPend.classList.add('hidden');
            }
        }

        const badgeBtnNotis = document.getElementById('badge-btn-notis');
        if (badgeBtnNotis) {
            if (noLeidosAvisos > 0) {
                badgeBtnNotis.textContent = noLeidosAvisos > 99 ? '99+' : String(noLeidosAvisos);
                badgeBtnNotis.classList.remove('hidden');
            } else {
                badgeBtnNotis.textContent = '';
                badgeBtnNotis.classList.add('hidden');
            }
        }

        if (typeof window.SriComunicacionPanel?.actualizarIndicadorPestana === 'function') {
            window.SriComunicacionPanel.actualizarIndicadorPestana();
        }
    }

    function registrarAviso_(titulo, texto, accion = 'pendientes', sonar = false) {
        const limpio = String(texto || '').trim();
        if (!limpio) return;
        const nuevo = {
            id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
            titulo: String(titulo || 'Norman').trim(),
            texto: limpio,
            accion,
            fecha: new Date().toISOString(),
            leido: false
        };
        estadoNorman.avisos = [nuevo, ...(estadoNorman.avisos || [])].slice(0, 30);
        guardarAvisos_();
        actualizarBadgesNorman_();

        if (sonar) {
            dispararAlertaEscritorio_(nuevo.titulo, nuevo.texto, {
                tag: 'sri-norman-' + nuevo.id,
                onClick: () => {
                    if (accion === 'asistente') abrirAsistente();
                    else window.SriComunicacionPanel?.abrirPendientes?.();
                }
            });
        }
    }

    function marcarAvisosLeidos_() {
        estadoNorman.avisos = (estadoNorman.avisos || []).map(a => ({ ...a, leido: true }));
        guardarAvisos_();
        actualizarBadgesNorman_();
    }

    function iconoSemilla_(heightPx = 200, alerta = false) {
        const animClase = alerta ? 'sri-secre-alerta' : 'sri-secre-flotar';
        return `
            <style>
                @keyframes sriSecreFlotar {
                    0%, 100% { transform: translateY(0px) rotate(0deg) scale(1); }
                    25% { transform: translateY(-5px) rotate(-1.5deg) scale(1.015); }
                    50% { transform: translateY(-9px) rotate(0.8deg) scale(1.025); }
                    75% { transform: translateY(-4px) rotate(1.6deg) scale(1.01); }
                }
                @keyframes sriSecreSaludo {
                    0%, 100% { transform: translateY(-5px) rotate(0deg) scale(1.04); }
                    30% { transform: translateY(-9px) rotate(-4deg) scale(1.06); }
                    65% { transform: translateY(-7px) rotate(4deg) scale(1.06); }
                }
                @keyframes sriSecreAlerta {
                    0%, 100% { transform: translateY(0px) scale(1) rotate(0deg); }
                    20% { transform: translateY(-11px) scale(1.07) rotate(-3.5deg); }
                    40% { transform: translateY(-3px) scale(1.04) rotate(3.5deg); }
                    60% { transform: translateY(-10px) scale(1.06) rotate(-2.5deg); }
                    80% { transform: translateY(-2px) scale(1.03) rotate(2deg); }
                }
                .sri-secre-flotar {
                    transform-origin: bottom center;
                    animation: sriSecreFlotar 3.4s ease-in-out infinite;
                }
                #btn-asistente-flotante:hover .sri-secre-flotar {
                    animation: sriSecreSaludo 0.9s ease-in-out infinite;
                }
                .sri-secre-alerta {
                    transform-origin: bottom center;
                    animation: sriSecreAlerta 1.15s ease-in-out 2, sriSecreFlotar 3.4s ease-in-out 2.3s infinite;
                }
            </style>
            <img src="${SECRETARIA_IMG_SRC}" alt="Norman"
                style="height:${heightPx}px;width:auto;"
                class="max-w-none object-contain shrink-0 select-none pointer-events-none drop-shadow-xl border-0 outline-none ${animClase}">
        `;
    }

    function establecerAlerta_(activa) {
        const img = document.querySelector('#btn-asistente-flotante img');
        if (!img) return;
        img.classList.toggle('sri-secre-alerta', Boolean(activa));
        img.classList.toggle('sri-secre-flotar', !activa);
    }

    function actualizarHint_() {
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint) return;
        const mostrar = estadoNorman.hintVisible && !estadoNorman.abierto;
        hint.classList.toggle('hidden', !mostrar);
        hint.classList.toggle('flex', mostrar);
    }

    function programarOcultadoHint_(ms = 7500) {
        if (estadoNorman.hintTimer) clearTimeout(estadoNorman.hintTimer);
        estadoNorman.hintTimer = setTimeout(() => {
            estadoNorman.hintVisible = false;
            actualizarHint_();
        }, ms);
    }

    function mostrarModalAvisos_() {
        cargarAvisos_();
        let modal = document.getElementById('sri-modal-notificaciones');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'sri-modal-notificaciones';
            modal.className = 'hidden fixed inset-0 z-[150] bg-stone-900/40 backdrop-blur-[1px] flex items-center justify-center p-4';
            document.body.appendChild(modal);

            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.classList.add('hidden');
            });
        }

        const listaHtml = (estadoNorman.avisos && estadoNorman.avisos.length > 0)
            ? estadoNorman.avisos.map(a => {
                const clase = a.leido
                    ? 'bg-white border-stone-200/70 opacity-75'
                    : 'bg-emerald-50/50 border-[#249444]/40';
                return `
                    <button type="button" data-aviso-norman-accion="${escapHtml_(a.accion || 'pendientes')}"
                        class="w-full text-left p-3 rounded-xl border transition-all hover:border-[#249444] cursor-pointer ${clase}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] font-black uppercase text-stone-800 truncate">${escapHtml_(a.titulo || 'Norman')}</span>
                            <span class="text-[10px] text-stone-400 shrink-0">${escapHtml_(formatearHoraCorta_(a.fecha))}</span>
                        </div>
                        <p class="text-xs text-stone-700 mt-1 line-clamp-2 normal-case" style="text-transform:none;">${escapHtml_(a.texto)}</p>
                    </button>
                `;
            }).join('')
            : `<div class="py-8 text-center text-xs text-stone-400">Sin recordatorios de Norman ni procesos pendientes.</div>`;

        modal.innerHTML = `
            <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-stone-200 overflow-hidden">
                <div class="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
                    <h4 class="text-xs font-black uppercase tracking-wider text-[#249444]">Recordatorios y Procesos • Norman</h4>
                    <div class="flex items-center gap-3">
                        <button type="button" id="btn-modal-marcar-leidas" class="text-[11px] font-bold text-[#249444] hover:underline cursor-pointer">Marcar leídos</button>
                        <button type="button" id="btn-cerrar-modal-notis" class="text-stone-400 hover:text-stone-700 text-lg font-bold leading-none cursor-pointer">&times;</button>
                    </div>
                </div>
                <div class="p-4 max-h-[380px] overflow-y-auto space-y-2">
                    ${listaHtml}
                </div>
            </div>
        `;

        modal.classList.remove('hidden');

        document.getElementById('btn-cerrar-modal-notis')?.addEventListener('click', () => {
            modal.classList.add('hidden');
        });

        document.getElementById('btn-modal-marcar-leidas')?.addEventListener('click', () => {
            marcarAvisosLeidos_();
            mostrarModalAvisos_();
        });

        modal.querySelectorAll('[data-aviso-norman-accion]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const acc = btn.getAttribute('data-aviso-norman-accion');
                marcarAvisosLeidos_();
                modal.classList.add('hidden');
                if (acc === 'asistente') {
                    await abrirAsistente();
                } else {
                    window.SriComunicacionPanel?.abrirPendientes?.();
                }
            });
        });
    }

    function renderizarPendientesEnCuerpo_(cuerpo) {
        cargarPendientes_();
        const itemsHtml = (estadoNorman.pendientes && estadoNorman.pendientes.length > 0)
            ? estadoNorman.pendientes.map(p => {
                const tachado = p.hecho ? 'line-through text-stone-400' : 'text-stone-800 font-medium';
                const cardClass = p.hecho
                    ? 'bg-stone-50/60 border-stone-200/60 opacity-75'
                    : 'bg-white border-stone-200/90 hover:border-[#249444]/60';

                return `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${cardClass}">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                            <input type="checkbox" data-pendiente-toggle="${escapHtml_(p.id)}" ${p.hecho ? 'checked' : ''}
                                class="w-4 h-4 rounded accent-[#249444] cursor-pointer shrink-0">
                            <span class="text-xs break-words normal-case ${tachado}" style="text-transform:none;">${escapHtml_(p.texto)}</span>
                        </label>
                        <button type="button" data-pendiente-borrar="${escapHtml_(p.id)}" title="Eliminar pendiente"
                            class="w-6 h-6 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center text-sm font-bold cursor-pointer shrink-0">&times;</button>
                    </div>
                `;
            }).join('')
            : `
                <div class="py-8 px-4 text-center rounded-xl bg-stone-50/70 border border-dashed border-stone-200 text-xs text-stone-400">
                    No tienes pendientes de trabajar registrados.
                </div>
            `;

        const hayHechos = estadoNorman.pendientes.some(p => p.hecho);

        cuerpo.innerHTML = `
            <div class="flex-1 flex flex-col">
                <form id="form-agregar-pendiente-sri" class="flex items-center gap-2 mb-3">
                    <input id="input-nuevo-pendiente-sri" type="text" autocomplete="off" maxlength="160"
                        placeholder="Nuevo pendiente de trabajar..."
                        style="text-transform:none;"
                        class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444] normal-case">
                    <button type="submit"
                        class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Agregar
                    </button>
                </form>

                <div class="flex items-center justify-between mb-2 px-0.5">
                    <span class="text-[10px] font-black uppercase tracking-wider text-stone-500">Pendientes de trabajar</span>
                    ${hayHechos
                        ? `<button type="button" id="btn-limpiar-pendientes-hechos" class="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer">Limpiar hechos</button>`
                        : `<span class="text-[10px] text-stone-400">${estadoNorman.pendientes.filter(p => !p.hecho).length} abiertos</span>`
                    }
                </div>

                <div class="space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
                    ${itemsHtml}
                </div>
            </div>
        `;

        document.getElementById('form-agregar-pendiente-sri')?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const inp = document.getElementById('input-nuevo-pendiente-sri');
            const val = (inp?.value || '').trim();
            if (!val) return;
            if (inp) inp.value = '';
            estadoNorman.pendientes.unshift({
                id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
                texto: val,
                hecho: false
            });
            guardarPendientes_();
            actualizarBadgesNorman_();
            renderizarPendientesEnCuerpo_(cuerpo);
        });

        cuerpo.querySelectorAll('[data-pendiente-toggle]').forEach(chk => {
            chk.addEventListener('change', () => {
                const id = chk.getAttribute('data-pendiente-toggle');
                estadoNorman.pendientes = estadoNorman.pendientes.map(p =>
                    String(p.id) === String(id) ? { ...p, hecho: !p.hecho } : p
                );
                guardarPendientes_();
                actualizarBadgesNorman_();
                renderizarPendientesEnCuerpo_(cuerpo);
            });
        });

        cuerpo.querySelectorAll('[data-pendiente-borrar]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-pendiente-borrar');
                estadoNorman.pendientes = estadoNorman.pendientes.filter(p => String(p.id) !== String(id));
                guardarPendientes_();
                actualizarBadgesNorman_();
                renderizarPendientesEnCuerpo_(cuerpo);
            });
        });

        document.getElementById('btn-limpiar-pendientes-hechos')?.addEventListener('click', () => {
            estadoNorman.pendientes = estadoNorman.pendientes.filter(p => !p.hecho);
            guardarPendientes_();
            actualizarBadgesNorman_();
            renderizarPendientesEnCuerpo_(cuerpo);
        });
    }

    function renderizarMensajesIA_() {
        const cont = document.getElementById('sri-asistente-mensajes');
        if (!cont) return;

        cargarPendientes_();
        const abiertos = (estadoNorman.pendientes || []).filter(p => !p.hecho);
        let resumenPendientes = '';

        if (abiertos.length > 0) {
            const topPendientes = abiertos
                .slice(0, 4)
                .map(p => `<li class="truncate">&bull; ${escapHtml_(p.texto)}</li>`)
                .join('');
            const extraTexto = abiertos.length > 4
                ? `<p class="text-[10px] text-emerald-700 mt-1">...y ${abiertos.length - 4} más en tu lista.</p>`
                : '';

            resumenPendientes = `
                <div class="mt-2.5 pt-2.5 border-t border-emerald-200/80 text-[11px] text-emerald-950">
                    <p class="font-bold mb-1">Tienes ${abiertos.length} pendiente${abiertos.length > 1 ? 's' : ''} abierto${abiertos.length > 1 ? 's' : ''}:</p>
                    <ul class="space-y-0.5 font-medium">${topPendientes}</ul>
                    ${extraTexto}
                </div>
            `;
        } else {
            resumenPendientes = `
                <div class="mt-2.5 pt-2.5 border-t border-emerald-200/80 text-[11px] font-semibold text-emerald-800">
                    No tienes pendientes abiertos por ahora. Dicta uno aquí abajo cuando gustes.
                </div>
            `;
        }

        if (!estadoNorman.mensajesIA || estadoNorman.mensajesIA.length === 0) {
            cont.innerHTML = `
                <div class="bg-emerald-50/85 border border-emerald-200/80 rounded-2xl p-3.5 text-xs text-stone-700 normal-case" style="text-transform:none;">
                    ¡Hola, Elena! Soy <strong>Norman</strong>, tu asistente. Aquí te llevo el pulso de tus pendientes y guardo las notas que me escribas.
                    ${resumenPendientes}
                </div>
            `;
            return;
        }

        cont.innerHTML = estadoNorman.mensajesIA.map(m => {
            const claseBurbuja = m.esMio
                ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                : 'mr-auto bg-emerald-50/95 border border-emerald-200/80 text-stone-800 rounded-2xl rounded-bl-xs';
            const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

            return `
                <div class="max-w-[90%] px-3.5 py-2.5 shadow-2xs ${claseBurbuja}">
                    <p class="text-xs leading-relaxed whitespace-pre-wrap break-words normal-case" style="text-transform:none;">${escapHtml_(m.texto)}</p>
                    <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                </div>
            `;
        }).join('');

        cont.scrollTop = cont.scrollHeight;
    }

    async function cargarConversacionIA_() {
        if (!window.API?.obtenerConversacionChat) return;
        cargarChatIdIA_();
        const res = await window.API.obtenerConversacionChat({
            ...obtenerPayloadSesion_(),
            canal: 'IA',
            chatId: estadoNorman.chatIdIA || 0
        });
        if (res && res.success) {
            if (res.chatId) guardarChatIdIA_(res.chatId);
            estadoNorman.mensajesIA = Array.isArray(res.mensajes) ? res.mensajes : [];
        }
    }

    async function manejarEnvioIA_(ev) {
        ev.preventDefault();
        prepararNotis_();
        const inp = document.getElementById('input-texto-asistente-sri');
        const txt = (inp?.value || '').trim();
        if (!txt || estadoNorman.enviandoIA) return;

        estadoNorman.enviandoIA = true;
        if (inp) {
            inp.value = '';
            setTimeout(() => inp.focus(), 0);
        }

        estadoNorman.mensajesIA = [
            ...(estadoNorman.mensajesIA || []),
            {
                id: 'tmp_ia_' + Date.now(),
                chatId: estadoNorman.chatIdIA || null,
                canal: 'IA',
                rol: 'USER',
                texto: txt,
                fecha: new Date().toISOString(),
                esMio: true
            }
        ];
        renderizarMensajesIA_();

        try {
            if (window.API?.enviarMensajeChat) {
                const res = await window.API.enviarMensajeChat({
                    ...obtenerPayloadSesion_(),
                    canal: 'IA',
                    chatId: estadoNorman.chatIdIA || 0,
                    texto: txt
                });
                if (res && res.success) {
                    if (res.chatId) guardarChatIdIA_(res.chatId);
                    await cargarConversacionIA_();
                    renderizarMensajesIA_();
                }
            }
        } catch (e) { } finally {
            estadoNorman.enviandoIA = false;
        }
    }

    function montarFlotanteNorman_() {
        if (document.getElementById('sri-asistente-flotante-root')) return;
        const rootIA = document.createElement('div');
        rootIA.id = 'sri-asistente-flotante-root';
        rootIA.className = 'fixed bottom-4 left-5 z-[130] flex items-end gap-3 pointer-events-none';
        rootIA.innerHTML = `
            <div class="relative flex items-end justify-start">
                <div class="relative z-20 flex flex-col items-start gap-2.5 pointer-events-auto">
                    <div class="flex items-end gap-1.5">
                        <button id="btn-asistente-flotante" type="button" title="Norman • Asistente INIFAP"
                            class="relative p-1 bg-transparent border-0 shadow-none transition-transform cursor-pointer flex items-center justify-center">
                            ${iconoSemilla_(200, false)}
                            <span id="badge-flotante-ia"
                                class="hidden absolute top-2 right-2 min-w-[22px] h-[22px] px-1.5 rounded-full bg-amber-600 text-white text-[11px] font-black flex items-center justify-center shadow"></span>
                        </button>

                        <div id="sri-asistente-hint"
                            class="hidden mb-3 items-center gap-1.5 bg-white border border-emerald-300/90 shadow-lg rounded-full pl-3 pr-2 py-1.5 text-[11px] font-bold text-stone-700 transition-all">
                            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                            <button id="btn-hint-abrir-ia" type="button" class="hover:text-[#249444] cursor-pointer whitespace-nowrap">
                                Norman aquí
                            </button>
                            <button id="btn-hint-cerrar-ia" type="button" title="Ocultar aviso"
                                class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer">&times;</button>
                        </div>
                    </div>
                </div>
            </div>

            <div id="sri-asistente-popover"
                class="hidden pointer-events-auto w-[340px] sm:w-[380px] h-[470px] bg-white rounded-2xl shadow-2xl border border-[#249444]/15 border-t-4 border-t-[#249444] flex flex-col overflow-hidden">
                <div class="px-4 py-3 bg-white border-b border-stone-100 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="w-12 h-14 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 overflow-hidden">
                            ${iconoSemilla_(52, false)}
                        </span>
                        <div class="min-w-0">
                            <p class="text-xs font-black uppercase tracking-wide text-stone-800 truncate">Norman • Asistente INIFAP</p>
                            <p class="text-[10px] text-[#249444] font-semibold truncate">Secretaria de pendientes • Siempre atenta</p>
                        </div>
                    </div>
                    <button id="btn-cerrar-asistente-flotante" type="button" title="Minimizar"
                        class="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-base font-bold cursor-pointer">&times;</button>
                </div>

                <div id="sri-asistente-mensajes" class="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-stone-50/50"></div>

                <form id="form-enviar-asistente-sri" class="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                    <input id="input-texto-asistente-sri" type="text" autocomplete="off"
                        placeholder="Dicta una nota o pendiente a Norman..."
                        style="text-transform:none;"
                        class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444] normal-case">
                    <button type="submit"
                        class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Enviar
                    </button>
                </form>
            </div>
        `;
        document.body.appendChild(rootIA);

        document.getElementById('btn-asistente-flotante')?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (estadoNorman.abierto) cerrarAsistente();
            else abrirAsistente();
        });
        document.getElementById('btn-hint-abrir-ia')?.addEventListener('click', (e) => {
            e.stopPropagation();
            abrirAsistente();
        });
        document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estadoNorman.hintVisible = false;
            actualizarHint_();
        });
        document.getElementById('btn-cerrar-asistente-flotante')?.addEventListener('click', (e) => {
            e.stopPropagation();
            cerrarAsistente();
        });
        document.getElementById('form-enviar-asistente-sri')?.addEventListener('submit', manejarEnvioIA_);

        actualizarHint_();
        programarOcultadoHint_(7000);
    }

    async function abrirAsistente() {
        montarFlotanteNorman_();
        const pop = document.getElementById('sri-asistente-popover');
        if (!pop) return;
        estadoNorman.abierto = true;
        estadoNorman.hintVisible = false;
        actualizarHint_();
        pop.classList.remove('hidden');
        await cargarConversacionIA_();
        renderizarMensajesIA_();
    }

    function cerrarAsistente() {
        const pop = document.getElementById('sri-asistente-popover');
        if (pop) pop.classList.add('hidden');
        estadoNorman.abierto = false;
        actualizarHint_();
    }

    function recordarPendiente() {
        cargarPendientes_();
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint || estadoNorman.abierto) return;

        const abiertos = (estadoNorman.pendientes || []).filter(p => !p.hecho);
        let frase = '';
        if (abiertos.length > 0) {
            const elegido = abiertos[Math.floor(Math.random() * abiertos.length)];
            frase = `Norman: "${elegido.texto}" (${abiertos.length} abierto${abiertos.length > 1 ? 's' : ''})`;
            registrarAviso_('Recordatorio de Norman', `Pendiente abierto: ${elegido.texto}`, 'pendientes', false);
        } else {
            frase = 'Norman: ¡Sin pendientes abiertos! ¿Anotamos algo?';
        }

        hint.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0"></span>
            <button id="btn-hint-ir-pendientes" type="button" title="${escapHtml_(frase)}"
                class="text-left hover:text-[#249444] cursor-pointer truncate max-w-[310px]">
                ${escapHtml_(frase)}
            </button>
            <button id="btn-hint-cerrar-ia" type="button" title="Ocultar"
                class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer shrink-0">&times;</button>
        `;

        estadoNorman.hintVisible = true;
        actualizarHint_();

        if (abiertos.length > 0) {
            establecerAlerta_(true);
            if (estadoNorman.alertaTimer) clearTimeout(estadoNorman.alertaTimer);
            estadoNorman.alertaTimer = setTimeout(() => {
                establecerAlerta_(false);
            }, 3200);
        }

        document.getElementById('btn-hint-ir-pendientes')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estadoNorman.hintVisible = false;
            actualizarHint_();
            window.SriComunicacionPanel?.abrirPendientes?.();
        });

        document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estadoNorman.hintVisible = false;
            actualizarHint_();
        });

        programarOcultadoHint_(7500);
    }

    function enlazarTabPendientes_() {
        const btnPend = document.getElementById('tab-centro-pendientes');
        if (btnPend && !btnPend.dataset.normanPendBound) {
            btnPend.dataset.normanPendBound = '1';
            btnPend.addEventListener('click', () => {
                setTimeout(() => {
                    const cuerpo = document.getElementById('sri-centro-cuerpo');
                    if (cuerpo) renderizarPendientesEnCuerpo_(cuerpo);
                }, 0);
            });
        }

        const btnNotis = document.getElementById('btn-abrir-notis');
        if (btnNotis && !btnNotis.dataset.normanNotisBound) {
            btnNotis.dataset.normanNotisBound = '1';
            btnNotis.addEventListener('click', (e) => {
                e.stopPropagation();
                mostrarModalAvisos_();
            });
        }
    }

    function iniciarNorman_() {
        if (window.__sriNormanPanelIniciado) return;
        window.__sriNormanPanelIniciado = true;
        if (window.location.pathname.toLowerCase().includes('login.html')) return;

        cargarPendientes_();
        cargarAvisos_();
        cargarChatIdIA_();
        montarFlotanteNorman_();
        enlazarTabPendientes_();
        actualizarBadgesNorman_();

        setTimeout(() => recordarPendiente(), 3500);
        if (estadoNorman.intervaloTimer) clearInterval(estadoNorman.intervaloTimer);
        estadoNorman.intervaloTimer = setInterval(() => {
            enlazarTabPendientes_();
            actualizarBadgesNorman_();
            recordarPendiente();
        }, RECORDATORIO_INTERVAL_MS);

        window.SriNormanPanel = {
            abrirAsistente,
            cerrarAsistente,
            recordarPendiente,
            abrirNotificaciones: mostrarModalAvisos_,
            registrarAviso: registrarAviso_,
            renderizarPendientes: renderizarPendientesEnCuerpo_
        };

        if (window.SriComunicacionPanel) {
            window.SriComunicacionPanel.abrirAsistente = abrirAsistente;
            window.SriComunicacionPanel.cerrarAsistente = cerrarAsistente;
            window.SriComunicacionPanel.abrirNotificaciones = mostrarModalAvisos_;
            window.SriComunicacionPanel.registrarAvisoNorman = registrarAviso_;
            window.SriComunicacionPanel.recordarPendiente = recordarPendiente;
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar_);
    } else {
        iniciar_();
    }
})();