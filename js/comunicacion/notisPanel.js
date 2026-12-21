// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_LIMPIO = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 900;
    const STORAGE_KEY = 'sri_notis_config_v1';
    const AVISOS_PREFIX = 'sri_avisos_norman_v1_';

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let usuarioInteractuo_ = false;
    let ultimoSonidoTs_ = 0;
    let avisosCampanita_ = [];
    const panelesSubmodulos_ = {};

    let config_ = {
        pantallaActiva: true,
        sonidoActivo: true,
        volumen: 80
    };

    function storageNs_() {
        return window.SriAislamiento || null;
    }

    function leerNs_(clave, fallbackLocal = false) {
        const A = storageNs_();
        if (A) return A.getItem(clave, { allowLegacyFallback: false });
        try { return fallbackLocal ? localStorage.getItem(clave) : null; } catch (_) { return null; }
    }

    function escribirNs_(clave, valor, fallbackLocal = false) {
        const A = storageNs_();
        if (A) {
            A.setItem(clave, valor);
            return;
        }
        try { if (fallbackLocal) localStorage.setItem(clave, String(valor ?? '')); } catch (_) { }
    }

    function registrarPanelSubmodulo_(clave, panel) {
        const k = String(clave || '').trim().toLowerCase();
        if (k && panel && typeof panel === 'object') {
            panelesSubmodulos_[k] = panel;
        }
    }

    function resolverPanelPorAviso_(aviso) {
        const acc = String(aviso?.accion || '').trim().toLowerCase();
        const texto = String(aviso?.texto || '');
        if (panelesSubmodulos_[acc]) return panelesSubmodulos_[acc];

        const registrado = Object.values(panelesSubmodulos_).find((p) => {
            try { return typeof p.esAviso === 'function' && p.esAviso(texto); } catch (_) { return false; }
        });
        if (registrado) return registrado;

        if (window.SriSoReuPanel && (acc === 'solicitud' || window.SriSoReuPanel.esAviso?.(texto))) {
            return window.SriSoReuPanel;
        }
        return null;
    }

    function cargarConfig_() {
        try {
            const raw = leerNs_(STORAGE_KEY, true);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (typeof parsed.pantallaActiva === 'boolean') config_.pantallaActiva = parsed.pantallaActiva;
            if (typeof parsed.sonidoActivo === 'boolean') config_.sonidoActivo = parsed.sonidoActivo;
            if (typeof parsed.volumen === 'number' && !Number.isNaN(parsed.volumen)) {
                config_.volumen = Math.max(0, Math.min(100, Math.round(parsed.volumen)));
            }
        } catch (e) { }
    }

    function guardarConfig_() {
        try {
            escribirNs_(STORAGE_KEY, JSON.stringify(config_), true);
        } catch (e) { }
    }

    function obtenerVolumenNormalizado_() {
        if (!config_.sonidoActivo) return 0;
        return Math.max(0, Math.min(1, config_.volumen / 100));
    }

    function marcarInteraccion_() {
        usuarioInteractuo_ = true;
    }

    function puedeUsarAudioCtx_() {
        return Boolean(usuarioInteractuo_ || navigator.userActivation?.hasBeenActive);
    }

    function obtenerAudioContext_() {
        if (!puedeUsarAudioCtx_()) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!audioCtx_ || audioCtx_.state === 'closed') {
            audioCtx_ = new AudioCtx();
        }
        return audioCtx_;
    }

    function solicitarPermisoEscritorio_() {
        try {
            if (!('Notification' in window)) return;
            if (Notification.permission === 'default' && !permisoSolicitado_) {
                permisoSolicitado_ = true;
                Notification.requestPermission().catch(() => {});
            }
        } catch (e) { }
    }

    function preparar_() {
        solicitarPermisoEscritorio_();
        try {
            const ctx = obtenerAudioContext_();
            if (ctx && ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
        } catch (e) { }

        try {
            if (!audioElemento_ && NOTI_AUDIO_SRC) {
                audioElemento_ = new Audio(NOTI_AUDIO_SRC);
                audioElemento_.preload = 'auto';
                audioElemento_.volume = obtenerVolumenNormalizado_();
            }
        } catch (e) { }
    }

    async function reproducirNoti_() {
        if (!config_.sonidoActivo || config_.volumen <= 0) return;

        const ahora = Date.now();
        if (ahora - ultimoSonidoTs_ < COOLDOWN_AUDIO_MS) return;
        ultimoSonidoTs_ = ahora;

        try {
            preparar_();
            if (!audioElemento_) {
                audioElemento_ = new Audio(NOTI_AUDIO_SRC);
                audioElemento_.preload = 'auto';
            }

            audioElemento_.pause();
            audioElemento_.volume = obtenerVolumenNormalizado_();
            audioElemento_.currentTime = 0;
            await audioElemento_.play();
        } catch (e) { }
    }

    async function reproducirDesconexion_() {
        if (!config_.sonidoActivo || config_.volumen <= 0) return;
        if (!puedeUsarAudioCtx_()) return;

        const ahora = Date.now();
        if (ahora - ultimoSonidoTs_ < COOLDOWN_AUDIO_MS) return;
        ultimoSonidoTs_ = ahora;

        try {
            if (audioElemento_) {
                audioElemento_.pause();
                audioElemento_.currentTime = 0;
            }

            const ctx = obtenerAudioContext_();
            if (!ctx) return;

            if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
            }

            const vol = obtenerVolumenNormalizado_();
            const picoGain = Math.max(0.001, 0.14 * vol);
            const base = ctx.currentTime + 0.02;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, base);
            osc.frequency.exponentialRampToValueAtTime(340, base + 0.22);

            gain.gain.setValueAtTime(0.0001, base);
            gain.gain.exponentialRampToValueAtTime(picoGain, base + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, base + 0.24);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(base);
            osc.stop(base + 0.25);
        } catch (e) { }
    }

    function notificarEscritorio_(titulo, cuerpo, { tag = 'sri-noti', onClick = null } = {}) {
        if (!config_.pantallaActiva) return;

        try {
            if (!('Notification' in window)) return;
            if (Notification.permission !== 'granted') return;

            const notif = new Notification(String(titulo || 'Sistema regional interno').trim(), {
                body: String(cuerpo || '').trim(),
                icon: ICONO_LIMPIO,
                tag,
                renotify: true,
                silent: !config_.sonidoActivo || config_.volumen <= 0
            });

            if (typeof onClick === 'function') {
                notif.onclick = () => {
                    try {
                        window.focus();
                    } catch (e) { }
                    onClick();
                    notif.close();
                };
            }
        } catch (e) { }
    }

    function escapHtml_(val) {
        return String(val ?? '')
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

    function extraerFolioSubmodulo_(texto) {
        const panel = resolverPanelPorAviso_({ texto });
        if (panel && typeof panel.extraerFolio === 'function') {
            return panel.extraerFolio(texto);
        }
        const match = String(texto || '').match(/#(\d+)/);
        return match ? match[1] : '';
    }

    function despacharAccionSubmodulo_(aviso) {
        const folio = String(aviso?.folio || extraerFolioSubmodulo_(aviso?.texto || '') || '').trim();
        cerrarPanel_();

        const panel = resolverPanelPorAviso_(aviso);
        if (panel && typeof panel.irA === 'function') {
            panel.irA(folio || aviso?.texto || '');
            return true;
        }
        if (panel && typeof panel.irASolicitud === 'function') {
            panel.irASolicitud(folio || aviso?.texto || '');
            return true;
        }
        return false;
    }

    function obtenerClaveStorageAvisos_() {
        try {
            const emp = leerNs_('session_noEmp', true) || localStorage.getItem('usuario_sesion');
            if (emp && String(emp).trim()) return AVISOS_PREFIX + String(emp).trim();
            const keys = Object.keys(localStorage).filter(k => k.startsWith(AVISOS_PREFIX));
            return keys[0] || (AVISOS_PREFIX + 'general');
        } catch (e) {
            return AVISOS_PREFIX + 'general';
        }
    }

    function persistirAvisosLocal_(lista) {
        try {
            escribirNs_(obtenerClaveStorageAvisos_(), JSON.stringify(lista.slice(0, 30)), true);
        } catch (e) { }
        const badge = document.getElementById('badge-btn-notis');
        if (badge) {
            const noLeidos = lista.filter(a => !a.leido).length;
            if (noLeidos > 0) {
                badge.textContent = noLeidos > 99 ? '99+' : String(noLeidos);
                badge.classList.remove('hidden');
            } else {
                badge.textContent = '';
                badge.classList.add('hidden');
            }
        }
    }

    function obtenerListaNotisActiva_() {
        if (Array.isArray(avisosCampanita_) && avisosCampanita_.length > 0) {
            return avisosCampanita_;
        }
        try {
            const raw = leerNs_(obtenerClaveStorageAvisos_(), true);
            const arr = raw ? JSON.parse(raw) : [];
            if (Array.isArray(arr) && arr.length > 0) {
                avisosCampanita_ = arr.map(a => ({
                    ...a,
                    hora: a.hora || formatearHoraCorta_(a.fecha)
                }));
                return avisosCampanita_;
            }
        } catch (e) { }
        return [];
    }

    function marcarLeidoPorFolioOTexto_(folio = '', texto = '') {
        const folioLimpio = String(folio || extraerFolioSubmodulo_(texto) || '').trim();
        const textoLimpio = String(texto || '').trim();
        if (!folioLimpio && !textoLimpio) return;

        let cambio = false;
        avisosCampanita_ = (avisosCampanita_ || []).map((a) => {
            const folioA = String(a?.folio || extraerFolioSubmodulo_(a?.texto || '') || '').trim();
            const coincideFolio = folioLimpio && folioA && folioA === folioLimpio;
            const coincideTexto = textoLimpio && String(a?.texto || '').trim() === textoLimpio;
            if ((coincideFolio || coincideTexto) && !a.leido) {
                cambio = true;
                return { ...a, leido: true };
            }
            return a;
        });

        if (cambio) {
            persistirAvisosLocal_(avisosCampanita_);
            const panel = document.getElementById('sri-dropdown-campanita');
            if (panel && !panel.classList.contains('hidden')) {
                renderizarDropdownCampanita_();
            }
        }
    }

    function posicionarDropdownCampanita_(panel, btn) {
        if (!panel || !btn) return;
        const ancla = document.getElementById('btn-menu-salir') || btn;
        const rectAncla = ancla.getBoundingClientRect();
        const rectBtn = btn.getBoundingClientRect();
        const anchoPanel = Math.min(350, window.innerWidth - 16);
        const rightEdge = Math.max(rectAncla.right, rectBtn.right);
        const leftPos = Math.max(8, Math.min(window.innerWidth - anchoPanel - 8, rightEdge - anchoPanel));
        const topPos = Math.max(rectAncla.bottom, rectBtn.bottom) + 8;

        panel.style.width = `${anchoPanel}px`;
        panel.style.left = `${leftPos}px`;
        panel.style.top = `${topPos}px`;
    }

    function renderizarDropdownCampanita_() {
        const btn = document.getElementById('btn-abrir-notis');
        if (!btn) return;

        let panel = document.getElementById('sri-dropdown-campanita');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'sri-dropdown-campanita';
            panel.className = 'hidden fixed z-[155] w-80 sm:w-[350px] bg-white rounded-2xl shadow-lg border border-stone-200 overflow-hidden';
            document.body.appendChild(panel);

            document.addEventListener('click', (e) => {
                if (panel.classList.contains('hidden')) return;
                if (!panel.contains(e.target) && !e.target.closest('#btn-abrir-notis')) {
                    cerrarPanel_();
                }
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !panel.classList.contains('hidden')) {
                    cerrarPanel_();
                }
            });

            window.addEventListener('resize', () => {
                if (!panel.classList.contains('hidden')) {
                    posicionarDropdownCampanita_(panel, document.getElementById('btn-abrir-notis'));
                }
            });
        }

        const lista = obtenerListaNotisActiva_();
        const noLeidas = lista.filter(a => !a.leido).length;

        const itemsHtml = lista.length > 0
            ? lista.map((a, idx) => {
                const horaTxt = a.hora || formatearHoraCorta_(a.fecha);
                const puntoEstado = a.leido
                    ? '<span class="w-2 h-2 rounded-full bg-stone-300 shrink-0"></span>'
                    : '<span class="w-2 h-2 rounded-full bg-[#249444] shrink-0"></span>';
                const folioAviso = a.folio || extraerFolioSubmodulo_(a.texto);
                const etiquetaIr = folioAviso
                    ? `<span class="inline-block mt-1.5 ml-4 text-[10px] font-bold text-[#249444] hover:underline">Ir a solicitud #${escapHtml_(folioAviso)} &rarr;</span>`
                    : '';

                return `
                    <div class="flex items-start justify-between gap-2 px-4 py-2.5 border-b border-stone-100 last:border-b-0 hover:bg-emerald-50/60 transition-colors ${a.leido ? 'bg-white opacity-80' : 'bg-emerald-50/35'}">
                        <button type="button" data-campanita-idx="${idx}" data-campanita-accion="${escapHtml_(a.accion || 'solicitud')}"
                            class="flex-1 min-w-0 text-left cursor-pointer">
                            <div class="flex items-center justify-between gap-2">
                                <div class="flex items-center gap-2 min-w-0">
                                    ${puntoEstado}
                                    <span class="text-[11px] font-bold text-stone-800 truncate">${escapHtml_(a.titulo || 'Norman')}</span>
                                </div>
                                <span class="text-[10px] text-stone-400 shrink-0">${escapHtml_(horaTxt)}</span>
                            </div>
                            <p class="text-xs text-stone-700 mt-1 pl-4 leading-snug normal-case" style="text-transform:none;">${escapHtml_(a.texto)}</p>
                            ${etiquetaIr}
                        </button>
                        <button type="button" data-campanita-eliminar-idx="${idx}" data-campanita-eliminar-id="${escapHtml_(a.id || '')}"
                            title="Eliminar notificación"
                            class="w-6 h-6 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center text-sm font-bold leading-none cursor-pointer shrink-0">&times;</button>
                    </div>
                `;
            }).join('')
            : `<div class="py-6 px-4 text-center text-xs text-stone-400">Sin notificaciones por ahora.</div>`;

        panel.innerHTML = `
            <div class="px-4 py-2.5 bg-stone-50/80 border-b border-stone-200/80 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="text-[11px] font-bold text-stone-700">Notificaciones</span>
                    <span class="px-1.5 py-0.5 rounded-full text-[10px] font-black ${noLeidas > 0 ? 'bg-[#249444] text-white' : 'bg-stone-200 text-stone-600'}">${noLeidas}</span>
                </div>
                <div class="flex items-center gap-3">
                    <button type="button" id="btn-campanita-marcar-leidos" class="text-[11px] font-semibold text-[#249444] hover:underline cursor-pointer">Marcar leídos</button>
                    <button type="button" id="btn-campanita-eliminar-todas" class="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer">Eliminar todas</button>
                </div>
            </div>
            <div class="max-h-72 overflow-y-auto">${itemsHtml}</div>
        `;

        posicionarDropdownCampanita_(panel, btn);
        panel.classList.remove('hidden');

        panel.querySelectorAll('[data-campanita-accion]').forEach((el) => {
            el.addEventListener('click', async () => {
                const idx = Number(el.getAttribute('data-campanita-idx'));
                const avisoSeleccionado = (!Number.isNaN(idx) && avisosCampanita_[idx]) ? avisosCampanita_[idx] : null;
                if (avisoSeleccionado) {
                    avisoSeleccionado.leido = true;
                    persistirAvisosLocal_(avisosCampanita_);
                }
                const acc = el.getAttribute('data-campanita-accion') || 'solicitud';
                cerrarPanel_();

                if (despacharAccionSubmodulo_(avisoSeleccionado)) {
                    return;
                }
                if (acc === 'pendientes') {
                    window.SriComunicacionPanel?.abrirPendientes?.();
                }
                await window.SriComunicacionPanel?.abrirAsistente?.();
            });
        });

        panel.querySelectorAll('[data-campanita-eliminar-idx]').forEach((btnDel) => {
            btnDel.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = Number(btnDel.getAttribute('data-campanita-eliminar-idx'));
                const id = btnDel.getAttribute('data-campanita-eliminar-id');
                if (!Number.isNaN(idx)) {
                    avisosCampanita_ = avisosCampanita_.filter((_, i) => i !== idx);
                }
                persistirAvisosLocal_(avisosCampanita_);
                if (typeof window.SriComunicacionPanel?.eliminarAvisoNorman === 'function') {
                    window.SriComunicacionPanel.eliminarAvisoNorman(id || idx);
                }
                renderizarDropdownCampanita_();
            });
        });

        document.getElementById('btn-campanita-marcar-leidos')?.addEventListener('click', (e) => {
            e.stopPropagation();
            avisosCampanita_ = avisosCampanita_.map((x) => ({ ...x, leido: true }));
            persistirAvisosLocal_(avisosCampanita_);
            window.SriComunicacionPanel?.marcarLeidosNorman?.();
            renderizarDropdownCampanita_();
        });

        document.getElementById('btn-campanita-eliminar-todas')?.addEventListener('click', (e) => {
            e.stopPropagation();
            avisosCampanita_ = [];
            persistirAvisosLocal_(avisosCampanita_);
            if (typeof window.SriComunicacionPanel?.limpiarAvisosNorman === 'function') {
                window.SriComunicacionPanel.limpiarAvisosNorman();
            }
            renderizarDropdownCampanita_();
        });
    }

    function cerrarPanel_() {
        const panel = document.getElementById('sri-dropdown-campanita');
        if (panel) panel.classList.add('hidden');
    }

    function alternarPanel_(avisos = []) {
        const panel = document.getElementById('sri-dropdown-campanita');
        const dropdownSalir = document.getElementById('dropdown-salir');
        if (dropdownSalir) dropdownSalir.classList.add('hidden');

        if (panel && !panel.classList.contains('hidden')) {
            cerrarPanel_();
            return;
        }
        if (Array.isArray(avisos) && avisos.length > 0) {
            avisosCampanita_ = avisos;
        }
        renderizarDropdownCampanita_();
    }

    function setPantallaActiva_(activa) {
        config_.pantallaActiva = Boolean(activa);
        if (config_.pantallaActiva) {
            solicitarPermisoEscritorio_();
        }
        guardarConfig_();
        sincronizarUI_();
    }

    function setSonidoActivo_(activo) {
        config_.sonidoActivo = Boolean(activo);
        if (audioElemento_) {
            audioElemento_.volume = obtenerVolumenNormalizado_();
        }
        guardarConfig_();
        sincronizarUI_();
    }

    function setVolumen_(valor) {
        const num = Number(valor);
        if (Number.isNaN(num)) return;
        config_.volumen = Math.max(0, Math.min(100, Math.round(num)));
        if (config_.volumen > 0 && !config_.sonidoActivo) {
            config_.sonidoActivo = true;
        }
        if (audioElemento_) {
            audioElemento_.volume = obtenerVolumenNormalizado_();
        }
        guardarConfig_();
        sincronizarUI_();
    }

    function sincronizarUI_() {
        const chkPantalla = document.getElementById('chk-noti-pantalla');
        const chkSonido = document.getElementById('chk-noti-sonido');
        const rngVolumen = document.getElementById('rng-noti-volumen');
        const lblVolumen = document.getElementById('lbl-noti-volumen');

        if (chkPantalla) chkPantalla.checked = config_.pantallaActiva;
        if (chkSonido) chkSonido.checked = config_.sonidoActivo;
        if (rngVolumen) {
            rngVolumen.value = String(config_.volumen);
            rngVolumen.disabled = !config_.sonidoActivo;
        }
        if (lblVolumen) {
            lblVolumen.textContent = config_.sonidoActivo ? `${config_.volumen}%` : 'SILENCIO';
        }
    }

    cargarConfig_();

    document.addEventListener('DOMContentLoaded', sincronizarUI_);

    document.addEventListener('pointerdown', () => {
        marcarInteraccion_();
        preparar_();
    }, { passive: true });

    document.addEventListener('keydown', () => {
        marcarInteraccion_();
        preparar_();
    }, { passive: true });

    window.SriNotisPanel = Object.assign(window.SriNotisPanel || {}, {
        registrarPanelSubmodulo: registrarPanelSubmodulo_,
        preparar: preparar_,
        solicitarPermiso: solicitarPermisoEscritorio_,
        reproducirNoti: reproducirNoti_,
        reproducirDesconexion: reproducirDesconexion_,
        notificarEscritorio: notificarEscritorio_,
        setPantallaActiva: setPantallaActiva_,
        setSonidoActivo: setSonidoActivo_,
        setVolumen: setVolumen_,
        sincronizarUI: sincronizarUI_,
        marcarLeidoPorFolioOTexto: marcarLeidoPorFolioOTexto_,
        setAvisos: (lista = []) => {
            avisosCampanita_ = Array.isArray(lista) ? lista : [];
            persistirAvisosLocal_(avisosCampanita_);
            const panel = document.getElementById('sri-dropdown-campanita');
            if (panel && !panel.classList.contains('hidden')) {
                renderizarDropdownCampanita_();
            }
        },
        alternarPanel: alternarPanel_,
        cerrarPanel: cerrarPanel_,
        getConfig: () => ({ ...config_ })
    });
})();