// ========================================================
// PANEL CENTRALIZADO DE NOTIFICACIONES DE ESCRITORIO Y AUDIO
// ========================================================
(function () {
    const NOTI_AUDIO_SRC = './SRI_Notis.mp3';
    const ICONO_LIMPIO = './IA_SRI.png';
    const COOLDOWN_AUDIO_MS = 900;
    const STORAGE_PREFIX = 'sri_notis_config_v1';

    let audioCtx_ = null;
    let audioElemento_ = null;
    let permisoSolicitado_ = false;
    let usuarioInteractuo_ = false;
    let ultimoSonidoTs_ = 0;
    let usuarioActualClave_ = 'default';

    const CONFIG_DEFAULT = {
        pantallaActiva: true,
        sonidoActivo: true,
        volumen: 80
    };

    let config_ = { ...CONFIG_DEFAULT };

    function detectarClaveUsuario_() {
        try {
            const candidatos = [
                localStorage.getItem('sri_usuario_id'),
                localStorage.getItem('sri_num_empleado'),
                sessionStorage.getItem('sri_usuario_id'),
                sessionStorage.getItem('sri_num_empleado')
            ];

            for (const val of candidatos) {
                if (val && String(val).trim()) {
                    return String(val).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
                }
            }

            const rawSesion = localStorage.getItem('sri_sesion') || localStorage.getItem('usuario') || sessionStorage.getItem('sri_sesion');
            if (rawSesion) {
                try {
                    const obj = JSON.parse(rawSesion);
                    const idObj = obj?.numEmpleado || obj?.empleadoId || obj?.idUsuario || obj?.usuario || obj?.nombre;
                    if (idObj && String(idObj).trim()) {
                        return String(idObj).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
                    }
                } catch (e) { }
            }

            const txtNombre = document.getElementById('user-display-name')?.textContent?.trim();
            if (txtNombre && txtNombre.toLowerCase() !== 'cargando usuario...') {
                return txtNombre.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
            }
        } catch (e) { }

        return 'default';
    }

    function obtenerStorageKey_(clave = usuarioActualClave_) {
        return `${STORAGE_PREFIX}_${clave}`;
    }

    function leerConfigDesdeStorage_(clave) {
        const base = { ...CONFIG_DEFAULT };
        try {
            const raw = localStorage.getItem(obtenerStorageKey_(clave));
            if (!raw) return base;
            const parsed = JSON.parse(raw);
            if (typeof parsed.pantallaActiva === 'boolean') base.pantallaActiva = parsed.pantallaActiva;
            if (typeof parsed.sonidoActivo === 'boolean') base.sonidoActivo = parsed.sonidoActivo;
            if (typeof parsed.volumen === 'number' && !Number.isNaN(parsed.volumen)) {
                base.volumen = Math.max(0, Math.min(100, Math.round(parsed.volumen)));
            }
        } catch (e) { }
        return base;
    }

    function cargarConfigUsuario_(forzarRecarga = false) {
        const nuevaClave = detectarClaveUsuario_();
        if (!forzarRecarga && nuevaClave === usuarioActualClave_) {
            return;
        }
        usuarioActualClave_ = nuevaClave;
        config_ = leerConfigDesdeStorage_(usuarioActualClave_);
        if (audioElemento_) {
            audioElemento_.volume = obtenerVolumenNormalizado_();
        }
        sincronizarModalControles_();
    }

    function guardarConfigUsuario_(nuevaConfig) {
        const clave = detectarClaveUsuario_();
        usuarioActualClave_ = clave;
        config_ = {
            pantallaActiva: Boolean(nuevaConfig.pantallaActiva),
            sonidoActivo: Boolean(nuevaConfig.sonidoActivo),
            volumen: Math.max(0, Math.min(100, Math.round(Number(nuevaConfig.volumen) || 0)))
        };
        try {
            localStorage.setItem(obtenerStorageKey_(clave), JSON.stringify(config_));
        } catch (e) { }
        if (audioElemento_) {
            audioElemento_.volume = obtenerVolumenNormalizado_();
        }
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
        cargarConfigUsuario_();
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

    async function reproducirConVolumen_(volumenForzado = null, omitirCooldown = false) {
        cargarConfigUsuario_();
        const activo = typeof volumenForzado === 'number' ? volumenForzado > 0 : (config_.sonidoActivo && config_.volumen > 0);
        if (!activo) return false;

        const ahora = Date.now();
        if (!omitirCooldown && ahora - ultimoSonidoTs_ < COOLDOWN_AUDIO_MS) return false;
        ultimoSonidoTs_ = ahora;

        const volNorm = typeof volumenForzado === 'number'
            ? Math.max(0, Math.min(1, volumenForzado / 100))
            : obtenerVolumenNormalizado_();

        try {
            marcarInteraccion_();
            if (!audioElemento_ && NOTI_AUDIO_SRC) {
                audioElemento_ = new Audio(NOTI_AUDIO_SRC);
                audioElemento_.preload = 'auto';
            }

            if (audioElemento_) {
                audioElemento_.pause();
                audioElemento_.volume = volNorm;
                audioElemento_.currentTime = 0;
                await audioElemento_.play();
                return true;
            }
        } catch (e) { }
        return false;
    }

    async function reproducirNoti_() {
        return reproducirConVolumen_(null, false);
    }

    async function reproducirDesconexion_() {
        cargarConfigUsuario_();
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
        cargarConfigUsuario_();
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

    function mostrarMensajeModal_(texto, esError = false) {
        const el = document.getElementById('mensaje-config-notificaciones');
        if (!el) return;
        el.textContent = texto;
        el.classList.remove('hidden', 'bg-red-50', 'text-red-700', 'border', 'border-red-200', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200');
        if (esError) {
            el.classList.add('bg-red-50', 'text-red-700', 'border', 'border-red-200');
        } else {
            el.classList.add('bg-emerald-50', 'text-emerald-700', 'border', 'border-emerald-200');
        }
    }

    function ocultarMensajeModal_() {
        const el = document.getElementById('mensaje-config-notificaciones');
        if (el) {
            el.textContent = '';
            el.classList.add('hidden');
        }
    }

    function sincronizarModalControles_() {
        const chkPantalla = document.getElementById('modal-chk-noti-pantalla');
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');
        const lblVolumen = document.getElementById('modal-lbl-noti-volumen');

        if (!chkPantalla || !chkSonido || !rngVolumen) return;

        const sonidoHabilitado = Boolean(chkSonido.checked);
        const volNum = Math.max(0, Math.min(100, Math.round(Number(rngVolumen.value) || 0)));

        rngVolumen.disabled = !sonidoHabilitado;
        if (lblVolumen) {
            lblVolumen.textContent = sonidoHabilitado ? `${volNum}%` : 'SILENCIO';
        }
    }

    function abrirModal_() {
        cargarConfigUsuario_();
        ocultarMensajeModal_();

        const dropdown = document.getElementById('dropdown-salir');
        if (dropdown) dropdown.classList.add('hidden');

        const chkPantalla = document.getElementById('modal-chk-noti-pantalla');
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');
        const modal = document.getElementById('modal-config-notificaciones');

        if (chkPantalla) chkPantalla.checked = Boolean(config_.pantallaActiva);
        if (chkSonido) chkSonido.checked = Boolean(config_.sonidoActivo);
        if (rngVolumen) rngVolumen.value = String(config_.volumen);

        sincronizarModalControles_();

        if (modal) {
            modal.style.display = 'flex';
        }
    }

    function cerrarModal_() {
        ocultarMensajeModal_();
        const modal = document.getElementById('modal-config-notificaciones');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    async function probarSonidoModal_() {
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');

        if (!chkSonido?.checked) {
            mostrarMensajeModal_('ACTIVA PRIMERO EL SONIDO DE NOTIFICACIÓN PARA PROBARLO.', true);
            return;
        }

        const vol = Math.max(0, Math.min(100, Math.round(Number(rngVolumen?.value) || 0)));
        if (vol <= 0) {
            mostrarMensajeModal_('SUBE EL VOLUMEN POR ENCIMA DE 0% PARA ESCUCHAR EL TONO.', true);
            return;
        }

        ocultarMensajeModal_();
        const ok = await reproducirConVolumen_(vol, true);
        if (!ok) {
            mostrarMensajeModal_('NO SE PUDO REPRODUCIR EL AUDIO EN ESTE MOMENTO.', true);
        }
    }

    function guardarDesdeModal_(event) {
        if (event) event.preventDefault();

        const chkPantalla = document.getElementById('modal-chk-noti-pantalla');
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');

        const pantallaActiva = Boolean(chkPantalla?.checked);
        const sonidoActivo = Boolean(chkSonido?.checked);
        const volumen = Math.max(0, Math.min(100, Math.round(Number(rngVolumen?.value) || 0)));

        if (pantallaActiva) {
            solicitarPermisoEscritorio_();
        }

        guardarConfigUsuario_({
            pantallaActiva,
            sonidoActivo,
            volumen
        });

        mostrarMensajeModal_('CONFIGURACIÓN GUARDADA. SE MANTENDRÁ HASTA QUE LA MODIFIQUES.', false);

        setTimeout(() => {
            cerrarModal_();
        }, 650);
    }

    document.addEventListener('DOMContentLoaded', () => {
        cargarConfigUsuario_();
        const obsTarget = document.getElementById('user-display-name');
        if (obsTarget && typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => {
                cargarConfigUsuario_();
            });
            observer.observe(obsTarget, { childList: true, characterData: true, subtree: true });
        }
    });

    document.addEventListener('pointerdown', () => {
        marcarInteraccion_();
        preparar_();
    }, { passive: true });

    document.addEventListener('keydown', () => {
        marcarInteraccion_();
        preparar_();
    }, { passive: true });

    window.SriNotisPanel = Object.assign(window.SriNotisPanel || {}, {
        preparar: preparar_,
        solicitarPermiso: solicitarPermisoEscritorio_,
        reproducirNoti: reproducirNoti_,
        reproducirDesconexion: reproducirDesconexion_,
        notificarEscritorio: notificarEscritorio_,
        abrirModal: abrirModal_,
        cerrarModal: cerrarModal_,
        sincronizarModalControles: sincronizarModalControles_,
        probarSonidoModal: probarSonidoModal_,
        guardarDesdeModal: guardarDesdeModal_,
        getConfig: () => {
            cargarConfigUsuario_();
            return { ...config_ };
        }
    });
})();
