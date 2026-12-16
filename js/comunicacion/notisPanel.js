// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_LIMPIO = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 900;
    const STORAGE_KEY = 'sri_notis_config_v1';

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let usuarioInteractuo_ = false;
    let ultimoSonidoTs_ = 0;
    let avisosCampanita_ = [];

    let config_ = {
        pantallaActiva: true,
        sonidoActivo: true,
        volumen: 80
    };

    function cargarConfig_() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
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
            localStorage.setItem(STORAGE_KEY, JSON.stringify(config_));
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

    function posicionarDropdownCampanita_(panel, btn) {
        if (!panel || !btn) return;
        const rect = btn.getBoundingClientRect();
        const anchoPanel = Math.min(384, window.innerWidth - 16);
        const leftPos = Math.max(8, Math.min(window.innerWidth - anchoPanel - 8, rect.right - anchoPanel));
        panel.style.width = `${anchoPanel}px`;
        panel.style.left = `${leftPos}px`;
        panel.style.top = `${rect.bottom + 8}px`;
    }

    function renderizarDropdownCampanita_() {
        const btn = document.getElementById('btn-abrir-notis');
        if (!btn) return;

        let panel = document.getElementById('sri-dropdown-campanita');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'sri-dropdown-campanita';
            panel.className = 'hidden fixed z-[155] w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden';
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

        const itemsHtml = avisosCampanita_.length > 0
            ? avisosCampanita_.map((a) => `
                <button type="button" data-campanita-accion="${escapHtml_(a.accion || 'pendientes')}"
                    class="w-full text-left px-3.5 py-2.5 border-b border-stone-100 last:border-b-0 hover:bg-emerald-50/60 transition-colors cursor-pointer ${a.leido ? 'opacity-70' : 'bg-emerald-50/30'}">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-black uppercase text-stone-800 truncate">${escapHtml_(a.titulo || 'Norman')}</span>
                        <span class="text-[10px] text-stone-400 shrink-0">${escapHtml_(a.hora || '')}</span>
                    </div>
                    <p class="text-xs text-stone-700 mt-0.5 line-clamp-2 normal-case" style="text-transform:none;">${escapHtml_(a.texto)}</p>
                </button>
            `).join('')
            : `<div class="py-7 px-4 text-center text-xs text-stone-400">Sin notificaciones recientes.</div>`;

        panel.innerHTML = `
            <div class="px-4 py-3 bg-stone-50/80 border-b border-stone-200/80 flex items-center justify-between gap-2">
                <span class="text-[11px] font-black uppercase tracking-wider text-[#249444]">Notificaciones • Norman</span>
                <div class="flex items-center gap-2">
                    <button type="button" id="btn-campanita-marcar-leidos" class="text-[10px] font-bold text-[#249444] hover:underline cursor-pointer">Marcar leídos</button>
                    <button type="button" id="btn-campanita-abrir-config" class="text-[10px] font-bold text-stone-500 hover:text-stone-800 cursor-pointer">Config</button>
                </div>
            </div>
            <div class="max-h-72 overflow-y-auto">${itemsHtml}</div>
        `;

        posicionarDropdownCampanita_(panel, btn);
        panel.classList.remove('hidden');

        panel.querySelectorAll('[data-campanita-accion]').forEach((el) => {
            el.addEventListener('click', () => {
                const acc = el.getAttribute('data-campanita-accion') || 'pendientes';
                cerrarPanel_();
                if (acc === 'asistente') {
                    window.SriComunicacionPanel?.abrirAsistente?.();
                } else {
                    window.SriComunicacionPanel?.abrirPendientes?.();
                }
            });
        });

        document.getElementById('btn-campanita-marcar-leidos')?.addEventListener('click', (e) => {
            e.stopPropagation();
            avisosCampanita_ = avisosCampanita_.map((x) => ({ ...x, leido: true }));
            window.SriComunicacionPanel?.marcarLeidosNorman?.();
            renderizarDropdownCampanita_();
        });

        document.getElementById('btn-campanita-abrir-config')?.addEventListener('click', (e) => {
            e.stopPropagation();
            cerrarPanel_();
            if (window.SriNotisPanel && typeof window.SriNotisPanel.abrirModal === 'function') {
                window.SriNotisPanel.abrirModal();
            }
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
        avisosCampanita_ = Array.isArray(avisos) ? avisos : [];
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

    window.SriNotisPanel = {
        preparar: preparar_,
        solicitarPermiso: solicitarPermisoEscritorio_,
        reproducirNoti: reproducirNoti_,
        reproducirDesconexion: reproducirDesconexion_,
        notificarEscritorio: notificarEscritorio_,
        setPantallaActiva: setPantallaActiva_,
        setSonidoActivo: setSonidoActivo_,
        setVolumen: setVolumen_,
        sincronizarUI: sincronizarUI_,
        setAvisos: (lista = []) => {
            avisosCampanita_ = Array.isArray(lista) ? lista : [];
            const panel = document.getElementById('sri-dropdown-campanita');
            if (panel && !panel.classList.contains('hidden')) {
                renderizarDropdownCampanita_();
            }
        },
        alternarPanel: alternarPanel_,
        cerrarPanel: cerrarPanel_,
        getConfig: () => ({ ...config_ })
    };
})();