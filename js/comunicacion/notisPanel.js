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
        getConfig: () => ({ ...config_ })
    };
})();