// ========================================================
// MÓDULO DE AUTENTICACIÓN - SISTEMA INIFAP
// ========================================================
const CLAVE_PERMISOS_SESION = 'sri_permisos_usuario';

function extraerMapaPermisos(fuente) {
    if (!fuente || typeof fuente !== 'object' || Array.isArray(fuente)) return null;
    if (fuente.success === false) return null;

    if (fuente.permisos && typeof fuente.permisos === 'object' && !Array.isArray(fuente.permisos)) {
        return fuente.permisos;
    }
    if (fuente.permisosMap && typeof fuente.permisosMap === 'object' && !Array.isArray(fuente.permisosMap)) {
        return fuente.permisosMap;
    }
    if (fuente.usuario && typeof fuente.usuario === 'object') {
        if (fuente.usuario.permisos && typeof fuente.usuario.permisos === 'object') return fuente.usuario.permisos;
        if (fuente.usuario.permisosMap && typeof fuente.usuario.permisosMap === 'object') return fuente.usuario.permisosMap;
    }

    const claves = Object.keys(fuente).filter(k => k !== 'success' && k !== 'message' && k !== 'error');
    if (claves.length > 0 && claves.every(k => typeof fuente[k] === 'object' && fuente[k] !== null)) {
        const soloDeptos = {};
        claves.forEach(k => { soloDeptos[k] = fuente[k]; });
        return soloDeptos;
    }

    return null;
}

function guardarPermisosEnSesion(mapaPermisos) {
    const mapaLimpio = (mapaPermisos && typeof mapaPermisos === 'object' && !Array.isArray(mapaPermisos) && mapaPermisos.success !== false)
        ? mapaPermisos
        : {};

    window.permisosUsuario = mapaLimpio;
    window.permisosMapUsuario = mapaLimpio;

    try {
        sessionStorage.setItem(CLAVE_PERMISOS_SESION, JSON.stringify(mapaLimpio));
        localStorage.setItem(CLAVE_PERMISOS_SESION, JSON.stringify(mapaLimpio));
    } catch (e) {
        console.warn("No se pudieron persistir los permisos en storage:", e);
    }

    if (window.AppPermisos && typeof window.AppPermisos.guardar === 'function') {
        window.AppPermisos.guardar(mapaLimpio);
    }
}

function limpiarPermisosEnSesion() {
    window.permisosUsuario = {};
    window.permisosMapUsuario = {};

    try {
        sessionStorage.removeItem(CLAVE_PERMISOS_SESION);
        localStorage.removeItem(CLAVE_PERMISOS_SESION);
    } catch (e) { }

    if (window.AppPermisos && typeof window.AppPermisos.limpiar === 'function') {
        window.AppPermisos.limpiar();
    }
}

async function obtenerPermisosPostLogin(respuestaLogin, identificadorUsuario, noEmp) {
    const directo = extraerMapaPermisos(respuestaLogin);
    if (directo && Object.keys(directo).length > 0) {
        return directo;
    }

    const numEmpLimpio = String(noEmp || identificadorUsuario || '').trim();
    if (!numEmpLimpio || typeof window.callAppsScript !== 'function') {
        return {};
    }

    try {
        const respMatriz = await window.callAppsScript('obtenerMatrizSisPermisos', {
            numEmp: numEmpLimpio
        });
        const mapaMatriz = extraerMapaPermisos(respMatriz);
        if (mapaMatriz && Object.keys(mapaMatriz).length > 0) {
            return mapaMatriz;
        }
    } catch (err) {
        console.warn("No se pudieron cargar permisos con obtenerMatrizSisPermisos:", err);
    }

    try {
        const respColab = await window.callAppsScript('obtenerPermisosColaboradorSQL', {
            usuario: numEmpLimpio,
            numEmp: numEmpLimpio,
            SRIEmpNum: numEmpLimpio
        });
        const mapaColab = extraerMapaPermisos(respColab);
        if (mapaColab && Object.keys(mapaColab).length > 0) {
            return mapaColab;
        }
    } catch (err2) {
        console.warn("Respaldo obtenerPermisosColaboradorSQL omitido:", err2);
    }

    return {};
}

var AuthModule = {

    togglePasswordVisibility: function () {
        var passInput = document.getElementById('login-pass');
        var eyeOpen = document.getElementById('eye-open');
        var eyeClosed = document.getElementById('eye-closed');

        if (!passInput) return;

        if (passInput.type === 'password') {
            passInput.type = 'text';
            if (eyeOpen) eyeOpen.style.display = 'none';
            if (eyeClosed) eyeClosed.style.display = 'block';
        } else {
            passInput.type = 'password';
            if (eyeOpen) eyeOpen.style.display = 'block';
            if (eyeClosed) eyeClosed.style.display = 'none';
        }
    },

    ejecutarLogin: async function () {
        if (window._loginEnProceso) return;
        window._loginEnProceso = true;

        var usuarioInput = (document.getElementById('login-user')?.value || '').trim();
        var passwordInput = String(document.getElementById('login-pass')?.value ?? '');

        if (!usuarioInput || !passwordInput) {
            mostrarAlertaSistema("Por favor llena todos los campos.");
            window._loginEnProceso = false;
            return;
        }

        const btnIngresar = document.querySelector('button[type="submit"]') || document.getElementById('btn-ingresar');
        const textoOriginal = btnIngresar ? btnIngresar.innerHTML : "Ingresar al Sistema";

        try {
            if (btnIngresar) {
                btnIngresar.disabled = true;
                btnIngresar.style.opacity = "0.8";
                btnIngresar.style.cursor = "not-allowed";
                btnIngresar.innerHTML = `
                    <span style="display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
                        <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="animation: rotarSpinner 0.8s linear infinite;">
                            <style>
                                @keyframes rotarSpinner {
                                    0% { transform: rotate(0deg); }
                                    100% { transform: rotate(360deg); }
                                }
                            </style>
                            <path d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z" fill="currentColor"/>
                        </svg>
                        Procesando acceso...
                    </span>
                `;
            }

            var res = await API.login(usuarioInput, passwordInput);

            if (res && res.success) {
                const usuarioObj = (res.usuario && typeof res.usuario === 'object') ? res.usuario : res;
                const nombreReal = usuarioObj.userName || usuarioObj.nombre || usuarioObj.SRIEmpNom || res.userName || res.nombre || res.usuario || usuarioInput;
                const noEmp = usuarioObj.noEmp || usuarioObj.numEmpleado || usuarioObj.SRIEmpNum || res.noEmp || res.numEmpleado || res.id || '';
                const usuarioId = usuarioObj.usuario || res.usuario || noEmp || usuarioInput;

                localStorage.setItem('usuario_sesion', usuarioId);
                localStorage.setItem('session_userName', nombreReal);
                localStorage.setItem('session_noEmp', String(noEmp));
                localStorage.setItem('session_area', usuarioObj.area || res.area || "CIRNODIR");
                localStorage.setItem('isLoggedIn', 'true');
                localStorage.setItem('usuarioActivo', JSON.stringify(usuarioObj));
                localStorage.setItem('ultima_seccion', 'home');

                const mapaPermisos = await obtenerPermisosPostLogin(res, usuarioId, noEmp);
                guardarPermisosEnSesion(mapaPermisos);

                setTimeout(() => {
                    window.location.href = "./index.html";
                }, 400);
            } else {
                var msg = res && res.message ? res.message : "Número de empleado o contraseña incorrectos.";
                mostrarAlertaSistema(msg);
                AuthModule.restaurarBoton(btnIngresar, textoOriginal);
                window._loginEnProceso = false;
            }
        } catch (err) {
            console.error("Error atrapado en el login:", err);
            mostrarAlertaSistema("Error al conectar con el servidor.");
            AuthModule.restaurarBoton(btnIngresar, textoOriginal);
            window._loginEnProceso = false;
        }
    },

    restaurarBoton: function (boton, textoOriginal) {
        if (!boton) return;
        boton.disabled = false;
        boton.style.opacity = "1";
        boton.style.cursor = "pointer";
        boton.innerHTML = textoOriginal;
    }
};

function mostrarmostrarAlertaSistemaaSistema(mensaje, titulo = 'SISTEMA REGIONAL INTERNO', onAceptar = null) {
    const modal = document.getElementById('modal-aviso-sistema');
    const elTitulo = document.getElementById('aviso-sistema-titulo');
    const elMensaje = document.getElementById('aviso-sistema-mensaje');
    const btnAceptar = document.getElementById('btn-aviso-sistema-aceptar');

    if (!modal || !elMensaje || !btnAceptar) {
        mostrarAlertaSistema(mensaje);
        if (typeof onAceptar === 'function') onAceptar();
        return;
    }

    if (elTitulo) elTitulo.textContent = titulo;
    elMensaje.textContent = String(mensaje || '');

    btnAceptar.onclick = () => {
        cerrarAvisoSistema();
        if (typeof onAceptar === 'function') onAceptar();
    };

    modal.style.display = 'flex';
}

function cerrarAvisoSistema() {
    const modal = document.getElementById('modal-aviso-sistema');
    if (modal) modal.style.display = 'none';
}

window.AuthModule = AuthModule;

document.addEventListener("DOMContentLoaded", () => {
    var passInput = document.getElementById('login-pass');
    if (passInput) {
        passInput.classList.remove('uppercase');
        passInput.setAttribute('autocapitalize', 'none');
        passInput.setAttribute('autocorrect', 'off');
        passInput.setAttribute('spellcheck', 'false');
        passInput.style.textTransform = 'none';
    }

    var btnToggle = document.getElementById('btn-toggle-pass');
    if (btnToggle) {
        btnToggle.addEventListener('click', AuthModule.togglePasswordVisibility);
    }
});

function logout() {
    localStorage.removeItem('usuario_sesion');
    localStorage.removeItem('session_userName');
    localStorage.removeItem('session_noEmp');
    localStorage.removeItem('session_area');
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('usuarioActivo');
    limpiarPermisosEnSesion();
    window.location.href = 'login.html';
}

async function procesarAccesoExitoso(respuestaServidor) {
    const usuarioObj = (respuestaServidor && respuestaServidor.usuario && typeof respuestaServidor.usuario === 'object')
        ? respuestaServidor.usuario
        : (respuestaServidor || {});
    const noEmp = usuarioObj.noEmp || usuarioObj.numEmpleado || usuarioObj.SRIEmpNum || '';
    const usuarioId = usuarioObj.usuario || noEmp || '';

    localStorage.setItem('usuarioActivo', JSON.stringify(usuarioObj));

    try {
        const mapaPermisos = await obtenerPermisosPostLogin(respuestaServidor, usuarioId, noEmp);
        guardarPermisosEnSesion(mapaPermisos);
    } catch (errPerm) {
        console.warn("No se pudieron cargar permisos en procesarAccesoExitoso:", errPerm);
    }

    try {
        if (typeof window.callAppsScript === 'function') {
            const datosSistema = await callAppsScript("obtenerDatosSistema");
            localStorage.setItem('sistema_cache_datos', JSON.stringify(datosSistema));
            localStorage.setItem('sistema_cache_tiempo', new Date().getTime());
        }
    } catch (error) {
        console.error("No se pudo precargar la caché en el login, se intentará en main:", error);
    }

    window.location.href = "main.html";
}