<<<<<<< HEAD
// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_FALLBACK = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 1400;

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let ultimoSonidoTs_ = 0;

    function obtenerAudioContext_() {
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

    async function reproducirSintetizadoFallback_() {
        try {
            const ctx = obtenerAudioContext_();
            if (!ctx) return;

            if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
            }

            const base = ctx.currentTime + 0.01;
            const notas = [
                { freq: 523.25, inicio: 0.00, duracion: 0.12, pico: 0.24 },
                { freq: 659.25, inicio: 0.08, duracion: 0.12, pico: 0.28 },
                { freq: 783.99, inicio: 0.16, duracion: 0.20, pico: 0.32 }
            ];

            notas.forEach((nota) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(nota.freq, base + nota.inicio);

                gain.gain.setValueAtTime(0.0001, base + nota.inicio);
                gain.gain.exponentialRampToValueAtTime(nota.pico, base + nota.inicio + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, base + nota.inicio + nota.duracion);

                osc.connect(gain);
                osc.connect(ctx.destination);

                osc.start(base + nota.inicio);
                osc.stop(base + nota.inicio + nota.duracion + 0.02);
            });
        } catch (e) { }
    }

    async function reproducirNoti_() {
        const ahora = Date.now();
        if (ahora - ultimoSonidoTs_ < 500) return;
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
        } catch (e) {
            await reproducirSintetizadoFallback_();
        }
    }

    async function reproducirDesconexion_() {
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
            const notas = [
                { freq: 493.88, inicio: 0.00, duracion: 0.16, pico: 0.20 },
                { freq: 369.99, inicio: 0.14, duracion: 0.22, pico: 0.16 }
            ];

            notas.forEach((nota) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(nota.freq, base + nota.inicio);

                gain.gain.setValueAtTime(0.0001, base + nota.inicio);
                gain.gain.exponentialRampToValueAtTime(nota.pico, base + nota.inicio + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, base + nota.inicio + nota.duracion);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(base + nota.inicio);
                osc.stop(base + nota.inicio + nota.duracion + 0.02);
            });
        } catch (e) { }
    }

    function notificarEscritorio_(titulo, cuerpo, { tag = 'sri-noti', onClick = null } = {}) {
        try {
            if (!('Notification' in window)) return;
            if (Notification.permission !== 'granted') return;

            const notif = new Notification(String(titulo || 'Sistema regional interno').trim(), {
                body: String(cuerpo || '').trim(),
                icon: ICONO_FALLBACK,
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

    document.addEventListener('pointerdown', preparar_, { passive: true });
    document.addEventListener('keydown', preparar_, { passive: true });

    window.SriNotisPanel = {
        preparar: preparar_,
        solicitarPermiso: solicitarPermisoEscritorio_,
        reproducirNoti: reproducirNoti_,
        reproducirDesconexion: reproducirDesconexion_,
        notificarEscritorio: notificarEscritorio_
    };
=======
// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_FALLBACK = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 1400;

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let ultimoSonidoTs_ = 0;

    function obtenerAudioContext_() {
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

    async function reproducirSintetizadoFallback_() {
        try {
            const ctx = obtenerAudioContext_();
            if (!ctx) return;

            if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
            }

            const base = ctx.currentTime + 0.01;
            const notas = [
                { freq: 523.25, inicio: 0.00, duracion: 0.12, pico: 0.24 },
                { freq: 659.25, inicio: 0.08, duracion: 0.12, pico: 0.28 },
                { freq: 783.99, inicio: 0.16, duracion: 0.20, pico: 0.32 }
            ];

            notas.forEach((nota) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(nota.freq, base + nota.inicio);

                gain.gain.setValueAtTime(0.0001, base + nota.inicio);
                gain.gain.exponentialRampToValueAtTime(nota.pico, base + nota.inicio + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, base + nota.inicio + nota.duracion);

                osc.connect(gain);
                osc.connect(ctx.destination);

                osc.start(base + nota.inicio);
                osc.stop(base + nota.inicio + nota.duracion + 0.02);
            });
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
            audioElemento_.volume = 0.85;
            audioElemento_.currentTime = 0;
            await audioElemento_.play();
        } catch (e) {
            await reproducirSintetizadoFallback_();
        }
    }

    async function reproducirDesconexion_() {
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
            const notas = [
                { freq: 493.88, inicio: 0.00, duracion: 0.16, pico: 0.20 },
                { freq: 369.99, inicio: 0.14, duracion: 0.22, pico: 0.16 }
            ];

            notas.forEach((nota) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(nota.freq, base + nota.inicio);

                gain.gain.setValueAtTime(0.0001, base + nota.inicio);
                gain.gain.exponentialRampToValueAtTime(nota.pico, base + nota.inicio + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, base + nota.inicio + nota.duracion);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(base + nota.inicio);
                osc.stop(base + nota.inicio + nota.duracion + 0.02);
            });
        } catch (e) { }
    }

    function notificarEscritorio_(titulo, cuerpo, { tag = 'sri-noti', onClick = null } = {}) {
        try {
            if (!('Notification' in window)) return;
            if (Notification.permission !== 'granted') return;

            const linkIcon = document.querySelector("link[rel*='icon']");
            const iconUrl = (linkIcon && linkIcon.href) || ICONO_FALLBACK;
            const notif = new Notification(String(titulo || 'Sistema regional interno').trim(), {
                body: String(cuerpo || '').trim(),
                icon: iconUrl,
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

    document.addEventListener('pointerdown', preparar_, { passive: true });
    document.addEventListener('keydown', preparar_, { passive: true });

    window.SriNotisPanel = {
        preparar: preparar_,
        solicitarPermiso: solicitarPermisoEscritorio_,
        reproducirNoti: reproducirNoti_,
        reproducirDesconexion: reproducirDesconexion_,
        notificarEscritorio: notificarEscritorio_
    };
>>>>>>> fceb9ecab633737accfe1596340334af08c648f7
})();