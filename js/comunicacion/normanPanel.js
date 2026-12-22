(function () {
    function mostrarMensajeModal_(texto, esError = false) {
        const el = document.getElementById('mensaje-config-notificaciones');
        if (!el) return;
        el.textContent = texto;
        el.className = esError
            ? 'mt-3 px-3 py-2 rounded-lg text-xs font-bold bg-red-50 text-red-700 border border-red-200'
            : 'mt-3 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
    }

    function ocultarMensajeModal_() {
        const el = document.getElementById('mensaje-config-notificaciones');
        if (!el) return;
        el.textContent = '';
        el.className = 'hidden';
    }

    function sincronizarModalControles_() {
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');
        const lblVolumen = document.getElementById('modal-lbl-noti-volumen');
        if (!chkSonido || !rngVolumen) return;

        const sonidoHabilitado = Boolean(chkSonido.checked);
        const volNum = Math.max(0, Math.min(100, Math.round(Number(rngVolumen.value) || 0)));
        rngVolumen.disabled = !sonidoHabilitado;
        if (lblVolumen) lblVolumen.textContent = sonidoHabilitado ? `${volNum}%` : 'SILENCIO';
    }

    function abrirModal_() {
        const np = window.SriNotisPanel || {};
        np.recargarConfigUsuario?.();
        const cfg = typeof np.getConfig === 'function'
            ? np.getConfig()
            : { pantallaActiva: true, sonidoActivo: true, volumen: 80 };

        ocultarMensajeModal_();
        document.getElementById('dropdown-salir')?.classList.add('hidden');

        const chkPantalla = document.getElementById('modal-chk-noti-pantalla');
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');
        const modal = document.getElementById('modal-config-notificaciones');

        if (chkPantalla) chkPantalla.checked = Boolean(cfg.pantallaActiva);
        if (chkSonido) chkSonido.checked = Boolean(cfg.sonidoActivo);
        if (rngVolumen) rngVolumen.value = String(cfg.volumen ?? 80);

        sincronizarModalControles_();
        if (modal) modal.style.display = 'flex';
    }

    function cerrarModal_() {
        ocultarMensajeModal_();
        const modal = document.getElementById('modal-config-notificaciones');
        if (modal) modal.style.display = 'none';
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
        const ok = await window.SriNotisPanel?.reproducirConVolumen?.(vol, true);
        if (!ok) mostrarMensajeModal_('NO SE PUDO REPRODUCIR EL AUDIO EN ESTE MOMENTO.', true);
    }

    function guardarDesdeModal_(event) {
        if (event) event.preventDefault();
        const chkPantalla = document.getElementById('modal-chk-noti-pantalla');
        const chkSonido = document.getElementById('modal-chk-noti-sonido');
        const rngVolumen = document.getElementById('modal-rng-noti-volumen');

        const pantallaActiva = Boolean(chkPantalla?.checked);
        const sonidoActivo = Boolean(chkSonido?.checked);
        const volumen = Math.max(0, Math.min(100, Math.round(Number(rngVolumen?.value) || 0)));

        if (pantallaActiva) window.SriNotisPanel?.solicitarPermiso?.();
        window.SriNotisPanel?.guardarConfigUsuario?.({ pantallaActiva, sonidoActivo, volumen });

        mostrarMensajeModal_('CONFIGURACIÓN GUARDADA. SE MANTENDRÁ HASTA QUE LA MODIFIQUES.', false);
        setTimeout(() => cerrarModal_(), 650);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const obsTarget = document.getElementById('user-display-name');
        if (obsTarget && typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => {
                window.SriNotisPanel?.recargarConfigUsuario?.();
            });
            observer.observe(obsTarget, { childList: true, characterData: true, subtree: true });
        }
    });

    window.SriNotisPanel = Object.assign(window.SriNotisPanel || {}, {
        abrirModal: abrirModal_,
        cerrarModal: cerrarModal_,
        sincronizarModalControles: sincronizarModalControles_,
        probarSonidoModal: probarSonidoModal_,
        guardarDesdeModal: guardarDesdeModal_
    });
})();