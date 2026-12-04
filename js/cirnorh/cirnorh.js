// ==========================================
// PUENTES GLOBALES PARA EL ROUTER DE LA APP (CIRNORH)
// ==========================================
window.manejarAccionSeccion_cirnorh = function (idOpt) {
    manejarAccionSeccionRh(idOpt);
};

window.manejarAccionSeccionCirnorh = function (idOpt) {
    manejarAccionSeccionRh(idOpt);
};

function obtenerClaveCacheRh_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
        return window.SistemaGlobal.obtenerClaveCache_();
    }
    let usr = {};
    try { usr = JSON.parse(localStorage.getItem('usuarioActivo') || '{}'); } catch (e) {}
    const emp = String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || usr.SRIEmpNum || 'anon').trim();
    const reg = String(usr.SRIRegId || localStorage.getItem('session_regId') || 'sinreg').trim();
    return `${emp}_${reg}`;
}

function obtenerEmpSesionRh_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
        return window.SistemaGlobal.obtenerNumeroEmpleadoActual();
    }
    return String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || '').trim();
}

// ==========================================
// CARGA Y PERSISTENCIA INTELIGENTE (SQL + LOCALSTORAGE)
// ==========================================
async function cargarDatosDelSistema(forzarRed = false) {
    if (!forzarRed && Array.isArray(window.allSubModulosData) && window.allSubModulosData.length > 0) {
        return {
            success: true,
            submodulos: window.allSubModulosData
        };
    }

    const claveCache = obtenerClaveCacheRh_();

    try {
        const cacheLocal = localStorage.getItem(`sistema_cache_datos_${claveCache}`) || localStorage.getItem('sistema_cache_datos');
        if (!forzarRed && cacheLocal) {
            const datosParseados = JSON.parse(cacheLocal);
            const listaSubmodulos = datosParseados.submodulos || datosParseados.departamentos || datosParseados.data || [];
            if (Array.isArray(listaSubmodulos) && listaSubmodulos.length > 0) {
                window.datosSession = datosParseados;
                window.datosSistema = {
                    success: true,
                    submodulos: listaSubmodulos
                };
                window.allSubModulosData = listaSubmodulos;
                if (Array.isArray(datosParseados.departamentos) && datosParseados.departamentos.length > 0) {
                    window.allModulosData = datosParseados.departamentos;
                }
                return window.datosSistema;
            }
        }
    } catch (err) {
        console.warn("⚠️ No se pudo leer la caché local:", err);
    }

    try {
        let respuesta = null;
        const empSesion = obtenerEmpSesionRh_();
        const extraSesion = empSesion ? { empAutor: empSesion, noEmpleadoSesion: empSesion, usuario: empSesion } : {};

        if (window.API && typeof window.API.getSistemaDatos === 'function') {
            respuesta = await window.API.getSistemaDatos(extraSesion);
        } else if (typeof window.callAppsScript === 'function') {
            respuesta = await window.callAppsScript('getSistemaDatos', extraSesion);
        }

        if (respuesta && (respuesta.success || respuesta.submodulos || respuesta.departamentos)) {
            const listaSubmodulos = respuesta.submodulos || respuesta.departamentos || respuesta.data || [];

            window.datosSession = respuesta;
            window.datosSistema = {
                success: true,
                submodulos: listaSubmodulos
            };
            window.allSubModulosData = listaSubmodulos;
            if (Array.isArray(respuesta.departamentos) && respuesta.departamentos.length > 0) {
                window.allModulosData = respuesta.departamentos;
            }

            try {
                localStorage.setItem(`sistema_cache_datos_${claveCache}`, JSON.stringify(respuesta));
                localStorage.setItem(`sistema_cache_tiempo_${claveCache}`, String(new Date().getTime()));
            } catch (err) {
                console.warn("⚠️ No se pudo guardar la caché local:", err);
            }

            return window.datosSistema;
        }
    } catch (e) {
        console.warn("⚠️ La red falló o la petición a SQL no respondió.", e);
    }

    return { success: false, submodulos: [] };
}

// ==========================================
// CONFIGURACIÓN OFICIAL
// ==========================================
window.cirnorhConfig = {
    deptoKey: "cirnorh",
    claveDep: "5",
    subtitle: "Gestión de personal, incidencias, nómina y desarrollo humano.",
    icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-handshake"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/></svg>`,

    get options() {
        if (window.AppConfigUtils && typeof window.AppConfigUtils.crearOpcionesDinamicas === 'function') {
            return window.AppConfigUtils.crearOpcionesDinamicas(this.claveDep, this.deptoKey);
        }
        return [];
    }
};

window.cirnorh = window.cirnorhConfig;

// ==========================================
// FUNCIONES DE ACCIÓN Y CARGA DE SECCIONES (RH)
// ==========================================
function obtenerContenedorRh_() {
    return document.getElementById('app-container') || document.querySelector('main') || document.body;
}

function puedeVerSeccionRh_(idOpt) {
    if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') return true;
    const mapa = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
    if (!mapa || Object.keys(mapa).length === 0) return false;
    return window.AppPermisos.puedeVerSubmodulo(window.cirnorhConfig.claveDep, idOpt);
}

function manejarAccionSeccionRh(idOpt) {
    if (!idOpt) return;
    localStorage.setItem('submoduloActivoId', String(idOpt));
    sessionStorage.setItem('submoduloActivoId', String(idOpt));

    if (!puedeVerSeccionRh_(idOpt)) {
        const cont = obtenerContenedorRh_();
        if (cont) cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        return;
    }

    if (typeof window.manejarAccionSeccionGenerica === 'function') {
        window.manejarAccionSeccionGenerica(idOpt);
    } else {
        const urlParams = new URLSearchParams(window.location.search);
        const deptoActual = urlParams.get('depto') || 'cirnorh';
        const nuevaUrl = `main.html?depto=${deptoActual}&seccion=${idOpt}`;

        window.history.pushState({ seccion: idOpt }, '', nuevaUrl);
        sessionStorage.setItem(`submodulo_activo_${deptoActual}`, String(idOpt));
        ejecutarCargaSeccionRh(idOpt);
    }
}

function ejecutarCargaSeccionRh(idOpt) {
    if (!puedeVerSeccionRh_(idOpt)) {
        const cont = obtenerContenedorRh_();
        if (cont) cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        return;
    }

    const configDepto = window.cirnorhConfig;
    const opciones = configDepto.options || [];
    let optEncontrada = opciones.find(o => String(o.id) === String(idOpt));

    if (!optEncontrada && window.allSubModulosData && Array.isArray(window.allSubModulosData)) {
        const subModEncontrado = window.allSubModulosData.find(s =>
            String(s.SRISubMId ?? s.id ?? s.clave ?? s.seccion) === String(idOpt)
        );
        if (subModEncontrado) {
            optEncontrada = {
                title: subModEncontrado.SRISubMDes || subModEncontrado.SRIModNom || subModEncontrado.nombre || subModEncontrado.titulo || subModEncontrado.descripcion
            };
        }
    }

    let tituloFallback = "Módulo de Recursos Humanos";
    const idMinus = String(idOpt).toLowerCase();
    if (idMinus.includes('personal') || idMinus === 'per' || idMinus === '1') {
        tituloFallback = "Personal";
    } else if (idMinus.includes('asistencia') || idMinus.includes('asis') || idMinus === 'biometrico' || idMinus === '2') {
        tituloFallback = "Control Asistencia";
    } else if (idMinus.includes('vacaciones') || idMinus === '3') {
        tituloFallback = "Vacaciones";
    } else if (idMinus.includes('oficios') || idMinus === '4') {
        tituloFallback = "Oficios";
    }

    const tituloFinal = (optEncontrada && optEncontrada.title) ? optEncontrada.title : tituloFallback;

    if (idMinus.includes('personal') || idMinus === 'per' || idMinus === '1' || tituloFinal.toLowerCase().includes('personal')) {
        if (typeof cargarPersonalRh === 'function') {
            cargarPersonalRh(true);
        } else {
            renderizarVistaModuloRh(idOpt, tituloFinal);
        }
    } else if (idMinus.includes('asistencia') || idMinus.includes('asis') || idMinus === 'biometrico' || idMinus === '2' || tituloFinal.toLowerCase().includes('asistencia')) {
        cargarAsistenciaRh();
    } else {
        renderizarVistaModuloRh(idOpt, tituloFinal);
    }
}

function cargarAsistenciaRh() {
    const urlActual = new URL(window.location);
    if (urlActual.searchParams.get('seccion') !== 'asistencia') {
        urlActual.searchParams.set('seccion', 'asistencia');
        window.history.replaceState({ seccion: 'asistencia' }, '', urlActual);
    }

    sessionStorage.setItem('seccion_activa_actual', 'asistencia');

    if (typeof window.RhAsisCasc !== 'undefined' && window.RhAsisCasc.mostrarVistaBiometrico) {
        window.RhAsisCasc.mostrarVistaBiometrico();
    } else if (typeof cargarVistaBiometrico === 'function') {
        cargarVistaBiometrico();
    }

    const deptoActual = new URLSearchParams(window.location.search).get('depto') || 'cirnorh';
    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar('submodulo', deptoActual);
    }
}

function renderizarVistaModuloRh(idOpt, tituloModulo) {
    const contenedor = obtenerContenedorRh_();
    const nombreCortoActual = new URLSearchParams(window.location.search).get('depto') || 'cirnorh';

    if (contenedor) {
        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('submodulo', nombreCortoActual);
        }

        contenedor.innerHTML = `
            <section class="bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 mb-8 animate-fade-in">
                <div class="flex items-center gap-3 mb-6 pb-4 border-b border-stone-100">
                    <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center">
                        <svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M18 21a8 8 0 0 0-16 0'/><circle cx='10' cy='8' r='5'/><path d='M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3'/></svg>
                    </div>
                    <div>
                        <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">${tituloModulo}</h3>
                    </div>
                </div>
                <div id="contenido-submodulo-dinamico" class="w-full space-y-6">
                    <div class="p-6 rounded-xl border border-dashed border-stone-200 bg-stone-50 text-center">
                        <p class="text-xs text-stone-500 font-medium">Área de trabajo para: ${tituloModulo}</p>
                    </div>
                </div>
            </section>
        `;
    }
}

async function procesarCargaInicialSeccionRh(event) {
    const urlParams = new URLSearchParams(window.location.search);
    const seccion = event && event.state && 'seccion' in event.state
        ? event.state.seccion
        : urlParams.get('seccion');
    const depto = urlParams.get('depto') || 'cirnorh';
    const contenedor = obtenerContenedorRh_();

    if (!window.allSubModulosData || window.allSubModulosData.length === 0) {
        await cargarDatosDelSistema();
    }

    if (seccion) {
        sessionStorage.setItem(`submodulo_activo_${depto}`, String(seccion));
        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('submodulo', depto);
        }
        ejecutarCargaSeccionRh(seccion);
    } else {
        sessionStorage.removeItem(`submodulo_activo_${depto}`);
        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('principal', depto);
        }

        if (contenedor) contenedor.innerHTML = '';

        if (typeof window.cargarMenuDepartamento === 'function') {
            window.cargarMenuDepartamento();
        } else if (typeof window.restaurarMenuDepto === 'function') {
            window.restaurarMenuDepto(depto);
        }
    }

    if (contenedor) {
        contenedor.style.transition = 'opacity 0.2s ease-in';
        contenedor.style.opacity = '1';
        contenedor.style.visibility = 'visible';
    }
}

window.addEventListener('popstate', (event) => {
    procesarCargaInicialSeccionRh(event);
});

window.cargarMenuDepartamento = function () {
    const contenedor = obtenerContenedorRh_();
    if (!contenedor) return;

    const tituloHeader = document.getElementById('header-depto-title');
    if (tituloHeader) {
        tituloHeader.textContent = 'SISTEMA REGIONAL INTERNO / RECURSOS HUMANOS';
    }

    const opciones = Array.isArray(window.cirnorhConfig?.options) ? window.cirnorhConfig.options : [];
    const opcionesVisibles = opciones.filter(opt => puedeVerSeccionRh_(opt.id));

    if (opcionesVisibles.length === 0) {
        contenedor.innerHTML = '<p class="text-xs text-stone-400 text-center py-8">No hay submódulos disponibles para este departamento.</p>';
        return;
    }

    const tarjetasHtml = opcionesVisibles.map(opt => {
        const tituloLimpio = String(opt.title || 'Módulo').trim();
        const descripcionCorta = `Módulo de gestión para ${tituloLimpio.toLowerCase()}.`;
        const iconoTarjeta = opt.icon || `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`;

        return `
            <div onclick="manejarAccionSeccion_cirnorh('${opt.id}')" role="button" tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();manejarAccionSeccion_cirnorh('${opt.id}');}"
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

    const iconoCabecera = window.cirnorhConfig?.icon || '';
    const subtituloCabecera = window.cirnorhConfig?.subtitle || 'Gestión de personal, incidencias, nómina y desarrollo humano.';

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

window.restaurarMenuDepto = function () {
    window.cargarMenuDepartamento();
};

document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const depto = (params.get('depto') || sessionStorage.getItem('depto_activo') || '').toLowerCase();
    if (window.location.pathname.includes('main.html') && depto === 'cirnorh') {
        setTimeout(() => {
            if (typeof procesarCargaInicialSeccionRh === 'function') {
                procesarCargaInicialSeccionRh({ state: null });
            }
        }, 120);
    }
});