// ==========================================
// PUENTES GLOBALES Y ROUTER PROTEGIDO (CIRNOSIS)
// ==========================================
function capitalizarPrimeraLetra_(texto) {
    const limpio = String(texto ?? '').trim();
    if (!limpio) return '';
    const minus = limpio.toLocaleLowerCase('es-MX');
    return minus.charAt(0).toLocaleUpperCase('es-MX') + minus.slice(1);
}

window.manejarAccionSeccion_cirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

window.manejarAccionSeccionCirnosis = function (idOpt) {
    manejarAccionSeccionSis(idOpt);
};

function storageNsSis_() {
    return window.SriAislamiento || null;
}

function leerNsSis_(clave, fallbackSession = false, fallbackLocal = false) {
    const A = storageNsSis_();
    if (A) return A.getItem(clave, { allowLegacyFallback: false });
    try {
        if (fallbackSession) {
            const v = sessionStorage.getItem(clave);
            if (v !== null && v !== undefined) return v;
        }
        if (fallbackLocal) {
            const v = localStorage.getItem(clave);
            if (v !== null && v !== undefined) return v;
        }
    } catch (_) { }
    return null;
}

function escribirNsSis_(clave, valor) {
    const A = storageNsSis_();
    if (A) {
        A.setItem(clave, valor);
        return;
    }
    try { sessionStorage.setItem(clave, String(valor ?? '')); } catch (_) { }
}

function borrarNsSis_(clave) {
    const A = storageNsSis_();
    if (A) {
        A.removeItem(clave, { removeLegacy: false });
        return;
    }
    try { sessionStorage.removeItem(clave); } catch (_) { }
}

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

function construirUrlProtegidaSis_(subId = '') {
    const claveDepSis = String(window.cirnosisConfig?.claveDep || '7').trim();
    return `main.html#${cifrarRutaInternaSis_(claveDepSis, subId)}`;
}

function obtenerFolioReunionPendienteSis_() {
    try {
        if (window.__sriReuFocoFolio) {
            return String(window.__sriReuFocoFolio).trim();
        }
        const params = new URLSearchParams(window.location.search || '');
        const hashMatch = String(window.location.hash || '').match(/^#reu-(\d+)$/);
        return String(
            params.get('reuId') ||
            (hashMatch ? hashMatch[1] : '') ||
            leerNsSis_('sri_reu_foco_id', true, false) ||
            ''
        ).trim();
    } catch (e) {
        return '';
    }
}

function pedirAbrirReunionesSis_() {
    try {
        if (window.__sriReuFocoFolio) return true;
        const params = new URLSearchParams(window.location.search || '');
        const subParam = String(params.get('sub') || params.get('seccion') || '').trim().toLowerCase();
        const modParam = String(params.get('modulo') || '').trim().toLowerCase();
        return (
            subParam.includes('reun') ||
            modParam.includes('reun') ||
            leerNsSis_('sri_reu_abrir_modulo', true, false) === '1' ||
            Boolean(obtenerFolioReunionPendienteSis_())
        );
    } catch (e) {
        return false;
    }
}

function leerEstadoRutaSis_(event) {
    const claveDepSis = String(window.cirnosisConfig?.claveDep || '7').trim();
    const params = new URLSearchParams(window.location.search || '');
    const deptoQuery = String(
        params.get('depto') ||
        leerNsSis_('depto_activo', true, false) ||
        leerNsSis_('depto_activo_actual', false, true) ||
        ''
    ).toLowerCase().trim();

    const deptoNormalizado = deptoQuery === 'sistemas' ? 'cirnosis' : deptoQuery;

    if (event && event.state && event.state.depto === 'cirnosis') {
        return {
            depto: 'cirnosis',
            claveDep: claveDepSis,
            seccion: event.state.seccion ? String(event.state.seccion).trim() : ''
        };
    }

    const desdeHash = descifrarRutaInternaSis_(window.location.hash);
    if (desdeHash && (String(desdeHash.claveDep) === claveDepSis || String(desdeHash.claveDep).toLowerCase() === 'cirnosis')) {
        return {
            depto: 'cirnosis',
            claveDep: claveDepSis,
            seccion: desdeHash.seccion ? String(desdeHash.seccion).trim() : ''
        };
    }

    return {
        depto: deptoNormalizado || (pedirAbrirReunionesSis_() ? 'cirnosis' : ''),
        claveDep: claveDepSis,
        seccion: String(params.get('seccion') || params.get('sub') || '').trim()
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
    try { usr = JSON.parse(leerNsSis_('usuarioActivo', false, true) || '{}'); } catch (e) { }
    const emp = String(leerNsSis_('session_noEmp', true, true) || usr.SRIEmpNum || 'anon').trim();
    const reg = String(usr.SRIRegId || leerNsSis_('session_regId', false, true) || 'sinreg').trim();
    return `${emp}_${reg}`;
}

function obtenerEmpSesionSis_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
        return window.SistemaGlobal.obtenerNumeroEmpleadoActual();
    }
    return String(leerNsSis_('session_noEmp', true, true) || '').trim();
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
        if (window.API && typeof window.API.obtenerMatrizSisPermisos === 'function') {
            resp = await window.API.obtenerMatrizSisPermisos({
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
        const cacheGuardada = leerNsSis_(`sistema_cache_datos_${claveCache}`, false, true) || leerNsSis_('sistema_cache_datos', false, true);
        if (cacheGuardada) {
            datosCacheados = JSON.parse(cacheGuardada);
        }
    } catch (err) {
        console.warn("No se pudo leer la caché local del sistema:", err);
    }

    window.allSubModulosData = datosCacheados?.submodulos || [];
    window.datosSistema = datosCacheados;

    if (window.API && esDepartamentoCirnosisActivo()) {
        try {
            const noEmp = obtenerEmpSesionSis_();
            const extraSesion = noEmp ? { empAutor: noEmp, noEmpleadoSesion: noEmp, usuario: noEmp } : {};
            const respuesta = typeof window.API.getSistemaDatos === 'function'
                ? await window.API.getSistemaDatos(extraSesion)
                : (typeof window.API.obtenerCatalogoGral === 'function'
                    ? await window.API.obtenerCatalogoGral({ estatus: 'ACTIVO', ...extraSesion })
                    : null);

            if (respuesta && respuesta.success && respuesta.submodulos) {
                window.allSubModulosData = respuesta.submodulos;
                window.datosSistema = respuesta;
                try {
                    escribirNsSis_(`sistema_cache_datos_${claveCache}`, JSON.stringify(respuesta));
                    escribirNsSis_(`sistema_cache_tiempo_${claveCache}`, String(new Date().getTime()));
                } catch (e) { }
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
            const nombreSheet = capitalizarPrimeraLetra_(sub.SModNom ?? sub.sModNom ?? sub.SRISubMDes ?? 'Módulo');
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
        const tituloLimpio = capitalizarPrimeraLetra_(opt.title || 'Módulo');
        const descripcionCorta = `Módulo de gestión para ${tituloLimpio.toLocaleLowerCase('es-MX')}.`;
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

    escribirNsSis_('submoduloActivoId', subId);
    escribirNsSis_('submodulo_activo_cirnosis', subId);

    const urlBaseDepto = construirUrlProtegidaSis_('');
    const urlSubmodulo = construirUrlProtegidaSis_(subId);

    if (!window.history.state || window.history.state.depto !== 'cirnosis' || window.history.state.seccion !== null) {
        window.history.replaceState({ depto: 'cirnosis', seccion: null }, '', urlBaseDepto);
    }
    window.history.pushState({ depto: 'cirnosis', seccion: subId }, '', urlSubmodulo);

    ejecutarCargaSeccionSis(subId);
    configurarBotonRegresarSis_(true);
}

function ejecutarCargaSeccionSis(idOpt, folioExtra = '') {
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
    const idMinus = subId.toLowerCase();
    const reuId = String(folioExtra || obtenerFolioReunionPendienteSis_() || '').trim();

    const esModuloReuniones =
        subId === '3' ||
        idMinus.includes('reun') ||
        tituloOpt.includes('reunión') ||
        tituloOpt.includes('reunion') ||
        tituloOpt.includes('reuniones');

    if (esModuloReuniones) {
        const paramsReu = {
            subId,
            titulo: optEncontrada ? optEncontrada.title : 'Reuniones',
            permisos: optEncontrada ? optEncontrada.permisos : { ver: 1 },
            claveDep: String(configDepto?.claveDep || '7'),
            noEmp: obtenerEmpSesionSis_(),
            reuId
        };

        if (typeof window.iniciarSubmoduloReunionesSis === 'function') {
            window.iniciarSubmoduloReunionesSis(paramsReu);
            return;
        }
        if (window.SisReuForm && typeof window.SisReuForm.iniciar === 'function') {
            window.SisReuForm.iniciar(paramsReu);
            return;
        }
        if (window.SisReuCore && typeof window.SisReuCore.inicializar_ === 'function') {
            window.SisReuCore.inicializar_(paramsReu);
            if (typeof window.mostrarVistaReunionesSis === 'function') {
                window.mostrarVistaReunionesSis(paramsReu);
            }
            return;
        }
    }

    if (subId === 'permisos' || subId === '1' || tituloOpt.includes('permiso')) {
        if (typeof window.renderizarListadoPermisosSis === 'function') {
            window.renderizarListadoPermisosSis();
        } else if (typeof cargarPermisosSis === 'function') {
            cargarPermisosSis();
        }
        return;
    }

    if (idMinus.includes('menu') || idMinus.includes('mnu') || tituloOpt.includes('menú') || tituloOpt.includes('menu')) {
        if (typeof window.cargarConfMenuSis === 'function') {
            window.cargarConfMenuSis();
            return;
        }
    }

    if (typeof renderizarVistaModuloSis === 'function') {
        renderizarVistaModuloSis(subId, optEncontrada ? optEncontrada.title : "Módulo del sistema.");
    }
}

async function procesarCargaInicialSeccionSis(event) {
    if (!esDepartamentoCirnosisActivo(event)) return;

    const estado = leerEstadoRutaSis_(event);
    let seccion = estado.seccion || '';
    const folioPendiente = obtenerFolioReunionPendienteSis_();
    const debeAbrirReu = pedirAbrirReunionesSis_();
    const contenedor = obtenerContenedorSis_();

    escribirNsSis_('depto_activo', 'cirnosis');

    let mapaPermisos = await asegurarPermisosUsuarioSis();
    for (let i = 0; i < 10 && (!mapaPermisos || Object.keys(mapaPermisos).length === 0); i++) {
        await new Promise((r) => setTimeout(r, 150));
        mapaPermisos = await asegurarPermisosUsuarioSis();
    }

    if (!window.allSubModulosData || window.allSubModulosData.length === 0) {
        await cargarDatosDelSistema();
    }

    if (!seccion && debeAbrirReu) {
        const opciones = Array.isArray(window.cirnosisConfig?.options) ? window.cirnosisConfig.options : [];
        const opReu = opciones.find(o => {
            const idM = String(o.id || '').toLowerCase();
            const titM = String(o.title || '').toLowerCase();
            return String(o.id) === '3' || idM.includes('reun') || titM.includes('reunión') || titM.includes('reunion') || titM.includes('reuniones');
        });
        seccion = opReu ? String(opReu.id) : '3';
    }

    if (seccion) {
        if (!puedeVerSeccionSis_(seccion)) {
            mostrarAccesoRestringidoSis();
            return;
        }
        escribirNsSis_('submodulo_activo_cirnosis', seccion);
        configurarBotonRegresarSis_(true);
        ejecutarCargaSeccionSis(seccion, folioPendiente);
    } else {
        borrarNsSis_('submodulo_activo_cirnosis');
        borrarNsSis_('submoduloActivoId');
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