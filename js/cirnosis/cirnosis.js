// ==========================================
// PUENTES GLOBALES Y ROUTER PROTEGIDO (CIRNOSIS)
// ==========================================
window.manejarAccionSeccion_cirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

window.manejarAccionSeccionCirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

const ROUTE_PREFIX_SIS_ = 'sri_';
const ROUTE_SALT_SIS_ = 'CIRNO2026';

function cifrarRutaInternaSis_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnosisConfig?.claveDep || '7').trim();
    const subLimpio = subId ? String(subId).trim() : '';
    const crudo = subLimpio ? `${depLimpio}:${subLimpio}` : `${depLimpio}`;

    const bytes = new TextEncoder().encode(crudo);
    const keyBytes = new TextEncoder().encode(ROUTE_SALT_SIS_);
    const xorBytes = bytes.map((b, i) => b ^ keyBytes[i % keyBytes.length]);

    let bin = '';
    xorBytes.forEach(b => { bin += String.fromCharCode(b); });
    const b64Url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${ROUTE_PREFIX_SIS_}${b64Url}`;
}

function descifrarRutaInternaSis_(tokenHash) {
    try {
        const limpio = String(tokenHash || '').replace(/^#\/?/, '').trim();
        if (!limpio.startsWith(ROUTE_PREFIX_SIS_)) return null;

        let b64 = limpio.slice(ROUTE_PREFIX_SIS_.length).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';

        const bin = atob(b64);
        const xorBytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        const keyBytes = new TextEncoder().encode(ROUTE_SALT_SIS_);
        const origBytes = xorBytes.map((b, i) => b ^ keyBytes[i % keyBytes.length]);

        const texto = new TextDecoder().decode(origBytes);
        const [claveDep, subId] = texto.split(':');
        if (!claveDep) return null;

        return {
            claveDep: String(claveDep).trim(),
            seccion: subId ? String(subId).trim() : ''
        };
    } catch (e) {
        return null;
    }
}

function construirUrlProtegidaSis_(subId = '') {
    const claveDepSis = String(window.cirnosisConfig?.claveDep || '7').trim();
    return `main.html#${cifrarRutaInternaSis_(claveDepSis, subId)}`;
}

function leerEstadoRutaSis_(event) {
    const claveDepSis = String(window.cirnosisConfig?.claveDep || '7').trim();

    if (event && event.state && event.state.depto === 'cirnosis') {
        return {
            depto: 'cirnosis',
            claveDep: claveDepSis,
            seccion: event.state.seccion ? String(event.state.seccion).trim() : ''
        };
    }

    const desdeHash = descifrarRutaInternaSis_(window.location.hash);
    if (desdeHash && (desdeHash.claveDep === claveDepSis || desdeHash.claveDep.toLowerCase() === 'cirnosis')) {
        return {
            depto: 'cirnosis',
            claveDep: claveDepSis,
            seccion: desdeHash.seccion ? String(desdeHash.seccion).trim() : ''
        };
    }

    const params = new URLSearchParams(window.location.search);
    const deptoQuery = (params.get('depto') || sessionStorage.getItem('depto_activo') || localStorage.getItem('depto_activo_actual') || '').toLowerCase().trim();
    return {
        depto: deptoQuery || '',
        claveDep: claveDepSis,
        seccion: (params.get('seccion') || '').trim()
    };
}

function esDepartamentoCirnosisActivo(event = null) {
    const estado = leerEstadoRutaSis_(event);
    return estado.depto === 'cirnosis';
}

function configurarBotonRegresarSis_(haySeccionActiva) {
    const btnRegresar = document.getElementById('btn-regresar');
    if (btnRegresar) {
        if (haySeccionActiva) {
            const urlMenu = construirUrlProtegidaSis_('');
            btnRegresar.setAttribute('href', urlMenu);
            btnRegresar.onclick = function (e) {
                e.preventDefault();
                window.history.pushState({ depto: 'cirnosis', seccion: null }, '', urlMenu);
                procesarCargaInicialSeccionSis({ state: { depto: 'cirnosis', seccion: null } });
            };
        } else {
            btnRegresar.setAttribute('href', 'index.html');
            btnRegresar.onclick = null;
        }
    }

    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar(haySeccionActiva ? 'submodulo' : 'principal', 'cirnosis');
    }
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
    const actual = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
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
async function cargarDatosDelSistema(forzarRed = false) {
    if (!forzarRed && Array.isArray(window.allSubModulosData) && window.allSubModulosData.length > 0) {
        return window.datosSistema || { success: true, submodulos: window.allSubModulosData };
    }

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
            const idSheet = String(sub.SModClave ?? sub.sModClave ?? sub.SRISubMId ?? '').trim();
            const nombreSheet = String(sub.SModNom ?? sub.sModNom ?? sub.SRISubMDes ?? 'Módulo').trim();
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

function puedeVerSeccionSis_(idOpt) {
    if (!idOpt) return false;
    if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') return true;
    const mapa = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
    if (!mapa || Object.keys(mapa).length === 0) return false;
    return window.AppPermisos.puedeVerSubmodulo(String(window.cirnosisConfig.claveDep), String(idOpt));
}

function mostrarAccesoRestringidoSis() {
    if (!esDepartamentoCirnosisActivo()) return;
    const contenedor = obtenerContenedorSis_();
    if (contenedor) {
        contenedor.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
    }
}

window.cargarMenuDepartamentoSis = function () {
    if (!esDepartamentoCirnosisActivo()) return;
    const contenedor = obtenerContenedorSis_();
    if (!contenedor) return;

    const tituloHeader = document.getElementById('header-depto-title');
    if (tituloHeader) {
        tituloHeader.textContent = 'SISTEMA REGIONAL INTERNO / SISTEMAS';
    }

    const opciones = Array.isArray(window.cirnosisConfig?.options) ? window.cirnosisConfig.options : [];
    const opcionesVisibles = opciones.filter(opt => puedeVerSeccionSis_(opt.id));

    if (opcionesVisibles.length === 0) {
        contenedor.innerHTML = '<p class="text-xs text-stone-400 text-center py-8">No hay submódulos disponibles para este departamento.</p>';
        return;
    }

    const tarjetasHtml = opcionesVisibles.map(opt => {
        const tituloLimpio = String(opt.title || 'Módulo').trim();
        const descripcionCorta = `Módulo de gestión para ${tituloLimpio.toLowerCase()}.`;
        const iconoTarjeta = opt.icon || `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`;

        return `
            <div onclick="manejarAccionSeccion_cirnosis('${opt.id}')" role="button" tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();manejarAccionSeccion_cirnosis('${opt.id}');}"
                class="area-btn bg-white rounded-2xl p-6 border border-stone-200/80 hover:border-[#249444]/60 shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between text-left">
                <div class="flex items-center gap-3.5 mb-3">
                    <div class="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#249444] group-hover:bg-[#249444] group-hover:text-white transition-colors flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5">
                        ${iconoTarjeta}
                    </div>
                    <h4 class="font-bold text-stone-800 text-base group-hover:text-[#249444] transition-colors leading-snug">
                        ${tituloLimpio}
                    </h4>
                </div>
                <p class="text-xs text-stone-500 leading-relaxed mb-4">
                    ${descripcionCorta}
                </p>
                <div class="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#249444] uppercase tracking-wider group-hover:translate-x-0.5 transition-transform">
                    <span>ABRIR MÓDULO</span>
                    <span aria-hidden="true">→</span>
                </div>
            </div>
        `;
    }).join('');

    const iconoCabecera = window.cirnosisConfig?.icon || '';
    const subtituloCabecera = window.cirnosisConfig?.subtitle || 'Gestión de infraestructura tecnológica, redes y soporte técnico.';

    contenedor.innerHTML = `
        <section class="bg-white rounded-3xl p-6 md:p-9 shadow-sm border border-stone-200/70 mb-8 animate-fade-in">
            <div class="flex items-start gap-4 pb-6 mb-7 border-b border-stone-100">
                <div class="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-6 [&>svg]:h-6">
                    ${iconoCabecera}
                </div>
                <div>
                    <h3 class="font-extrabold text-[#16a34a] text-xl md:text-2xl uppercase tracking-wide leading-tight">
                        MENÚ DEL DEPARTAMENTO
                    </h3>
                    <p class="text-sm text-stone-500 mt-1">
                        ${subtituloCabecera}
                    </p>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                ${tarjetasHtml}
            </div>
        </section>
    `;
};

function manejarAccionSeccionSis(idOpt) {
    if (!esDepartamentoCirnosisActivo() || !idOpt) return;
    const subId = String(idOpt).trim();

    if (!puedeVerSeccionSis_(subId)) {
        mostrarAccesoRestringidoSis();
        return;
    }

    localStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submodulo_activo_cirnosis', subId);

    const urlBaseDepto = construirUrlProtegidaSis_('');
    const urlSubmodulo = construirUrlProtegidaSis_(subId);

    if (!window.history.state || window.history.state.depto !== 'cirnosis' || window.history.state.seccion !== null) {
        window.history.replaceState({ depto: 'cirnosis', seccion: null }, '', urlBaseDepto);
    }
    window.history.pushState({ depto: 'cirnosis', seccion: subId }, '', urlSubmodulo);

    ejecutarCargaSeccionSis(subId);
    configurarBotonRegresarSis_(true);
}

function ejecutarCargaSeccionSis(idOpt) {
    if (!esDepartamentoCirnosisActivo()) return;
    const subId = String(idOpt || '').trim();

    if (!puedeVerSeccionSis_(subId)) {
        mostrarAccesoRestringidoSis();
        return;
    }

    const configDepto = window.cirnosisConfig;
    const opciones = configDepto?.options || [];
    const optEncontrada = opciones.find(o => String(o.id) === subId);
    const tituloOpt = optEncontrada ? String(optEncontrada.title || '').toLowerCase() : '';

    if (subId === 'permisos' || subId === '1' || tituloOpt.includes('permiso')) {
        if (typeof window.renderizarListadoPermisosSis === 'function') {
            window.renderizarListadoPermisosSis();
        } else if (typeof cargarPermisosSis === 'function') {
            cargarPermisosSis();
        }
        return;
    }

    if (typeof renderizarVistaModuloSis === 'function') {
        renderizarVistaModuloSis(subId, optEncontrada ? optEncontrada.title : "Módulo del sistema.");
    }
}

async function procesarCargaInicialSeccionSis(event) {
    if (!esDepartamentoCirnosisActivo(event)) return;

    const estado = leerEstadoRutaSis_(event);
    const seccion = estado.seccion || '';
    const contenedor = obtenerContenedorSis_();

    sessionStorage.setItem('depto_activo', 'cirnosis');
    localStorage.setItem('depto_activo_actual', 'cirnosis');

    await asegurarPermisosUsuarioSis();

    if (!window.allSubModulosData || window.allSubModulosData.length === 0) {
        await cargarDatosDelSistema();
    }

    if (seccion) {
        if (!puedeVerSeccionSis_(seccion)) {
            mostrarAccesoRestringidoSis();
            return;
        }
        sessionStorage.setItem('submodulo_activo_cirnosis', seccion);
        configurarBotonRegresarSis_(true);
        ejecutarCargaSeccionSis(seccion);
    } else {
        sessionStorage.removeItem('submodulo_activo_cirnosis');
        sessionStorage.removeItem('submoduloActivoId');
        configurarBotonRegresarSis_(false);

        if (contenedor) contenedor.innerHTML = '';
        window.cargarMenuDepartamentoSis();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (contenedor) {
        contenedor.style.transition = 'opacity 0.2s ease-in';
        contenedor.style.opacity = '1';
        contenedor.style.visibility = 'visible';
    }
}

window.addEventListener('popstate', (event) => {
    procesarCargaInicialSeccionSis(event);
});

window.addEventListener('hashchange', () => {
    procesarCargaInicialSeccionSis({ state: null });
});

document.addEventListener('DOMContentLoaded', () => {
    if (!window.location.pathname.includes('main.html')) return;

    const estado = leerEstadoRutaSis_(null);
    if (estado.depto !== 'cirnosis') return;

    const urlMenu = construirUrlProtegidaSis_('');
    const urlInicial = construirUrlProtegidaSis_(estado.seccion);

    if (estado.seccion) {
        window.history.replaceState({ depto: 'cirnosis', seccion: null }, '', urlMenu);
        window.history.pushState({ depto: 'cirnosis', seccion: estado.seccion }, '', urlInicial);
    } else {
        window.history.replaceState({ depto: 'cirnosis', seccion: null }, '', urlMenu);
    }

    setTimeout(() => {
        procesarCargaInicialSeccionSis({ state: { depto: 'cirnosis', seccion: estado.seccion || null } });
    }, 120);
});

function cifrarRutaInternaSis_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnosisConfig?.claveDep || '7').trim();
    if (window.SriRutaSegura && typeof window.SriRutaSegura.cifrar === 'function') {
        return window.SriRutaSegura.cifrar(depLimpio, subId);
    }
    return `sri_${btoa(subId ? `${depLimpio}:${subId}` : depLimpio)}`;
}

function descifrarRutaInternaSis_(tokenHash) {
    if (window.SriRutaSegura && typeof window.SriRutaSegura.descifrar === 'function') {
        return window.SriRutaSegura.descifrar(tokenHash);
    }
    return null;
}