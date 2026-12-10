// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_LIMPIO = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 900;

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let usuarioInteractuo_ = false;
    let ultimoSonidoTs_ = 0;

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
            }
        } catch (e) { }
    }

    async function reproducirNoti_() {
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
            audioElemento_.volume = 1.0;
            audioElemento_.currentTime = 0;
            await audioElemento_.play();
        } catch (e) { }
    }

    async function reproducirDesconexion_() {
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

            const base = ctx.currentTime + 0.02;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, base);
            osc.frequency.exponentialRampToValueAtTime(340, base + 0.22);

            gain.gain.setValueAtTime(0.0001, base);
            gain.gain.exponentialRampToValueAtTime(0.14, base + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, base + 0.24);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(base);
            osc.stop(base + 0.25);
        } catch (e) { }
    }

    function notificarEscritorio_(titulo, cuerpo, { tag = 'sri-noti', onClick = null } = {}) {
        try {
            if (!('Notification' in window)) return;
            if (Notification.permission !== 'granted') return;

            const notif = new Notification(String(titulo || 'Sistema regional interno').trim(), {
                body: String(cuerpo || '').trim(),
                icon: ICONO_LIMPIO,
                tag,
                renotify: true,
                silent: false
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
        notificarEscritorio: notificarEscritorio_
    };
})();