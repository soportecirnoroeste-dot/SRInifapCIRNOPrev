// ========================================================
// CENTRO DE COMUNICACIÓN, BURBUJAS DE CHAT Y ASISTENTE
// ========================================================
function engancharLogoutPresencia_() {
    const originalLogout = window.logout;
    if (typeof originalLogout !== 'function' || originalLogout.__sriChatHooked) return;

    const wrapperLogout = function (...args) {
        const payload = obtenerPayloadSesion_();
        try { sessionStorage.removeItem(STORAGE_CHATS_ABIERTOS); } catch (e) { }

        if (payload.usuario && typeof window.callAppsScript === 'function') {
            Promise.race([
                window.callAppsScript('cerrarSesionChatSQL', payload),
                new Promise(resolve => setTimeout(resolve, 1200))
            ])
                .catch(() => { })
                .finally(() => originalLogout.apply(this, args));
            return;
        }

        return originalLogout.apply(this, args);
    };

    wrapperLogout.__sriChatHooked = true;
    window.logout = wrapperLogout;
}

// ========================================================
// CENTRO DE COMUNICACIÓN, PENDIENTES, BURBUJAS Y ASISTENTE
// ========================================================
(function () {
    const POLL_INTERVAL_MS = 10000;
    const STORAGE_CHATS_ABIERTOS = 'sri_chats_abiertos_v1';
    const STORAGE_PENDIENTES_PREFIX = 'sri_pendientes_trabajar_';

    const ESTADOS_DIA = {
        DISPONIBLE:    { label: 'Disponible',    dotClass: 'bg-emerald-500' },
        OCUPADO:       { label: 'Ocupado',       dotClass: 'bg-amber-400' },
        NO_DISPONIBLE: { label: 'No disponible', dotClass: 'bg-rose-500' }
    };

    const estado = {
        esIndex: false,
        tabActiva: 'chat', // 'chat' | 'pendientes'
        asistenteAbierto: false,
        hintAsistenteVisible: true,
        miEstado: 'DISPONIBLE',
        miDetalle: '',
        estadoPendienteCola: null,
        contactos: [],
        conectados: [],
        noConectados: [],
        notificaciones: [],
        pendientes: [],
        mensajesIA: [],
        contadores: { chat: 0, asistente: 0, notificaciones: 0 },
        chatsAbiertos: [],
        burbujaActivaEmp: null,
        mensajesBurbuja: [],
        contactoSeleccionado: null,
        mensajesChat: [],
        ultimoTotalNotis: null,
        idsActivosPrevios: null,
        cargando: false,
        enviandoChat: false,
        enviandoBurbuja: false,
        enviandoIA: false,
        cambiandoEstado: false,
        pollTimer: null,
        hintTimer: null,
        conexionAvisoTimer: null,
        recordatorioGranitoTimer: null
    };

    function escapHtml_(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizarEstadoDia_(val) {
        const k = String(val || 'DISPONIBLE').trim().toUpperCase();
        if (k === 'EN_JUNTA') return 'OCUPADO';
        if (k === 'AUSENTE' || k === 'INDISPUESTO') return 'NO_DISPONIBLE';
        return ESTADOS_DIA[k] ? k : 'DISPONIBLE';
    }

    function obtenerIniciales_(nombre, empNum) {
        const limpio = String(nombre || '').trim().replace(/\s+/g, ' ');
        if (!limpio) return String(empNum || 'CH').slice(0, 2).toUpperCase();
        const partes = limpio.split(' ').filter(Boolean);
        if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
        return (partes[0][0] + partes[1][0]).toUpperCase();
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

    function clavePendientesUsuario_() {
        const emp = obtenerIdUsuarioActual_() || 'general';
        return STORAGE_PENDIENTES_PREFIX + emp;
    }

    function cargarPendientes_() {
        try {
            const raw = localStorage.getItem(clavePendientesUsuario_());
            const arr = raw ? JSON.parse(raw) : [];
            estado.pendientes = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estado.pendientes = [];
        }
    }

    function guardarPendientes_() {
        try {
            localStorage.setItem(clavePendientesUsuario_(), JSON.stringify(estado.pendientes));
        } catch (e) { }
    }

    function agregarPendiente_(texto) {
        const limpio = String(texto || '').trim();
        if (!limpio) return;
        estado.pendientes.unshift({
            id: String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6),
            texto: limpio,
            hecho: false
        });
        guardarPendientes_();
        renderizarCentro_();
    }

    function alternarPendiente_(id) {
        estado.pendientes = estado.pendientes.map(p =>
            String(p.id) === String(id) ? { ...p, hecho: !p.hecho } : p
        );
        guardarPendientes_();
        renderizarCentro_();
    }

    function eliminarPendiente_(id) {
        estado.pendientes = estado.pendientes.filter(p => String(p.id) !== String(id));
        guardarPendientes_();
        renderizarCentro_();
    }

    function limpiarPendientesCompletados_() {
        estado.pendientes = estado.pendientes.filter(p => !p.hecho);
        guardarPendientes_();
        renderizarCentro_();
    }

    function cargarChatsAbiertosStorage_() {
        try {
            const raw = sessionStorage.getItem(STORAGE_CHATS_ABIERTOS);
            const arr = raw ? JSON.parse(raw) : [];
            estado.chatsAbiertos = Array.isArray(arr) ? arr : [];
        } catch (e) {
            estado.chatsAbiertos = [];
        }
    }

    function guardarChatsAbiertosStorage_() {
        try {
            sessionStorage.setItem(STORAGE_CHATS_ABIERTOS, JSON.stringify(estado.chatsAbiertos));
        } catch (e) { }
    }

    function sincronizarDatosBurbujasDesdeContactos_() {
        if (!Array.isArray(estado.chatsAbiertos) || estado.chatsAbiertos.length === 0) return;
        let cambio = false;
        estado.chatsAbiertos = estado.chatsAbiertos.map(item => {
            const live = estado.contactos.find(c => String(c.empNum) === String(item.empNum));
            if (!live) return item;
            const actualizado = {
                ...item,
                nombre: live.nombre || item.nombre,
                puesto: live.puesto || item.puesto || '',
                estadoDia: normalizarEstadoDia_(live.estadoDia),
                detalleEstado: live.detalleEstado || '',
                conectado: Boolean(live.conectado)
            };
            if (
                actualizado.nombre !== item.nombre ||
                actualizado.estadoDia !== item.estadoDia ||
                actualizado.detalleEstado !== item.detalleEstado ||
                actualizado.conectado !== item.conectado
            ) {
                cambio = true;
            }
            return actualizado;
        });
        if (cambio) guardarChatsAbiertosStorage_();
    }

    function registrarChatEnBurbujas_(contacto, abrirPopover = true) {
        if (!contacto || !contacto.empNum) return;
        const empId = String(contacto.empNum).trim();
        const idx = estado.chatsAbiertos.findIndex(x => String(x.empNum) === empId);
        const info = {
            empNum: empId,
            nombre: contacto.nombre || `Empleado ${empId}`,
            puesto: contacto.puesto || '',
            estadoDia: normalizarEstadoDia_(contacto.estadoDia),
            detalleEstado: contacto.detalleEstado || '',
            conectado: Boolean(contacto.conectado)
        };

        if (idx >= 0) {
            estado.chatsAbiertos[idx] = { ...estado.chatsAbiertos[idx], ...info };
        } else {
            estado.chatsAbiertos.push(info);
            if (estado.chatsAbiertos.length > 6) {
                estado.chatsAbiertos.shift();
            }
        }
        guardarChatsAbiertosStorage_();

        if (abrirPopover) {
            estado.burbujaActivaEmp = empId;
            estado.asistenteAbierto = false;
            document.getElementById('sri-asistente-popover')?.classList.add('hidden');
            actualizarHintAsistente_();
        }
        renderizarBurbujasFlotantes_();
    }

    function cerrarBurbujaChat_(empId) {
        const idStr = String(empId || '').trim();
        estado.chatsAbiertos = estado.chatsAbiertos.filter(x => String(x.empNum) !== idStr);
        guardarChatsAbiertosStorage_();
        if (String(estado.burbujaActivaEmp) === idStr) {
            estado.burbujaActivaEmp = null;
            estado.mensajesBurbuja = [];
        }
        renderizarBurbujasFlotantes_();
    }

    function infoEstado_(estKey) {
        const k = normalizarEstadoDia_(estKey);
        return ESTADOS_DIA[k] || ESTADOS_DIA.DISPONIBLE;
    }

    function formatearHoraCorta_(rawFecha) {
        if (!rawFecha) return '';
        const d = new Date(String(rawFecha).replace(' ', 'T'));
        if (isNaN(d.getTime())) return String(rawFecha).slice(11, 16);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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

    function iconoGranitoAnimado_(size = 34) {
        return `
            <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"
                class="shrink-0 select-none pointer-events-none" style="animation: granitoFlotar 2.8s ease-in-out infinite;">
                <style>
                    @keyframes granitoFlotar {
                        0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
                        50% { transform: translateY(-3px) rotate(2deg); }
                    }
                    @keyframes granitoParpadeo {
                        0%, 90%, 100% { transform: scaleY(1); }
                        95% { transform: scaleY(0.1); }
                    }
                    .granito-ojo {
                        transform-box: fill-box;
                        transform-origin: center;
                        animation: granitoParpadeo 4.2s infinite;
                    }
                </style>
                <ellipse cx="32" cy="57" rx="14" ry="4" fill="#15803d" fill-opacity="0.18"/>
                <path d="M32 7C20 18 14 29 14 40C14 50.5 22.1 56 32 56C41.9 56 50 50.5 50 40C50 29 44 18 32 7Z"
                    fill="#249444" stroke="#166534" stroke-width="2.5" stroke-linejoin="round"/>
                <path d="M23 23C20.5 29 19.5 34.5 20.5 40" stroke="#86efac" stroke-width="2.6" stroke-linecap="round" stroke-opacity="0.8"/>
                <path d="M32 9C34 4 41 3 45 7C41 10 36 10 32 9Z" fill="#84cc16" stroke="#3f6212" stroke-width="1.8" stroke-linejoin="round"/>
                <g class="granito-ojo">
                    <circle cx="26.5" cy="37" r="3.2" fill="#ffffff"/>
                    <circle cx="27.2" cy="37" r="1.6" fill="#1c1917"/>
                    <circle cx="37.5" cy="37" r="3.2" fill="#ffffff"/>
                    <circle cx="38.2" cy="37" r="1.6" fill="#1c1917"/>
                </g>
                <circle cx="22.5" cy="41.5" r="2.2" fill="#fbbf24" fill-opacity="0.65"/>
                <circle cx="41.5" cy="41.5" r="2.2" fill="#fbbf24" fill-opacity="0.65"/>
                <path d="M28.5 42.5C30 45 34 45 35.5 42.5" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
            </svg>
        `;
    }

    function svgCampana_(size = 16) {
        return `
            <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
        `;
    }

    function svgRefrescar_(girando = false) {
        return `
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" class="${girando ? 'animate-spin' : ''}" aria-hidden="true">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path>
                <path d="M3 3v5h5"></path>
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"></path>
                <path d="M16 16h5v5"></path>
            </svg>
        `;
    }

    function mostrarToastNotificacion_(titulo, texto, onClickToast) {
        let stack = document.getElementById('sri-toast-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'sri-toast-stack';
            stack.className = 'fixed bottom-24 right-24 z-[140] flex flex-col gap-2 max-w-xs w-full pointer-events-none';
            document.body.appendChild(stack);
        }

        const toast = document.createElement('div');
        toast.className = 'pointer-events-auto bg-white border-l-4 border-[#249444] rounded-xl shadow-xl p-3.5 border border-stone-200 flex items-start gap-2.5 cursor-pointer transition-all hover:bg-emerald-50/40';
        toast.innerHTML = `
            <div class="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0 mt-0.5">
                ${iconoGranitoAnimado_(22)}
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

    function mostrarModalNotificaciones_() {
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

        const listaHtml = (estado.notificaciones && estado.notificaciones.length > 0)
            ? estado.notificaciones.map(n => {
                const esIA = n.canal === 'IA';
                const clase = n.leido
                    ? 'bg-white border-stone-200/70 opacity-75'
                    : 'bg-emerald-50/50 border-[#249444]/40';
                return `
                    <button type="button" data-modal-noti-canal="${escapHtml_(n.canal)}" data-modal-noti-emisor="${escapHtml_(n.empEmisor)}"
                        class="w-full text-left p-3 rounded-xl border transition-all hover:border-[#249444] cursor-pointer ${clase}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[11px] font-black uppercase text-stone-800 truncate">${escapHtml_(n.nombreEmisor || (esIA ? 'Granito INIFAP' : 'Mensaje interno'))}</span>
                            <span class="text-[10px] text-stone-400 shrink-0">${escapHtml_(formatearHoraCorta_(n.fecha))}</span>
                        </div>
                        <p class="text-xs text-stone-700 mt-1 line-clamp-2">${escapHtml_(n.texto)}</p>
                    </button>
                `;
            }).join('')
            : `<div class="py-8 text-center text-xs text-stone-400">Sin notificaciones recientes.</div>`;

        modal.innerHTML = `
            <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-stone-200 overflow-hidden">
                <div class="px-5 py-3.5 border-b border-stone-100 flex items-center justify-between">
                    <h4 class="text-xs font-black uppercase tracking-wider text-[#249444]">Notificaciones</h4>
                    <div class="flex items-center gap-3">
                        <button type="button" id="btn-modal-marcar-leidas" class="text-[11px] font-bold text-[#249444] hover:underline cursor-pointer">Marcar leídas</button>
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

        document.getElementById('btn-modal-marcar-leidas')?.addEventListener('click', async () => {
            try {
                await llamarAccion_('marcarChatLeidoSQL', {});
                await sincronizarTodo_(false);
                mostrarModalNotificaciones_();
            } catch (e) { }
        });

        modal.querySelectorAll('[data-modal-noti-canal]').forEach(btn => {
            btn.addEventListener('click', async () => {
                const canal = btn.getAttribute('data-modal-noti-canal');
                const emisor = btn.getAttribute('data-modal-noti-emisor');
                modal.classList.add('hidden');
                if (canal === 'IA') {
                    await abrirAsistenteFlotante();
                } else {
                    const contacto = estado.contactos.find(c => String(c.empNum) === String(emisor)) || {
                        empNum: emisor,
                        nombre: `Empleado ${emisor}`,
                        conectado: false
                    };
                    registrarChatEnBurbujas_(contacto, true);
                    await abrirBurbujaChat_(contacto.empNum);
                }
            });
        });
    }

    function ocultarAvisoConexionAsistente_() {
        if (estado.conexionAvisoTimer) {
            clearTimeout(estado.conexionAvisoTimer);
            estado.conexionAvisoTimer = null;
        }
        const aviso = document.getElementById('sri-aviso-conexion-detras');
        const colFlotante = document.getElementById('sri-columna-flotante-derecha');
        if (aviso) {
            aviso.classList.add('opacity-0', 'scale-95', 'pointer-events-none');
            aviso.classList.remove('opacity-100', 'scale-100');
        }
        if (colFlotante) {
            colFlotante.style.transform = 'translateX(0px)';
        }
    }

    function mostrarAvisoConexionAsistente_(persona) {
        if (!persona || !persona.nombre) return;
        const aviso = document.getElementById('sri-aviso-conexion-detras');
        const colFlotante = document.getElementById('sri-columna-flotante-derecha');
        if (!aviso || !colFlotante) return;

        estado.hintAsistenteVisible = false;
        actualizarHintAsistente_();

        const nombreCorto = String(persona.nombre || '').trim();
        aviso.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
            <div class="min-w-0 flex-1">
                <p class="text-[10px] font-black uppercase tracking-wide text-[#249444] leading-tight">Se conectó</p>
                <p class="text-[11px] font-bold text-stone-700 truncate leading-tight" title="${escapHtml_(nombreCorto)}">${escapHtml_(nombreCorto)}</p>
            </div>
            <button type="button" id="btn-cerrar-aviso-conexion" title="Cerrar aviso"
                class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer shrink-0">&times;</button>
        `;

        aviso.classList.remove('opacity-0', 'scale-95', 'pointer-events-none');
        aviso.classList.add('opacity-100', 'scale-100');

        const anchoAviso = aviso.offsetWidth || 215;
        colFlotante.style.transform = `translateX(-${anchoAviso + 10}px)`;

        document.getElementById('btn-cerrar-aviso-conexion')?.addEventListener('click', (e) => {
            e.stopPropagation();
            ocultarAvisoConexionAsistente_();
        });

        aviso.onclick = () => {
            ocultarAvisoConexionAsistente_();
            registrarChatEnBurbujas_(persona, true);
            abrirBurbujaChat_(persona.empNum);
        };

        if (estado.conexionAvisoTimer) clearTimeout(estado.conexionAvisoTimer);
        estado.conexionAvisoTimer = setTimeout(() => {
            ocultarAvisoConexionAsistente_();
        }, 6000);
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

        const pendientesAbiertos = estado.pendientes.filter(p => !p.hecho).length;

        setBadge('badge-btn-notis', estado.contadores.notificaciones);
        setBadge('badge-tab-chat', estado.contadores.chat);
        setBadge('badge-tab-pendientes', pendientesAbiertos);
        setBadge('badge-flotante-ia', estado.contadores.asistente);
    }

    function actualizarHintAsistente_() {
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint) return;
        const mostrar = estado.hintAsistenteVisible && !estado.asistenteAbierto && !estado.burbujaActivaEmp;
        hint.classList.toggle('hidden', !mostrar);
        hint.classList.toggle('flex', mostrar);
    }

    function programarOcultadoHint_(ms = 8000) {
        if (estado.hintTimer) clearTimeout(estado.hintTimer);
        estado.hintTimer = setTimeout(() => {
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
        }, ms);
    }

    function dispararRecordatorioGranito_() {
        const hint = document.getElementById('sri-asistente-hint');
        if (!hint || estado.asistenteAbierto || estado.burbujaActivaEmp) return;

        const abiertos = (estado.pendientes || []).filter(p => !p.hecho);
        let frase = '';
        if (abiertos.length > 0) {
            const elegido = abiertos[Math.floor(Math.random() * abiertos.length)];
            frase = `¡Psst! Pendiente: "${elegido.texto}" (${abiertos.length} abierto${abiertos.length > 1 ? 's' : ''})`;
        } else {
            frase = '¡Sin pendientes abiertos! ¿Anotamos algo nuevo?';
        }

        hint.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0"></span>
            <button id="btn-hint-ir-pendientes" type="button" title="${escapHtml_(frase)}"
                class="text-left hover:text-[#249444] cursor-pointer truncate max-w-[230px]">
                ${escapHtml_(frase)}
            </button>
            <button id="btn-hint-cerrar-ia" type="button" title="Ocultar"
                class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer shrink-0">&times;</button>
        `;

        estado.hintAsistenteVisible = true;
        actualizarHintAsistente_();

        document.getElementById('btn-hint-ir-pendientes')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
            mostrarCentroComunicacion('pendientes');
        });

        document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
            e.stopPropagation();
            estado.hintAsistenteVisible = false;
            actualizarHintAsistente_();
        });

        programarOcultadoHint_(8000);
    }

    function establecerEstadoBotonActualizar_(modo) {
        const btn = document.getElementById('btn-refrescar-centro-sri');
        if (!btn) return;

        if (modo === 'cargando') {
            btn.disabled = true;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-[#249444]/40 text-[11px] font-bold text-[#249444] transition-all cursor-wait';
            btn.innerHTML = `${svgRefrescar_(true)}<span>Actualizando...</span>`;
        } else if (modo === 'listo') {
            btn.disabled = false;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-[#249444] text-[11px] font-bold text-[#249444] transition-all cursor-pointer';
            btn.innerHTML = `${svgRefrescar_(false)}<span>Listo</span>`;
        } else {
            btn.disabled = false;
            btn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-emerald-50 border border-stone-200 hover:border-[#249444] text-[11px] font-bold text-stone-600 hover:text-[#249444] transition-all cursor-pointer';
            btn.innerHTML = `${svgRefrescar_(false)}<span>Actualizar</span>`;
        }
    }

    async function refrescarManualCentro_() {
        establecerEstadoBotonActualizar_('cargando');
        await sincronizarTodo_(false);
        establecerEstadoBotonActualizar_('listo');
        setTimeout(() => {
            establecerEstadoBotonActualizar_('normal');
        }, 1200);
    }

    function mostrarIndicadorEstado_(texto, tipo = 'info') {
        const el = document.getElementById('sri-estado-feedback');
        if (!el) return;
        el.textContent = texto;
        el.classList.remove('hidden', 'text-emerald-700', 'text-amber-700', 'text-rose-600', 'text-stone-500');
        if (tipo === 'ok') el.classList.add('text-emerald-700');
        else if (tipo === 'warn') el.classList.add('text-amber-700');
        else if (tipo === 'error') el.classList.add('text-rose-600');
        else el.classList.add('text-stone-500');
    }

    function actualizarBarraMiEstadoVisual_() {
        const miEstClave = normalizarEstadoDia_(estado.miEstado);
        const miEst = infoEstado_(miEstClave);
        const esOcupado = miEstClave === 'OCUPADO';

        const dot = document.getElementById('sri-mi-estado-dot');
        const sel = document.getElementById('select-mi-estado-dia');
        const caja = document.getElementById('caja-detalle-ocupado');
        const inp = document.getElementById('input-detalle-ocupado');

        if (dot) {
            dot.className = `w-2.5 h-2.5 rounded-full shrink-0 ${miEst.dotClass}`;
        }
        if (sel && sel.value !== miEstClave) {
            sel.value = miEstClave;
        }
        if (caja) {
            caja.classList.toggle('hidden', !esOcupado);
            caja.classList.toggle('flex', esOcupado);
        }
        if (inp && document.activeElement !== inp && inp.value !== (estado.miDetalle || '')) {
            inp.value = estado.miDetalle || '';
        }
    }

    async function guardarEstadoDia_(nuevoEstado, detalle = '') {
        const estNorm = normalizarEstadoDia_(nuevoEstado);
        const detNorm = estNorm === 'OCUPADO' ? String(detalle || '').trim().slice(0, 120) : '';

        estado.miEstado = estNorm;
        estado.miDetalle = detNorm;
        actualizarBarraMiEstadoVisual_();

        if (estado.cambiandoEstado) {
            estado.estadoPendienteCola = { estadoDia: estNorm, detalleEstado: detNorm };
            return;
        }

        estado.cambiandoEstado = true;
        const btnGuardar = document.getElementById('btn-guardar-detalle-ocupado');
        const textoBtnOriginal = btnGuardar ? btnGuardar.textContent : 'Guardar';

        if (btnGuardar) {
            btnGuardar.disabled = true;
            btnGuardar.textContent = 'Guardando...';
            btnGuardar.classList.add('opacity-75', 'cursor-wait');
        }
        mostrarIndicadorEstado_('Guardando estado...', 'info');

        try {
            const res = await llamarAccion_('cambiarEstadoPresenciaSQL', {
                estadoDia: estNorm,
                detalleEstado: detNorm
            });

            if (res && res.success) {
                estado.miEstado = normalizarEstadoDia_(res.estadoDia || estNorm);
                estado.miDetalle = estado.miEstado === 'OCUPADO'
                    ? String(res.detalleEstado !== undefined ? res.detalleEstado : detNorm).trim()
                    : '';
                actualizarBarraMiEstadoVisual_();
                mostrarIndicadorEstado_(
                    estado.miEstado === 'OCUPADO'
                        ? (estado.miDetalle ? `Guardado: Ocupado (${estado.miDetalle})` : 'Guardado: Ocupado')
                        : `Guardado: ${infoEstado_(estado.miEstado).label}`,
                    'ok'
                );
                if (btnGuardar) {
                    btnGuardar.textContent = '¡Guardado!';
                }
                await sincronizarTodo_(false);
            } else {
                const msg = res?.message || 'Sin respuesta válida al cambiar estado.';
                mostrarIndicadorEstado_(msg, 'error');
                mostrarToastNotificacion_('Error de estado', msg);
            }
        } catch (e) {
            const msgErr = e?.message || 'Error de conexión al guardar estado.';
            mostrarIndicadorEstado_(msgErr, 'error');
            mostrarToastNotificacion_('Estado', msgErr);
        } finally {
            estado.cambiandoEstado = false;
            if (btnGuardar) {
                setTimeout(() => {
                    btnGuardar.disabled = false;
                    btnGuardar.textContent = textoBtnOriginal;
                    btnGuardar.classList.remove('opacity-75', 'cursor-wait');
                }, 1200);
            }
            if (estado.estadoPendienteCola) {
                const sig = estado.estadoPendienteCola;
                estado.estadoPendienteCola = null;
                guardarEstadoDia_(sig.estadoDia, sig.detalleEstado);
            }
        }
    }

    function montarLayoutPrincipal_() {
        const path = window.location.pathname.toLowerCase();
        estado.esIndex = path.endsWith('/') || path.endsWith('/index.html') || (!path.endsWith('/main.html') && Boolean(document.getElementById('menu-dinamico-departamentos')));

        const btnEngrane = document.getElementById('btn-menu-salir');
        if (btnEngrane && btnEngrane.parentElement && !document.getElementById('sri-header-comm-tools')) {
            const contenedorEngrane = btnEngrane.parentElement;
            const barraDerecha = contenedorEngrane.parentElement;

            if (barraDerecha) {
                barraDerecha.classList.remove('gap-4');
                barraDerecha.classList.add('gap-3', 'shrink-0');
            }

            const grupo = document.createElement('div');
            grupo.id = 'sri-header-comm-tools';
            grupo.className = 'inline-flex items-center gap-1 shrink-0 border-l border-stone-200 pl-2.5';
            grupo.innerHTML = `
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

            document.getElementById('btn-abrir-notis')?.addEventListener('click', (e) => {
                e.stopPropagation();
                mostrarModalNotificaciones_();
            });
        }

        if (estado.esIndex) {
            const mainEl = document.querySelector('main');
            const panelPrincipal = mainEl ? mainEl.querySelector('section.bg-white') : null;

            if (mainEl && panelPrincipal && !document.getElementById('sri-layout-workspace')) {
                const workspace = document.createElement('div');
                workspace.id = 'sri-layout-workspace';
                workspace.className = 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start';
                mainEl.insertBefore(workspace, panelPrincipal);

                panelPrincipal.classList.remove('mb-8');
                panelPrincipal.classList.add('xl:col-span-8', 'mb-0');
                workspace.appendChild(panelPrincipal);

                const centroCom = document.createElement('section');
                centroCom.id = 'sri-centro-comunicacion';
                centroCom.className = 'xl:col-span-4 bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 flex flex-col min-h-[460px] transition-all';
                centroCom.innerHTML = `
                    <div class="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-stone-100">
                        <div>
                            <h3 class="text-base font-black text-[#249444] tracking-wide uppercase">Centro de Comunicación</h3>
                            <p class="text-xs text-stone-500">Chat interno y pendientes de trabajar</p>
                        </div>
                        <button id="btn-refrescar-centro-sri" type="button" title="Actualizar chat"
                            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 hover:bg-emerald-50 border border-stone-200 hover:border-[#249444] text-[11px] font-bold text-stone-600 hover:text-[#249444] transition-all cursor-pointer">
                            ${svgRefrescar_(false)}
                            <span>Actualizar</span>
                        </button>
                    </div>

                    <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-stone-100 mb-4 text-xs font-bold uppercase tracking-wide">
                        <button id="tab-centro-chat" type="button"
                            class="py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                            <span>Chat</span>
                            <span id="badge-tab-chat" class="hidden px-1.5 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black leading-none"></span>
                        </button>
                        <button id="tab-centro-pendientes" type="button"
                            class="py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all">
                            <span>Pendientes</span>
                            <span id="badge-tab-pendientes" class="hidden px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black leading-none"></span>
                        </button>
                    </div>

                    <div id="sri-centro-cuerpo" class="flex-1 flex flex-col"></div>
                `;

                workspace.appendChild(centroCom);

                document.getElementById('tab-centro-chat')?.addEventListener('click', () => cambiarTabCentro('chat'));
                document.getElementById('tab-centro-pendientes')?.addEventListener('click', () => cambiarTabCentro('pendientes'));
                document.getElementById('btn-refrescar-centro-sri')?.addEventListener('click', refrescarManualCentro_);
            }
        }

        if (!document.getElementById('sri-asistente-flotante-root')) {
            const rootIA = document.createElement('div');
            rootIA.id = 'sri-asistente-flotante-root';
            rootIA.className = 'fixed bottom-6 right-6 z-[130] flex items-end gap-3 pointer-events-none';
            rootIA.innerHTML = `
                <div id="sri-burbuja-chat-popover"
                    class="hidden pointer-events-auto w-[330px] sm:w-[360px] h-[430px] bg-white rounded-2xl shadow-2xl border border-[#249444]/20 border-t-4 border-t-[#249444] flex flex-col overflow-hidden">
                </div>

                <div id="sri-asistente-popover"
                    class="hidden pointer-events-auto w-[340px] sm:w-[380px] h-[470px] bg-white rounded-2xl shadow-2xl border border-[#249444]/15 border-t-4 border-t-[#249444] flex flex-col overflow-hidden">
                    <div class="px-4 py-3 bg-white border-b border-stone-100 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shrink-0">
                                ${iconoGranitoAnimado_(26)}
                            </span>
                            <div class="min-w-0">
                                <p class="text-xs font-black uppercase tracking-wide text-stone-800 truncate">Granito INIFAP</p>
                                <p class="text-[10px] text-[#249444] font-semibold truncate">Compañero de pendientes • Siempre atento</p>
                            </div>
                        </div>
                        <button id="btn-cerrar-asistente-flotante" type="button" title="Minimizar"
                            class="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-base font-bold cursor-pointer">&times;</button>
                    </div>

                    <div id="sri-asistente-mensajes" class="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-stone-50/50"></div>

                    <form id="form-enviar-asistente-sri" class="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                        <input id="input-texto-asistente-sri" type="text" autocomplete="off"
                            placeholder="Escríbele a Granito una nota o pendiente..."
                            class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444]">
                        <button type="submit"
                            class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                            Enviar
                        </button>
                    </form>
                </div>

                <div class="relative flex items-end justify-end">
                    <div id="sri-aviso-conexion-detras"
                        class="opacity-0 scale-95 pointer-events-none transition-all duration-300 ease-out absolute right-0 bottom-1 z-10 max-w-[225px] bg-white border border-emerald-200 shadow-lg rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer hover:bg-emerald-50/40">
                    </div>

                    <div id="sri-columna-flotante-derecha"
                        class="relative z-20 flex flex-col items-end gap-2.5 pointer-events-auto transition-transform duration-300 ease-out"
                        style="transform: translateX(0px);">
                        <div id="sri-burbujas-chat-stack" class="flex flex-col items-center gap-2"></div>

                        <div class="flex items-center gap-2.5">
                            <div id="sri-asistente-hint"
                                class="hidden items-center gap-2 bg-white border border-emerald-300/90 shadow-lg rounded-full pl-3.5 pr-2 py-1.5 text-[11px] font-bold text-stone-700 transition-all">
                                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                <button id="btn-hint-abrir-ia" type="button" class="hover:text-[#249444] cursor-pointer">
                                    ¡Hola! Soy Granito INIFAP
                                </button>
                                <button id="btn-hint-cerrar-ia" type="button" title="Ocultar aviso"
                                    class="w-4 h-4 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center text-xs leading-none cursor-pointer">&times;</button>
                            </div>

                            <button id="btn-asistente-flotante" type="button" title="Granito INIFAP — Recordatorios y pendientes"
                                class="relative w-14 h-14 rounded-full bg-white hover:bg-emerald-50/70 border-2 border-[#249444]/60 shadow-xl flex items-center justify-center transition-all hover:scale-105 cursor-pointer">
                                <span class="absolute inset-0 rounded-full border-2 border-[#249444]/35 animate-ping pointer-events-none" style="animation-duration: 2.8s;"></span>
                                ${iconoGranitoAnimado_(34)}
                                <span id="badge-flotante-ia"
                                    class="hidden absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-amber-600 text-white text-[10px] font-black flex items-center justify-center shadow"></span>
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(rootIA);

            document.getElementById('btn-asistente-flotante')?.addEventListener('click', (e) => {
                e.stopPropagation();
                ocultarAvisoConexionAsistente_();
                alternarAsistenteFlotante();
            });
            document.getElementById('btn-hint-abrir-ia')?.addEventListener('click', (e) => {
                e.stopPropagation();
                abrirAsistenteFlotante();
            });
            document.getElementById('btn-hint-cerrar-ia')?.addEventListener('click', (e) => {
                e.stopPropagation();
                estado.hintAsistenteVisible = false;
                actualizarHintAsistente_();
            });
            document.getElementById('btn-cerrar-asistente-flotante')?.addEventListener('click', (e) => {
                e.stopPropagation();
                cerrarAsistenteFlotante();
            });
            document.getElementById('form-enviar-asistente-sri')?.addEventListener('submit', manejarEnvioAsistente_);

            actualizarHintAsistente_();
            programarOcultadoHint_(7000);
        }
    }

    function renderizarBurbujasFlotantes_() {
        const stack = document.getElementById('sri-burbujas-chat-stack');
        if (!stack) return;

        if (!estado.chatsAbiertos || estado.chatsAbiertos.length === 0) {
            stack.innerHTML = '';
            const pop = document.getElementById('sri-burbuja-chat-popover');
            if (pop) pop.classList.add('hidden');
            return;
        }

        stack.innerHTML = estado.chatsAbiertos.map(item => {
            const contactoLive = estado.contactos.find(c => String(c.empNum) === String(item.empNum));
            const noLeidos = contactoLive ? (Number(contactoLive.noLeidos) || 0) : 0;
            const tieneNoLeidos = noLeidos > 0;
            const iniciales = obtenerIniciales_(item.nombre, item.empNum);
            const esActiva = String(estado.burbujaActivaEmp) === String(item.empNum);

            const claseBorde = tieneNoLeidos
                ? 'border-2 border-[#249444] ring-4 ring-emerald-400/35 text-[#249444]'
                : (esActiva
                    ? 'border-2 border-[#249444] text-[#249444]'
                    : 'border border-stone-300 text-stone-700 hover:border-[#249444]');

            const haloVerde = tieneNoLeidos
                ? `<span class="absolute inset-0 rounded-full border-2 border-[#249444]/60 animate-ping pointer-events-none" style="animation-duration: 2.2s;"></span>`
                : '';

            const badgeVerde = tieneNoLeidos
                ? `<span class="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#249444] text-white text-[9px] font-black flex items-center justify-center shadow">${noLeidos > 99 ? '99+' : noLeidos}</span>`
                : '';

            return `
                <div class="relative group">
                    <button type="button" data-burbuja-abrir="${escapHtml_(item.empNum)}" title="${escapHtml_(item.nombre)}"
                        class="relative w-12 h-12 rounded-full bg-white shadow-lg flex items-center justify-center text-xs font-black tracking-tight transition-all hover:scale-105 cursor-pointer ${claseBorde}">
                        ${haloVerde}
                        <span>${escapHtml_(iniciales)}</span>
                        ${badgeVerde}
                    </button>
                    <button type="button" data-burbuja-cerrar="${escapHtml_(item.empNum)}" title="Cerrar burbuja"
                        class="hidden group-hover:flex absolute -top-1 -right-1 w-4 h-4 rounded-full bg-stone-700 hover:bg-rose-600 text-white text-[10px] font-bold items-center justify-center shadow cursor-pointer">
                        &times;
                    </button>
                </div>
            `;
        }).join('');

        stack.querySelectorAll('[data-burbuja-abrir]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                ocultarAvisoConexionAsistente_();
                const empId = btn.getAttribute('data-burbuja-abrir');
                if (String(estado.burbujaActivaEmp) === String(empId)) {
                    cerrarPopoverBurbuja_();
                } else {
                    abrirBurbujaChat_(empId);
                }
            });
        });

        stack.querySelectorAll('[data-burbuja-cerrar]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                cerrarBurbujaChat_(btn.getAttribute('data-burbuja-cerrar'));
            });
        });
    }

    async function abrirBurbujaChat_(empId) {
        const idStr = String(empId || '').trim();
        if (!idStr) return;

        estado.burbujaActivaEmp = idStr;
        estado.asistenteAbierto = false;
        document.getElementById('sri-asistente-popover')?.classList.add('hidden');
        actualizarHintAsistente_();
        renderizarBurbujasFlotantes_();

        const pop = document.getElementById('sri-burbuja-chat-popover');
        if (!pop) return;
        pop.classList.remove('hidden');

        const info = estado.contactos.find(c => String(c.empNum) === idStr)
            || estado.chatsAbiertos.find(c => String(c.empNum) === idStr)
            || { empNum: idStr, nombre: `Empleado ${idStr}`, estadoDia: 'DISPONIBLE', conectado: false };

        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'HUMANO',
            empDestino: idStr
        });
        estado.mensajesBurbuja = (res && res.success && Array.isArray(res.mensajes)) ? res.mensajes : [];
        renderizarPopoverBurbuja_(info);
        await sincronizarTodo_(false);
    }

    function cerrarPopoverBurbuja_() {
        estado.burbujaActivaEmp = null;
        estado.mensajesBurbuja = [];
        document.getElementById('sri-burbuja-chat-popover')?.classList.add('hidden');
        renderizarBurbujasFlotantes_();
    }

    function renderizarPopoverBurbuja_(contacto) {
        const pop = document.getElementById('sri-burbuja-chat-popover');
        if (!pop || !contacto) return;

        const est = infoEstado_(contacto.estadoDia);
        const burbujasHtml = (estado.mensajesBurbuja && estado.mensajesBurbuja.length > 0)
            ? estado.mensajesBurbuja.map(m => {
                const claseBurbuja = m.esMio
                    ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                    : 'mr-auto bg-white border border-stone-200 text-stone-800 rounded-2xl rounded-bl-xs';
                const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

                return `
                    <div class="max-w-[85%] px-3 py-2 shadow-2xs ${claseBurbuja}">
                        <p class="text-xs whitespace-pre-wrap break-words">${escapHtml_(m.texto)}</p>
                        <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                    </div>
                `;
            }).join('')
            : `<div class="text-center py-8 px-3 text-xs text-stone-400">Inicia la conversación con ${escapHtml_(contacto.nombre)}.</div>`;

        pop.innerHTML = `
            <div class="px-4 py-3 bg-white border-b border-stone-100 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-8 h-8 rounded-full bg-emerald-50 border border-[#249444]/30 text-[#249444] text-xs font-black flex items-center justify-center shrink-0">
                        ${escapHtml_(obtenerIniciales_(contacto.nombre, contacto.empNum))}
                    </span>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="w-2 h-2 rounded-full shrink-0 ${contacto.conectado ? est.dotClass : 'bg-stone-300'}"></span>
                            <p class="text-xs font-black text-stone-800 truncate">${escapHtml_(contacto.nombre)}</p>
                        </div>
                        <p class="text-[10px] text-stone-400 font-semibold truncate">${escapHtml_(contacto.conectado ? (contacto.detalleEstado || est.label) : 'Desconectado')}</p>
                    </div>
                </div>
                <button id="btn-minimizar-burbuja-chat" type="button" title="Minimizar"
                    class="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center text-base font-bold cursor-pointer">&minus;</button>
            </div>

            <div id="sri-burbuja-mensajes-lista" class="flex-1 overflow-y-auto p-3.5 space-y-2 bg-stone-50/50">
                ${burbujasHtml}
            </div>

            <form id="form-enviar-burbuja-sri" class="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                <input id="input-texto-burbuja-sri" type="text" autocomplete="off"
                    placeholder="Escribe un mensaje..."
                    class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444]">
                <button type="submit"
                    class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                    Enviar
                </button>
            </form>
        `;

        const lista = document.getElementById('sri-burbuja-mensajes-lista');
        if (lista) lista.scrollTop = lista.scrollHeight;

        document.getElementById('btn-minimizar-burbuja-chat')?.addEventListener('click', (e) => {
            e.stopPropagation();
            cerrarPopoverBurbuja_();
        });

        document.getElementById('form-enviar-burbuja-sri')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const inp = document.getElementById('input-texto-burbuja-sri');
            const txt = (inp?.value || '').trim();
            if (!txt || estado.enviandoBurbuja) return;

            estado.enviandoBurbuja = true;
            if (inp) inp.value = '';

            try {
                const res = await llamarAccion_('enviarMensajeChatSQL', {
                    canal: 'HUMANO',
                    empDestino: contacto.empNum,
                    texto: txt
                });
                if (res && res.success) {
                    await abrirBurbujaChat_(contacto.empNum);
                } else {
                    mostrarToastNotificacion_('Aviso', res?.message || 'No se pudo enviar el mensaje.');
                }
            } catch (e) {
                mostrarToastNotificacion_('Error', 'Error de comunicación al enviar.');
            } finally {
                estado.enviandoBurbuja = false;
            }
        });
    }

    function estilosTabsCentro_() {
        const btnChat = document.getElementById('tab-centro-chat');
        const btnPend = document.getElementById('tab-centro-pendientes');
        const esChat = estado.tabActiva === 'chat';

        if (btnChat) {
            btnChat.className = esChat
                ? 'py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all'
                : 'py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all';
        }
        if (btnPend) {
            btnPend.className = !esChat
                ? 'py-2 px-3 rounded-lg bg-white text-[#249444] shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all'
                : 'py-2 px-3 rounded-lg text-stone-600 hover:text-stone-800 flex items-center justify-center gap-1.5 cursor-pointer transition-all';
        }
        actualizarBadges_();
    }

    function renderizarCentro_() {
        const cuerpo = document.getElementById('sri-centro-cuerpo');
        if (!cuerpo) return;
        estilosTabsCentro_();

        if (estado.tabActiva === 'pendientes') {
            renderizarPendientesCentro_(cuerpo);
            return;
        }

        if (estado.contactoSeleccionado) {
            renderizarConversacionCentro_(cuerpo, estado.contactoSeleccionado);
            return;
        }

        renderizarContactosSeparados_(cuerpo);
    }

    function renderizarPendientesCentro_(cuerpo) {
        const itemsHtml = (estado.pendientes && estado.pendientes.length > 0)
            ? estado.pendientes.map(p => {
                const tachado = p.hecho ? 'line-through text-stone-400' : 'text-stone-800 font-medium';
                const cardClass = p.hecho
                    ? 'bg-stone-50/60 border-stone-200/60 opacity-75'
                    : 'bg-white border-stone-200/90 hover:border-[#249444]/60';

                return `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${cardClass}">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                            <input type="checkbox" data-pendiente-toggle="${escapHtml_(p.id)}" ${p.hecho ? 'checked' : ''}
                                class="w-4 h-4 rounded accent-[#249444] cursor-pointer shrink-0">
                            <span class="text-xs break-words ${tachado}">${escapHtml_(p.texto)}</span>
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

        const hayHechos = estado.pendientes.some(p => p.hecho);

        cuerpo.innerHTML = `
            <div class="flex-1 flex flex-col">
                <form id="form-agregar-pendiente-sri" class="flex items-center gap-2 mb-3">
                    <input id="input-nuevo-pendiente-sri" type="text" autocomplete="off" maxlength="160"
                        placeholder="Nuevo pendiente de trabajar..."
                        class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444]">
                    <button type="submit"
                        class="px-3 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Agregar
                    </button>
                </form>

                <div class="flex items-center justify-between mb-2 px-0.5">
                    <span class="text-[10px] font-black uppercase tracking-wider text-stone-500">Pendientes de trabajar</span>
                    ${hayHechos
                        ? `<button type="button" id="btn-limpiar-pendientes-hechos" class="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer">Limpiar hechos</button>`
                        : `<span class="text-[10px] text-stone-400">${estado.pendientes.filter(p => !p.hecho).length} abiertos</span>`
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
            agregarPendiente_(val);
        });

        cuerpo.querySelectorAll('[data-pendiente-toggle]').forEach(chk => {
            chk.addEventListener('change', () => {
                alternarPendiente_(chk.getAttribute('data-pendiente-toggle'));
            });
        });

        cuerpo.querySelectorAll('[data-pendiente-borrar]').forEach(btn => {
            btn.addEventListener('click', () => {
                eliminarPendiente_(btn.getAttribute('data-pendiente-borrar'));
            });
        });

        document.getElementById('btn-limpiar-pendientes-hechos')?.addEventListener('click', () => {
            limpiarPendientesCompletados_();
        });
    }

    function renderizarFilaActivo_(c) {
        const est = infoEstado_(c.estadoDia);
        const esOcupado = normalizarEstadoDia_(c.estadoDia) === 'OCUPADO';
        const badge = c.noLeidos > 0
            ? `<span class="px-2 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black">${c.noLeidos}</span>`
            : '';

        const detalleHtml = (esOcupado && c.detalleEstado)
            ? `<span class="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200/80 rounded-md px-1.5 py-0.5 truncate max-w-full inline-block mt-1">${escapHtml_(c.detalleEstado)}</span>`
            : '';

        const preview = c.ultimoMensaje
            ? `<p class="text-[11px] text-stone-500 truncate mt-0.5">${c.ultimoMio ? 'Tú: ' : ''}${escapHtml_(c.ultimoMensaje)}</p>`
            : `<p class="text-[11px] text-stone-400 italic mt-0.5">${escapHtml_(est.label)}</p>`;

        return `
            <button type="button" data-emp-chat="${escapHtml_(c.empNum)}"
                class="w-full text-left p-3 rounded-xl bg-stone-50/70 hover:bg-emerald-50/60 border border-stone-200/80 hover:border-[#249444] transition-all flex items-start justify-between gap-3 cursor-pointer">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ${est.dotClass}" title="${escapHtml_(est.label)}"></span>
                        <span class="text-xs font-bold text-stone-800 truncate">${escapHtml_(c.nombre)}</span>
                        <span class="text-[10px] font-semibold text-stone-400 shrink-0">#${escapHtml_(c.empNum)}</span>
                    </div>
                    ${detalleHtml}
                    ${preview}
                </div>
                <div class="shrink-0 mt-0.5">${badge}</div>
            </button>
        `;
    }

    function renderizarFilaDesconectado_(c) {
        const badge = c.noLeidos > 0
            ? `<span class="px-2 py-0.5 rounded-full bg-[#249444] text-white text-[10px] font-black">${c.noLeidos}</span>`
            : '';
        const preview = c.ultimoMensaje
            ? `<p class="text-[11px] text-stone-500 truncate mt-0.5">${c.ultimoMio ? 'Tú: ' : ''}${escapHtml_(c.ultimoMensaje)}</p>`
            : `<p class="text-[11px] text-stone-400 italic mt-0.5">Sin sesión hoy</p>`;

        return `
            <button type="button" data-emp-chat="${escapHtml_(c.empNum)}"
                class="w-full text-left p-2.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-200/70 hover:border-stone-300 transition-all flex items-center justify-between gap-3 cursor-pointer opacity-85">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                        <span class="w-2 h-2 rounded-full shrink-0 bg-stone-300" title="Desconectado"></span>
                        <span class="text-xs font-semibold text-stone-700 truncate">${escapHtml_(c.nombre)}</span>
                        <span class="text-[10px] text-stone-400 shrink-0">#${escapHtml_(c.empNum)}</span>
                    </div>
                    ${preview}
                </div>
                <div class="shrink-0">${badge}</div>
            </button>
        `;
    }

    function renderizarContactosSeparados_(cuerpo) {
        const miEstClave = normalizarEstadoDia_(estado.miEstado);
        const miEst = infoEstado_(miEstClave);
        const esMiOcupado = miEstClave === 'OCUPADO';

        const opcionesSelect = Object.keys(ESTADOS_DIA).map(k => {
            const sel = miEstClave === k ? 'selected' : '';
            return `<option value="${k}" ${sel}>${ESTADOS_DIA[k].label}</option>`;
        }).join('');

        const barraEstadoHtml = `
            <div class="mb-3.5 p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span id="sri-mi-estado-dot" class="w-2.5 h-2.5 rounded-full shrink-0 ${miEst.dotClass}"></span>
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
                <p id="sri-estado-feedback" class="hidden text-[10px] font-bold pt-0.5"></p>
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
            const val = normalizarEstadoDia_(e.target.value);
            const caja = document.getElementById('caja-detalle-ocupado');
            const inp = document.getElementById('input-detalle-ocupado');
            if (val === 'OCUPADO') {
                if (caja) {
                    caja.classList.remove('hidden');
                    caja.classList.add('flex');
                }
                const detActual = (inp?.value ?? estado.miDetalle ?? '').trim();
                guardarEstadoDia_('OCUPADO', detActual);
                if (inp) inp.focus();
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

        document.getElementById('input-detalle-ocupado')?.addEventListener('blur', (e) => {
            const detActual = String(e.target.value || '').trim();
            if (normalizarEstadoDia_(estado.miEstado) === 'OCUPADO' && detActual !== String(estado.miDetalle || '').trim()) {
                guardarEstadoDia_('OCUPADO', detActual);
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

    function renderizarConversacionCentro_(cuerpo, contacto) {
        const est = infoEstado_(contacto.estadoDia);
        const burbujasHtml = (estado.mensajesChat && estado.mensajesChat.length > 0)
            ? estado.mensajesChat.map(m => {
                const claseBurbuja = m.esMio
                    ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                    : 'mr-auto bg-stone-100 text-stone-800 rounded-2xl rounded-bl-xs';
                const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

                return `
                    <div class="max-w-[85%] px-3.5 py-2 ${claseBurbuja}">
                        <p class="text-xs whitespace-pre-wrap break-words">${escapHtml_(m.texto)}</p>
                        <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                    </div>
                `;
            }).join('')
            : `
                <div class="text-center py-8 px-4 text-xs text-stone-400">
                    Inicia una conversación directa con este compañero de tu regional.
                </div>
            `;

        const subEstado = contacto.conectado
            ? (contacto.detalleEstado ? `${est.label} • ${contacto.detalleEstado}` : est.label)
            : 'Desconectado (sin sesión hoy)';

        cuerpo.innerHTML = `
            <div class="flex-1 flex flex-col min-h-[320px]">
                <div class="pb-2.5 mb-3 border-b border-stone-100 flex items-center gap-2">
                    <button id="btn-volver-contactos-centro" type="button"
                        class="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-700 cursor-pointer">&larr;</button>
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${contacto.conectado ? est.dotClass : 'bg-stone-300'}"></span>
                            <p class="text-xs font-black text-stone-800 truncate">${escapHtml_(contacto.nombre || `Empleado ${contacto.empNum}`)}</p>
                        </div>
                        <p class="text-[10px] text-stone-400 font-semibold truncate">${escapHtml_(subEstado)}</p>
                    </div>
                </div>

                <div id="sri-centro-mensajes" class="flex-1 max-h-[230px] overflow-y-auto space-y-2 pr-1 mb-3">
                    ${burbujasHtml}
                </div>

                <form id="form-enviar-centro-sri" class="flex items-center gap-2 pt-2 border-t border-stone-100">
                    <input id="input-texto-centro-sri" type="text" autocomplete="off"
                        placeholder="Escribe un mensaje..."
                        class="flex-1 px-3 py-2 text-xs bg-stone-50 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#249444]">
                    <button type="submit"
                        class="px-3.5 py-2 text-xs font-bold uppercase text-white bg-[#249444] hover:bg-[#1e7a37] rounded-xl cursor-pointer shrink-0">
                        Enviar
                    </button>
                </form>
            </div>
        `;

        const listaEl = document.getElementById('sri-centro-mensajes');
        if (listaEl) listaEl.scrollTop = listaEl.scrollHeight;

        document.getElementById('btn-volver-contactos-centro')?.addEventListener('click', () => {
            estado.contactoSeleccionado = null;
            estado.mensajesChat = [];
            renderizarCentro_();
            sincronizarTodo_(false);
        });

        document.getElementById('form-enviar-centro-sri')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const inp = document.getElementById('input-texto-centro-sri');
            const txt = (inp?.value || '').trim();
            if (!txt || estado.enviandoChat) return;

            estado.enviandoChat = true;
            if (inp) inp.value = '';

            try {
                const res = await llamarAccion_('enviarMensajeChatSQL', {
                    canal: 'HUMANO',
                    empDestino: estado.contactoSeleccionado.empNum,
                    texto: txt
                });
                if (res && res.success) {
                    await cargarConversacionHumana_(estado.contactoSeleccionado.empNum);
                    renderizarCentro_();
                    await sincronizarTodo_(false);
                } else {
                    mostrarToastNotificacion_('Aviso', res?.message || 'No se pudo enviar el mensaje.');
                }
            } catch (e) {
                mostrarToastNotificacion_('Error', 'No hubo comunicación para enviar el mensaje.');
            } finally {
                estado.enviandoChat = false;
            }
        });
    }

    function renderizarAsistenteFlotante_() {
        const cont = document.getElementById('sri-asistente-mensajes');
        if (!cont) return;

        const abiertos = (estado.pendientes || []).filter(p => !p.hecho);
        const resumenPendientes = abiertos.length > 0
            ? `<div class="mt-2 pt-2 border-t border-emerald-200/80 text-[11px] font-semibold text-emerald-900">Tienes ${abiertos.length} pendiente${abiertos.length > 1 ? 's' : ''} abierto${abiertos.length > 1 ? 's' : ''}: "${escapHtml_(abiertos[0].texto)}".</div>`
            : `<div class="mt-2 pt-2 border-t border-emerald-200/80 text-[11px] font-semibold text-emerald-800">No tienes pendientes abiertos por ahora.</div>`;

        if (!estado.mensajesIA || estado.mensajesIA.length === 0) {
            cont.innerHTML = `
                <div class="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3.5 text-xs text-stone-700">
                    ¡Hola! Soy <strong>Granito INIFAP</strong>. Aquí te echo ojo con tus pendientes y anoto lo que me digas.
                    ${resumenPendientes}
                </div>
            `;
            return;
        }

        cont.innerHTML = estado.mensajesIA.map(m => {
            const claseBurbuja = m.esMio
                ? 'ml-auto bg-[#249444] text-white rounded-2xl rounded-br-xs'
                : 'mr-auto bg-emerald-50/90 border border-emerald-200/80 text-stone-800 rounded-2xl rounded-bl-xs';
            const claseHora = m.esMio ? 'text-emerald-100' : 'text-stone-400';

            return `
                <div class="max-w-[86%] px-3.5 py-2 shadow-2xs ${claseBurbuja}">
                    <p class="text-xs whitespace-pre-wrap break-words">${escapHtml_(m.texto)}</p>
                    <p class="text-[9px] mt-1 text-right ${claseHora}">${escapHtml_(formatearHoraCorta_(m.fecha))}</p>
                </div>
            `;
        }).join('');

        cont.scrollTop = cont.scrollHeight;
    }

    async function manejarEnvioAsistente_(ev) {
        ev.preventDefault();
        const inp = document.getElementById('input-texto-asistente-sri');
        const txt = (inp?.value || '').trim();
        if (!txt || estado.enviandoIA) return;

        estado.enviandoIA = true;
        if (inp) inp.value = '';

        try {
            const res = await llamarAccion_('enviarMensajeChatSQL', {
                canal: 'IA',
                texto: txt
            });
            if (res && res.success) {
                await cargarConversacionIA_();
                renderizarAsistenteFlotante_();
                await sincronizarTodo_(false);
            } else {
                mostrarToastNotificacion_('Granito INIFAP', res?.message || 'No se pudo enviar tu nota.');
            }
        } catch (e) {
            mostrarToastNotificacion_('Granito INIFAP', 'Error de comunicación con Granito.');
        } finally {
            estado.enviandoIA = false;
        }
    }

    async function cargarConversacionHumana_(empDestino) {
        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'HUMANO',
            empDestino: empDestino
        });
        estado.mensajesChat = (res && res.success && Array.isArray(res.mensajes)) ? res.mensajes : [];
    }

    async function cargarConversacionIA_() {
        const res = await llamarAccion_('obtenerConversacionChatSQL', {
            canal: 'IA'
        });
        estado.mensajesIA = (res && res.success && Array.isArray(res.mensajes)) ? res.mensajes : [];
    }

    async function abrirConversacionContacto_(contacto) {
        estado.contactoSeleccionado = contacto;
        registrarChatEnBurbujas_(contacto, false);
        await cargarConversacionHumana_(contacto.empNum);
        renderizarCentro_();
        await sincronizarTodo_(false);
    }

    async function cambiarTabCentro(tab) {
        estado.tabActiva = tab;
        if (tab === 'chat' && estado.contactoSeleccionado) {
            await cargarConversacionHumana_(estado.contactoSeleccionado.empNum);
        }
        renderizarCentro_();
        await sincronizarTodo_(false);
    }

    function mostrarCentroComunicacion(tab = 'chat') {
        montarLayoutPrincipal_();
        estado.tabActiva = tab;
        const centro = document.getElementById('sri-centro-comunicacion');
        if (centro) {
            centro.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            centro.classList.add('ring-2', 'ring-[#249444]/40');
            setTimeout(() => centro.classList.remove('ring-2', 'ring-[#249444]/40'), 900);
        }
        cambiarTabCentro(tab);
    }

    async function abrirAsistenteFlotante() {
        montarLayoutPrincipal_();
        const pop = document.getElementById('sri-asistente-popover');
        if (!pop) return;
        cerrarPopoverBurbuja_();
        estado.asistenteAbierto = true;
        estado.hintAsistenteVisible = false;
        actualizarHintAsistente_();
        pop.classList.remove('hidden');
        await cargarConversacionIA_();
        renderizarAsistenteFlotante_();
        await sincronizarTodo_(false);
    }

    function cerrarAsistenteFlotante() {
        const pop = document.getElementById('sri-asistente-popover');
        if (pop) pop.classList.add('hidden');
        estado.asistenteAbierto = false;
        actualizarHintAsistente_();
    }

    function alternarAsistenteFlotante() {
        if (estado.asistenteAbierto) {
            cerrarAsistenteFlotante();
        } else {
            abrirAsistenteFlotante();
        }
    }

    async function sincronizarTodo_(permitirToastNuevo = true) {
        if (estado.cargando) return;
        const payload = obtenerPayloadSesion_();
        if (!payload.usuario) return;

        estado.cargando = true;
        try {
            const res = await llamarAccion_('obtenerResumenChatYNotisSQL', {});
            if (!res || !res.success) return;

            const inputDetalleActivo = document.activeElement && document.activeElement.id === 'input-detalle-ocupado';
            if (!estado.cambiandoEstado && !estado.estadoPendienteCola && !inputDetalleActivo) {
                estado.miEstado = normalizarEstadoDia_(res.miEstado || 'DISPONIBLE');
                estado.miDetalle = estado.miEstado === 'OCUPADO' ? String(res.miDetalle || '').trim() : '';
                actualizarBarraMiEstadoVisual_();
            }

            estado.contactos = Array.isArray(res.contactos) ? res.contactos : [];
            estado.conectados = Array.isArray(res.conectados) ? res.conectados : [];
            estado.noConectados = Array.isArray(res.noConectados) ? res.noConectados : [];
            estado.notificaciones = Array.isArray(res.notificaciones) ? res.notificaciones : [];
            estado.contadores = res.contadores || { chat: 0, asistente: 0, notificaciones: 0 };

            sincronizarDatosBurbujasDesdeContactos_();

            estado.contactos.forEach(c => {
                if ((Number(c.noLeidos) || 0) > 0) {
                    registrarChatEnBurbujas_(c, false);
                }
            });

            const idsActivosAhora = estado.conectados.map(c => String(c.empNum)).sort().join(',');
            const cambioActivos = (estado.idsActivosPrevios !== null && estado.idsActivosPrevios !== idsActivosAhora);

            if (estado.idsActivosPrevios !== null && permitirToastNuevo) {
                const setPrevio = new Set(estado.idsActivosPrevios.split(',').filter(Boolean));
                const recienConectado = estado.conectados.find(c => !setPrevio.has(String(c.empNum)));
                if (recienConectado) {
                    mostrarAvisoConexionAsistente_(recienConectado);
                }
            }
            estado.idsActivosPrevios = idsActivosAhora;

            if ((Number(estado.contadores.asistente) || 0) > 0 && !estado.asistenteAbierto) {
                estado.hintAsistenteVisible = true;
                actualizarHintAsistente_();
                programarOcultadoHint_(8000);
            }

            const totalActual = Number(estado.contadores.notificaciones) || 0;
            if (permitirToastNuevo && estado.ultimoTotalNotis !== null && totalActual > estado.ultimoTotalNotis) {
                const reciente = estado.notificaciones.find(n => !n.leido) || estado.notificaciones[0];
                if (reciente) {
                    mostrarToastNotificacion_(
                        reciente.nombreEmisor || 'Nueva notificación',
                        reciente.texto || 'Tienes un aviso nuevo.',
                        () => {
                            if (reciente.canal === 'IA') {
                                abrirAsistenteFlotante();
                            } else {
                                abrirBurbujaChat_(reciente.empEmisor);
                            }
                        }
                    );
                }
            }
            estado.ultimoTotalNotis = totalActual;

            actualizarBadges_();
            renderizarBurbujasFlotantes_();

            if (estado.burbujaActivaEmp) {
                const rBurbuja = await llamarAccion_('obtenerConversacionChatSQL', {
                    canal: 'HUMANO',
                    empDestino: estado.burbujaActivaEmp
                });
                if (rBurbuja && rBurbuja.success && Array.isArray(rBurbuja.mensajes)) {
                    estado.mensajesBurbuja = rBurbuja.mensajes;
                    const infoB = estado.contactos.find(c => String(c.empNum) === String(estado.burbujaActivaEmp))
                        || estado.chatsAbiertos.find(c => String(c.empNum) === String(estado.burbujaActivaEmp));
                    if (infoB) renderizarPopoverBurbuja_(infoB);
                }
            }

            if (estado.esIndex) {
                if (!inputDetalleActivo && (cambioActivos || (estado.tabActiva === 'chat' && !estado.contactoSeleccionado))) {
                    renderizarCentro_();
                }
            }
        } catch (e) {
            // Silencioso en polling para no interrumpir la vista
        } finally {
            estado.cargando = false;
        }
    }

    function engancharLogoutPresencia_() {
        const originalLogout = window.logout;
        if (typeof originalLogout !== 'function' || originalLogout.__sriChatHooked) return;

        const wrapperLogout = async function (...args) {
            const payload = obtenerPayloadSesion_();
            try { sessionStorage.removeItem(STORAGE_CHATS_ABIERTOS); } catch (e) { }

            if (payload.usuario && typeof window.callAppsScript === 'function') {
                try {
                    await Promise.race([
                        window.callAppsScript('cerrarSesionChatSQL', {
                            empNum: payload.usuario,
                            empAutor: payload.usuario,
                            noEmpleadoSesion: payload.usuario,
                            usuario: payload.usuario
                        }),
                        new Promise(resolve => setTimeout(resolve, 1800))
                    ]);
                } catch (e) { }
            }

            return await originalLogout.apply(this, args);
        };

        wrapperLogout.__sriChatHooked = true;
        window.logout = wrapperLogout;
    }

    function iniciar_() {
        if (window.location.pathname.toLowerCase().includes('login.html')) return;
        engancharLogoutPresencia_();
        cargarChatsAbiertosStorage_();
        cargarPendientes_();
        montarLayoutPrincipal_();
        renderizarBurbujasFlotantes_();
        if (estado.esIndex) renderizarCentro_();
        renderizarAsistenteFlotante_();
        sincronizarTodo_(false);

        setTimeout(() => dispararRecordatorioGranito_(), 3500);

        if (estado.recordatorioGranitoTimer) clearInterval(estado.recordatorioGranitoTimer);
        estado.recordatorioGranitoTimer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                dispararRecordatorioGranito_();
            }
        }, 45000);

        if (estado.pollTimer) clearInterval(estado.pollTimer);
        estado.pollTimer = setInterval(() => {
            if (document.visibilityState === 'visible') {
                sincronizarTodo_(true);
            }
        }, POLL_INTERVAL_MS);

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                sincronizarTodo_(true);
            }
        });

        window.addEventListener('focus', () => {
            sincronizarTodo_(true);
        });
    }

    window.SriComunicacionPanel = {
        abrirChat: () => mostrarCentroComunicacion('chat'),
        abrirPendientes: () => mostrarCentroComunicacion('pendientes'),
        abrirNotificaciones: mostrarModalNotificaciones_,
        abrirAsistente: abrirAsistenteFlotante,
        cerrarAsistente: cerrarAsistenteFlotante,
        abrirBurbuja: abrirBurbujaChat_,
        recordarPendiente: dispararRecordatorioGranito_,
        probarAvisoConexion: (nombre = 'Compañero de prueba') => mostrarAvisoConexionAsistente_({ empNum: '0', nombre }),
        refrescar: refrescarManualCentro_
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar_);
    } else {
        iniciar_();
    }
})();