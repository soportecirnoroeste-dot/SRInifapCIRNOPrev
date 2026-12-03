// ==========================================
// PUENTES GLOBALES PARA EL ROUTER DE LA APP
// ==========================================
window.manejarAccionSeccion_cirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

window.manejarAccionSeccionCirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

function esDepartamentoCirnosisActivo() {
    const params = new URLSearchParams(window.location.search);
    const deptoUrl = (params.get('depto') || '').toLowerCase().trim();
    if (deptoUrl) {
        return deptoUrl === 'cirnosis';
    }
    const deptoStorage = (localStorage.getItem('depto_activo_actual') || sessionStorage.getItem('depto_activo') || '').toLowerCase().trim();
    return deptoStorage === 'cirnosis';
}

function obtenerClaveCacheSis_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
        return window.SistemaGlobal.obtenerClaveCache_();
    }
    let usr = {};
    try { usr = JSON.parse(localStorage.getItem('usuarioActivo') || '{}'); } catch (e) {}
    const emp = String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || usr.SRIEmpNum || 'anon').trim();
    const reg = String(usr.SRIRegId || localStorage.getItem('session_regId') || 'sinreg').trim();
    return `${emp}_${reg}`;
}

function obtenerEmpSesionSis_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
        return window.SistemaGlobal.obtenerNumeroEmpleadoActual();
    }
    return String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || '').trim();
}

// ==========================================
// RESPALDO DE PERMISOS SI LA SESIÓN LLEGÓ VACÍA
// ==========================================
async function asegurarPermisosUsuarioSis() {
    if (!window.AppPermisos) return {};
    const actual = window.AppPermisos.obtenerMapa();
    if (actual && Object.keys(actual).length > 0) {
        return actual;
    }

    const noEmp = obtenerEmpSesionSis_();
    if (!noEmp) return {};

    try {
        let resp = null;
        if (typeof window.callAppsScript === 'function') {
            resp = await window.callAppsScript('obtenerMatrizSisPermisos', {
                numEmp: noEmp,
                empAutor: noEmp,
                noEmpleadoSesion: noEmp,
                usuario: noEmp
            });
        }

        if (resp && resp.success && resp.permisos && typeof resp.permisos === 'object') {
            window.AppPermisos.guardar(resp.permisos);
            return resp.permisos;
        }
    } catch (e) {
        console.warn("No se pudieron recuperar los permisos de respaldo:", e);
    }

    return {};
}

// ==========================================
// CARGA DE DATOS DEL SISTEMA (CACHÉ POR USUARIO/REGIÓN)
// ==========================================
async function cargarDatosDelSistema() {
    const claveCache = obtenerClaveCacheSis_();
    let datosCacheados = { success: true, submodulos: [] };

    try {
        const cacheGuardada = localStorage.getItem(`sistema_cache_datos_${claveCache}`) || localStorage.getItem('sistema_cache_datos');
        if (cacheGuardada) {
            datosCacheados = JSON.parse(cacheGuardada);
        }
    } catch (err) {
        console.warn("No se pudo leer la caché local del sistema:", err);
    }

    window.allSubModulosData = datosCacheados?.submodulos || [];
    window.datosSistema = datosCacheados;

    if (typeof window.callAppsScript === 'function' && esDepartamentoCirnosisActivo()) {
        try {
            const noEmp = obtenerEmpSesionSis_();
            const respuesta = await window.callAppsScript('obtenerDatosSistema', {
                empAutor: noEmp,
                noEmpleadoSesion: noEmp,
                usuario: noEmp
            });
            if (respuesta && respuesta.success && respuesta.submodulos) {
                window.allSubModulosData = respuesta.submodulos;
                window.datosSistema = respuesta;
                try {
                    localStorage.setItem(`sistema_cache_datos_${claveCache}`, JSON.stringify(respuesta));
                    localStorage.setItem(`sistema_cache_tiempo_${claveCache}`, String(new Date().getTime()));
                } catch (e) {}
                return respuesta;
            }
        } catch (e) {
            console.warn("Sincronización omitida o sin conexión:", e);
        }
    }

    return datosCacheados;
}

// ==========================================
// CONFIGURACIÓN OFICIAL (DETECTADA POR EL ROUTER)
// ==========================================
window.cirnosisConfig = {
    deptoKey: "cirnosis",
    claveDep: "7",
    subtitle: "Gestión de infraestructura tecnológica, redes y soporte técnico.",
    icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-file-terminal"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="m8 16 2-2-2-2"/><path d="M12 18h4"/></svg>`,

    get options() {
        const fuenteDatos = window.allSubModulosData || (window.datosSistema && window.datosSistema.submodulos);
        if (!fuenteDatos || !Array.isArray(fuenteDatos)) return [];

        const permitidos = window.AppPermisos
            ? window.AppPermisos.filtrarSubmodulos(fuenteDatos, this.claveDep)
            : [];

        return permitidos.map(sub => {
            const idSheet = String(sub.SModClave ?? sub.sModClave ?? sub.SRISubMId ?? '');
            const nombreSheet = String(sub.SModNom ?? sub.sModNom ?? sub.SRISubMDes ?? '');
            const iconoSheet = sub.SModIcon ?? sub.sModIcon ?? sub.SRISubMIco ?? sub.icono ?? '';
            const iconoPorDefecto = "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><rect width='18' height='18' x='3' y='3' rx='2'/></svg>";
            const perm = window.AppPermisos ? window.AppPermisos.obtenerPermiso(this.claveDep, idSheet) : { ver: 1 };

            return {
                id: idSheet,
                title: nombreSheet,
                icon: iconoSheet && iconoSheet.trim() !== "" ? iconoSheet : iconoPorDefecto,
                action: `manejarAccionSeccion_cirnosis('${idSheet}')`,
                permisos: perm
            };
        });
    }
};

window.cirnosis = window.cirnosisConfig;

function obtenerContenedorSis_() {
    return document.getElementById('app-container') || document.querySelector('main') || document.body;
}

function mostrarAccesoRestringidoSis() {
    if (!esDepartamentoCirnosisActivo()) return;
    const contenedor = obtenerContenedorSis_();
    if (contenedor) {
        contenedor.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
    }
}

function manejarAccionSeccionSis(idOpt) {
    if (!esDepartamentoCirnosisActivo()) return;

    if (window.AppPermisos && !window.AppPermisos.puedeVerSubmodulo(window.cirnosisConfig.claveDep, idOpt)) {
        mostrarAccesoRestringidoSis();
        return;
    }

    if (typeof window.manejarAccionSeccionGenerica === 'function') {
        window.manejarAccionSeccionGenerica(idOpt);
    } else {
        const urlParams = new URLSearchParams(window.location.search);
        const deptoActual = urlParams.get('depto') || 'cirnosis';
        const nuevaUrl = `main.html?depto=${deptoActual}&seccion=${idOpt}`;

        window.history.pushState({ seccion: idOpt }, '', nuevaUrl);
        sessionStorage.setItem(`submodulo_activo_${deptoActual}`, idOpt);
        ejecutarCargaSeccionSis(idOpt);
    }
}

function ejecutarCargaSeccionSis(idOpt) {
    if (!esDepartamentoCirnosisActivo()) return;

    const configDepto = window.cirnosisConfig;

    if (window.AppPermisos && !window.AppPermisos.puedeVerSubmodulo(configDepto.claveDep, idOpt)) {
        mostrarAccesoRestringidoSis();
        return;
    }

    const opciones = configDepto?.options || [];
    const optEncontrada = opciones.find(o => o.id === String(idOpt));
    const tituloOpt = optEncontrada ? optEncontrada.title.toLowerCase() : '';

    if (idOpt === 'permisos' || idOpt === '1' || tituloOpt.includes('permiso')) {
        if (typeof window.renderizarListadoPermisosSis === 'function') {
            window.renderizarListadoPermisosSis();
        } else if (typeof cargarPermisosSis === 'function') {
            cargarPermisosSis();
        }
        return;
    }

    if (typeof renderizarVistaModuloSis === 'function') {
        renderizarVistaModuloSis(idOpt, optEncontrada ? optEncontrada.title : "Módulo del sistema.");
    }
}

function procesarCargaInicialSeccionSis(event) {
    if (!esDepartamentoCirnosisActivo()) return;

    const urlParams = new URLSearchParams(window.location.search);
    const seccion = event?.state?.seccion ?? urlParams.get('seccion');
    const depto = urlParams.get('depto') || 'cirnosis';
    const contenedor = obtenerContenedorSis_();

    if (seccion) {
        if (window.AppPermisos && !window.AppPermisos.puedeVerSubmodulo(window.cirnosisConfig.claveDep, seccion)) {
            mostrarAccesoRestringidoSis();
            return;
        }
        sessionStorage.setItem(`submodulo_activo_${depto}`, seccion);
        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('submodulo', depto);
        }
        ejecutarCargaSeccionSis(seccion);
    } else {
        sessionStorage.removeItem(`submodulo_activo_${depto}`);
        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('principal', depto);
        }
        if (typeof window.restaurarMenuDepto === 'function') {
            window.restaurarMenuDepto(depto);
        } else {
            if (contenedor) contenedor.innerHTML = '';
            if (typeof window.cargarMenuDepartamento === 'function') {
                window.cargarMenuDepartamento();
            }
        }
    }
}

window.addEventListener('popstate', (event) => {
    procesarCargaInicialSeccionSis(event);
});