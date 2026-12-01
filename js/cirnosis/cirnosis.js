// ==========================================
// PUENTES GLOBALES PARA EL ROUTER DE LA APP
// ==========================================
window.manejarAccionSeccion_cirnosis = function(idOpt) {
    manejarAccionSeccionSis(idOpt);
};

window.manejarAccionSeccionCirnosis = function(idOpt) {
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

// ==========================================
// GOBERNANZA DE PERMISOS (COMPARTIDA / GLOBAL)
// ==========================================
window.AppPermisos = window.AppPermisos || (function() {
    const STORAGE_KEY = 'sri_permisos_usuario';
    let mapaActual = null;

    function esMapaValido(obj) {
        return !!(
            obj &&
            typeof obj === 'object' &&
            !Array.isArray(obj) &&
            obj.success !== false &&
            !obj.message &&
            !obj.error
        );
    }

    function normalizar(raw) {
        if (!raw) {
            return { ver: 0, agregar: 0, editar: 0, eliminar: 0, esAdmin: 0, nivper: 0 };
        }
        if (typeof raw === 'object') {
            const niv = Number(raw.nivper !== undefined ? raw.nivper : (raw.nivPer || 0)) || 0;
            const ver = raw.ver !== undefined ? Number(raw.ver) : (niv >= 1 ? 1 : 0);
            return {
                ver,
                agregar: raw.agregar !== undefined ? Number(raw.agregar) : (niv >= 2 ? 1 : 0),
                editar: raw.editar !== undefined ? Number(raw.editar) : (niv >= 3 ? 1 : 0),
                eliminar: raw.eliminar !== undefined ? Number(raw.eliminar) : (niv >= 4 ? 1 : 0),
                esAdmin: raw.esAdmin !== undefined ? Number(raw.esAdmin) : (niv >= 4 ? 1 : 0),
                nivper: niv
            };
        }
        const n = Number(raw) || 0;
        return {
            ver: n >= 1 ? 1 : 0,
            agregar: n >= 2 ? 1 : 0,
            editar: n >= 3 ? 1 : 0,
            eliminar: n >= 4 ? 1 : 0,
            esAdmin: n >= 4 ? 1 : 0,
            nivper: n
        };
    }

    function cargarDesdeStorage() {
        try {
            const rawSession = sessionStorage.getItem(STORAGE_KEY);
            if (rawSession) {
                const parsedSession = JSON.parse(rawSession);
                if (esMapaValido(parsedSession) && Object.keys(parsedSession).length > 0) {
                    return parsedSession;
                }
            }
            const rawLocal = localStorage.getItem(STORAGE_KEY);
            if (rawLocal) {
                const parsedLocal = JSON.parse(rawLocal);
                if (esMapaValido(parsedLocal) && Object.keys(parsedLocal).length > 0) {
                    return parsedLocal;
                }
            }
            return {};
        } catch (e) {
            return {};
        }
    }

    function obtenerDesdeGlobals() {
        const candidatos = [
            window.permisosUsuario,
            window.permisosMapUsuario,
            window.sesionUsuario && window.sesionUsuario.permisos,
            window.usuarioActual && window.usuarioActual.permisos
        ];
        for (const cand of candidatos) {
            if (esMapaValido(cand) && Object.keys(cand).length > 0) {
                return cand;
            }
        }
        return null;
    }

    return {
        guardar(mapaPermisos) {
            const limpio = esMapaValido(mapaPermisos) ? mapaPermisos : {};
            mapaActual = limpio;
            window.permisosUsuario = limpio;
            window.permisosMapUsuario = limpio;
            try {
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify(limpio));
                localStorage.setItem(STORAGE_KEY, JSON.stringify(limpio));
            } catch (e) {}
        },

        limpiar() {
            mapaActual = {};
            window.permisosUsuario = {};
            window.permisosMapUsuario = {};
            try {
                sessionStorage.removeItem(STORAGE_KEY);
                localStorage.removeItem(STORAGE_KEY);
            } catch (e) {}
        },

        obtenerMapa() {
            const desdeGlobal = obtenerDesdeGlobals();
            if (desdeGlobal) {
                mapaActual = desdeGlobal;
                return mapaActual;
            }
            if (esMapaValido(mapaActual) && Object.keys(mapaActual).length > 0) {
                return mapaActual;
            }
            const desdeStorage = cargarDesdeStorage();
            if (esMapaValido(desdeStorage) && Object.keys(desdeStorage).length > 0) {
                mapaActual = desdeStorage;
                return mapaActual;
            }
            return {};
        },

        obtenerPermiso(claveDep, claveSubMod) {
            const mapa = this.obtenerMapa();
            const dep = String(claveDep || '').trim();
            const sub = String(claveSubMod || '').trim();
            const entrada = (mapa[dep] && mapa[dep][sub]) || mapa[sub] || null;
            return normalizar(entrada);
        },

        puedeVerSubmodulo(claveDep, claveSubMod) {
            return this.obtenerPermiso(claveDep, claveSubMod).ver === 1;
        },

        filtrarSubmodulos(submodulos, claveDep) {
            if (!Array.isArray(submodulos)) return [];
            const depObjetivo = String(claveDep || '').trim();

            return submodulos.filter(sub => {
                const depItem = String(sub.ClaveDep ?? sub.claveDep ?? sub.SRIModId ?? '').trim();
                if (depObjetivo && depItem !== depObjetivo) return false;

                const idSub = String(sub.SModClave ?? sub.sModClave ?? sub.SRISubMId ?? sub.id ?? '').trim();
                return this.puedeVerSubmodulo(depObjetivo || depItem, idSub);
            });
        },

        puedeVerModulo(claveDep, submodulos) {
            return this.filtrarSubmodulos(submodulos, claveDep).length > 0;
        }
    };
})();

// ==========================================
// RESPALDO DE PERMISOS SI LA SESIÓN LLEGÓ VACÍA
// ==========================================
async function asegurarPermisosUsuarioSis() {
    if (!window.AppPermisos) return {};
    const actual = window.AppPermisos.obtenerMapa();
    if (actual && Object.keys(actual).length > 0) {
        return actual;
    }

    const noEmp = String(localStorage.getItem('session_noEmp') || '').trim();
    if (!noEmp) return {};

    try {
        let resp = null;
        if (typeof window.callAppsScript === 'function') {
            resp = await window.callAppsScript('obtenerMatrizSisPermisos', { numEmp: noEmp });
        } else {
            const response = await fetch("https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec", {
                method: "POST",
                redirect: "follow",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({ action: "obtenerMatrizSisPermisos", numEmp: noEmp })
            });
            resp = await response.json();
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
// CARGA INSTÁNTANEA CON CACHÉ Y RED EN SEGUNDO PLANO
// ==========================================
function cargarDatosDelSistema() {
    return new Promise((resolve) => {
        let datosCacheados = { success: true, submodulos: [] };
        try {
            const cacheGuardada = localStorage.getItem('sistema_cache_datos');
            if (cacheGuardada) {
                datosCacheados = JSON.parse(cacheGuardada);
            }
        } catch (err) {
            console.warn("No se pudo leer la caché local del sistema:", err);
        }

        window.allSubModulosData = datosCacheados?.submodulos || [];
        window.datosSistema = datosCacheados;

        if (esDepartamentoCirnosisActivo() && typeof window.cargarMenuDepartamento === 'function') {
            window.cargarMenuDepartamento();
        }

        resolve(datosCacheados);

        setTimeout(async () => {
            if (!esDepartamentoCirnosisActivo()) return;

            try {
                let respuesta = null;
                if (typeof window.FetchAPI === 'function') {
                    respuesta = await window.FetchAPI('obtenerDatosSistema');
                } else if (typeof window.callAppsScript === 'function') {
                    respuesta = await window.callAppsScript('obtenerDatosSistema', {});
                } else {
                    const response = await fetch("https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec", {
                        method: "POST",
                        redirect: "follow",
                        headers: { "Content-Type": "text/plain;charset=utf-8" },
                        body: JSON.stringify({ action: "obtenerDatosSistema" })
                    });
                    respuesta = await response.json();
                }

                if (respuesta && respuesta.success && respuesta.submodulos && esDepartamentoCirnosisActivo()) {
                    window.allSubModulosData = respuesta.submodulos;
                    window.datosSistema = respuesta;
                    try {
                        localStorage.setItem('sistema_cache_datos', JSON.stringify(respuesta));
                    } catch (e) {}

                    if (typeof window.cargarMenuDepartamento === 'function') {
                        window.cargarMenuDepartamento();
                    } else if (typeof window.restaurarMenuDepto === 'function' && !new URLSearchParams(window.location.search).get('seccion')) {
                        window.restaurarMenuDepto('cirnosis');
                    }
                }
            } catch (e) {
                console.warn("Sincronización en segundo plano omitida o sin conexión:", e);
            }
        }, 100);
    });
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

// ==========================================
// FUNCIONES DE ACCIÓN Y CARGA DE SECCIONES
// ==========================================
function obtenerContenedor() {
    return document.getElementById('app-container') || document.querySelector('main') || document.body;
}

function mostrarAccesoRestringidoSis() {
    if (!esDepartamentoCirnosisActivo()) return;
    const contenedor = obtenerContenedor();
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
    const contenedor = obtenerContenedor();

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

(async function inicializarModuloCirnosis() {
    if (!esDepartamentoCirnosisActivo()) return;

    await asegurarPermisosUsuarioSis();
    await cargarDatosDelSistema();

    if (!esDepartamentoCirnosisActivo()) return;

    const urlParams = new URLSearchParams(window.location.search);
    const seccion = urlParams.get('seccion');

    if (seccion) {
        procesarCargaInicialSeccionSis();
    } else if (typeof window.restaurarMenuDepto === 'function') {
        window.restaurarMenuDepto('cirnosis');
    }
})();