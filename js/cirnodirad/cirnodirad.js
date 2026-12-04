// ==========================================
// ROUTER PROTEGIDO Y VISTAS (CIRNODIRAD)
// ==========================================
const ROUTE_PREFIX_DIR_ = 'sri_';
const ROUTE_SALT_DIR_ = 'CIRNO2026';

function cifrarRutaInternaDir_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnodiradConfig?.claveDep || '1').trim();
    const subLimpio = subId ? String(subId).trim() : '';
    const crudo = subLimpio ? `${depLimpio}:${subLimpio}` : `${depLimpio}`;

    const bytes = new TextEncoder().encode(crudo);
    const keyBytes = new TextEncoder().encode(ROUTE_SALT_DIR_);
    const xorBytes = bytes.map((b, i) => b ^ keyBytes[i % keyBytes.length]);

    let bin = '';
    xorBytes.forEach(b => { bin += String.fromCharCode(b); });
    const b64Url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${ROUTE_PREFIX_DIR_}${b64Url}`;
}

function descifrarRutaInternaDir_(tokenHash) {
    try {
        const limpio = String(tokenHash || '').replace(/^#\/?/, '').trim();
        if (!limpio.startsWith(ROUTE_PREFIX_DIR_)) return null;

        let b64 = limpio.slice(ROUTE_PREFIX_DIR_.length).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';

        const bin = atob(b64);
        const xorBytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        const keyBytes = new TextEncoder().encode(ROUTE_SALT_DIR_);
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

function construirUrlProtegidaDir_(subId = '') {
    const claveDepDir = String(window.cirnodiradConfig?.claveDep || '1').trim();
    return `main.html#${cifrarRutaInternaDir_(claveDepDir, subId)}`;
}

function leerEstadoRutaDir_(event) {
    const claveDepDir = String(window.cirnodiradConfig?.claveDep || '1').trim();

    if (event && event.state && event.state.depto === 'cirnodirad') {
        return {
            depto: 'cirnodirad',
            claveDep: claveDepDir,
            seccion: event.state.seccion ? String(event.state.seccion).trim() : ''
        };
    }

    const desdeHash = descifrarRutaInternaDir_(window.location.hash);
    if (desdeHash && (desdeHash.claveDep === claveDepDir || desdeHash.claveDep.toLowerCase() === 'cirnodirad')) {
        return {
            depto: 'cirnodirad',
            claveDep: claveDepDir,
            seccion: desdeHash.seccion ? String(desdeHash.seccion).trim() : ''
        };
    }

    const params = new URLSearchParams(window.location.search);
    const deptoQuery = (params.get('depto') || sessionStorage.getItem('depto_activo') || localStorage.getItem('depto_activo_actual') || '').toLowerCase().trim();
    return {
        depto: deptoQuery || '',
        claveDep: claveDepDir,
        seccion: (params.get('seccion') || '').trim()
    };
}

function esDepartamentoCirnodiradActivo_(event = null) {
    return leerEstadoRutaDir_(event).depto === 'cirnodirad';
}

function configurarBotonRegresarDir_(haySeccionActiva) {
    const btnRegresar = document.getElementById('btn-regresar');
    if (btnRegresar) {
        if (haySeccionActiva) {
            const urlMenu = construirUrlProtegidaDir_('');
            btnRegresar.setAttribute('href', urlMenu);
            btnRegresar.onclick = function (e) {
                e.preventDefault();
                window.history.pushState({ depto: 'cirnodirad', seccion: null }, '', urlMenu);
                procesarCargaInicialSeccionDirAd({ state: { depto: 'cirnodirad', seccion: null } });
            };
        } else {
            btnRegresar.setAttribute('href', 'index.html');
            btnRegresar.onclick = null;
        }
    }

    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar(haySeccionActiva ? 'submodulo' : 'principal', 'cirnodirad');
    }
}

window.cirnodiradConfig = {
    deptoKey: "cirnodirad",
    claveDep: "1",
    subtitle: "Supervisión general, toma de decisiones estratégicas y vinculación institucional.",
    icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    options: [
        { id: "dashboard", title: "Resumen", icon: "📊", action: "manejarAccionSeccion_cirnodirad('dashboard')" },
        { id: "proyectos", title: "Proyectos", icon: "🚀", action: "manejarAccionSeccion_cirnodirad('proyectos')" },
        { id: "agenda", title: "Agenda", icon: "📅", action: "manejarAccionSeccion_cirnodirad('agenda')" },
        { id: "reportes", title: "Reportes", icon: "📈", action: "manejarAccionSeccion_cirnodirad('reportes')" },
        { id: "normativa", title: "Normativa", icon: "⚖️", action: "manejarAccionSeccion_cirnodirad('normativa')" },
        { id: "generar-oficios", title: "Generar Oficios", icon: "✍️", action: "manejarAccionSeccion_cirnodirad('generar-oficios')" }
    ]
};

window.cirnodirad = window.cirnodiradConfig;

function obtenerContenedorDirAd_() {
    return document.getElementById('app-container') || document.querySelector('main') || document.body;
}

function obtenerContextoRegionalDirAd_() {
    let usuarioObj = {};
    try {
        usuarioObj = JSON.parse(localStorage.getItem('usuarioActivo') || sessionStorage.getItem('usuarioActivo') || '{}');
    } catch (e) {}
    const regId = String(usuarioObj.SRIRegId || localStorage.getItem('session_regId') || '').trim();
    const regNom = String(usuarioObj.SRIRegNom || usuarioObj.regional || '').trim();
    return { regId, regNom };
}

function puedeAccederDirAd_(seccionId) {
    if (!seccionId) return false;
    if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') return true;
    const mapa = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
    if (!mapa || Object.keys(mapa).length === 0) return false;
    return window.AppPermisos.puedeVerSubmodulo(String(window.cirnodiradConfig.claveDep), String(seccionId));
}

function renderizarSeccionDirAd_(seccionId, titulo, subtitulo, extraHtml = '') {
    const cont = obtenerContenedorDirAd_();
    if (!cont) return;

    if (!puedeAccederDirAd_(seccionId)) {
        cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        return;
    }

    const { regId, regNom } = obtenerContextoRegionalDirAd_();
    const etiquetaReg = (regId && regNom) ? `${regId} - ${regNom}` : (regId || regNom || 'Regional activa');

    configurarBotonRegresarDir_(true);

    cont.innerHTML = `
        <div class="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm animate-fade-in">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 class="font-black text-stone-800 text-lg">${titulo}</h3>
                <span class="text-[11px] font-bold text-stone-500 uppercase">${etiquetaReg}</span>
            </div>
            <p class="text-xs text-stone-500">${subtitulo}</p>
            ${extraHtml}
        </div>
    `;
}

function cargarBienvenidaDirAd() {
    const nombreUsuario = localStorage.getItem('session_userName') || 'Usuario';
    const cont = obtenerContenedorDirAd_();
    if (!cont) return;
    configurarBotonRegresarDir_(false);
    cont.innerHTML = `
        <div class="bg-white rounded-2xl p-8 border border-stone-200 shadow-sm animate-fade-in">
            <div class="flex items-center gap-4 mb-6 pb-6 border-b border-stone-100">
                <div class="p-3 bg-stone-100 rounded-2xl text-2xl">🏢</div>
                <div>
                    <h2 class="font-black text-stone-900 text-2xl mb-1">👋 ¡Bienvenido/a, ${nombreUsuario}!</h2>
                    <p class="text-sm text-stone-600 max-w-xl">Te encuentras en el portal de la Dirección de Administración (CIRNODIRAD). Selecciona una opción para comenzar.</p>
                </div>
            </div>
            <p class="text-xs text-stone-400 italic text-center">Última actualización de datos: ${new Date().toLocaleDateString()}</p>
        </div>
    `;
}

function cargarDashboardDir() {
    renderizarSeccionDirAd_('dashboard', '📊 Resumen Ejecutivo y Estadísticas', 'Indicadores clave de desempeño y estatus general de la región.');
}

function cargarProyectosDir() {
    renderizarSeccionDirAd_('proyectos', '🚀 Proyectos Estratégicos', 'Seguimiento y avances de los proyectos prioritarios de investigación y operación.');
}

function cargarAgendaDir() {
    renderizarSeccionDirAd_('agenda', '📅 Agenda Institucional', 'Calendario de eventos, juntas directivas y compromisos de la dirección.');
}

function cargarReportesDir() {
    renderizarSeccionDirAd_('reportes', '📈 Reportes Gerenciales', 'Generación y consulta de informes consolidados para oficinas centrales.');
}

function cargarNormativaDir() {
    renderizarSeccionDirAd_('normativa', '⚖️ Normativa y Lineamientos', 'Políticas internas, manuales de procedimientos y marcos legales de operación.');
}

function cargarGenerarOficiosDir() {
    renderizarSeccionDirAd_(
        'generar-oficios',
        '✍️ Generación de Oficios - Dirección de Administración',
        'Elaboración y emisión de documentos oficiales firmados por la dirección.',
        `<div class="mt-4 p-4 bg-stone-50 rounded-xl border border-dashed border-stone-300 text-xs text-stone-400 text-center">
            Aquí irá el formulario o generador de documentos específico para Dirección.
        </div>`
    );
}

function ejecutarCargaSeccionDirAd_(idOpt) {
    const subId = String(idOpt || '').trim();
    if (!puedeAccederDirAd_(subId)) {
        const cont = obtenerContenedorDirAd_();
        if (cont) {
            cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        }
        return;
    }

    const handlers = {
        'dashboard': cargarDashboardDir,
        'proyectos': cargarProyectosDir,
        'agenda': cargarAgendaDir,
        'reportes': cargarReportesDir,
        'normativa': cargarNormativaDir,
        'generar-oficios': cargarGenerarOficiosDir
    };

    if (typeof handlers[subId] === 'function') {
        handlers[subId]();
    } else {
        renderizarSeccionDirAd_(subId, 'Módulo de Dirección', 'Gestión institucional.');
    }
}

window.manejarAccionSeccion_cirnodirad = function (idOpt) {
    if (!idOpt) return;
    const subId = String(idOpt).trim();
    if (!puedeAccederDirAd_(subId)) {
        const cont = obtenerContenedorDirAd_();
        if (cont) {
            cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        }
        return;
    }

    localStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submodulo_activo_cirnodirad', subId);

    const urlBaseDepto = construirUrlProtegidaDir_('');
    const urlSubmodulo = construirUrlProtegidaDir_(subId);

    if (!window.history.state || window.history.state.depto !== 'cirnodirad' || window.history.state.seccion !== null) {
        window.history.replaceState({ depto: 'cirnodirad', seccion: null }, '', urlBaseDepto);
    }
    window.history.pushState({ depto: 'cirnodirad', seccion: subId }, '', urlSubmodulo);

    ejecutarCargaSeccionDirAd_(subId);
};

window.cargarMenuDepartamentoDirAd = function () {
    if (!esDepartamentoCirnodiradActivo_()) return;
    const contenedor = obtenerContenedorDirAd_();
    if (!contenedor) return;

    const tituloHeader = document.getElementById('header-depto-title');
    if (tituloHeader) {
        tituloHeader.textContent = 'SISTEMA REGIONAL INTERNO / DIRECCIÓN';
    }

    const opciones = Array.isArray(window.cirnodiradConfig?.options) ? window.cirnodiradConfig.options : [];
    const opcionesVisibles = opciones.filter(opt => puedeAccederDirAd_(opt.id));

    if (opcionesVisibles.length === 0) {
        cargarBienvenidaDirAd();
        return;
    }

    const tarjetasHtml = opcionesVisibles.map(opt => {
        const tituloLimpio = String(opt.title || 'Módulo').trim();
        const descripcionCorta = `Módulo de gestión para ${tituloLimpio.toLowerCase()}.`;
        const iconoTarjeta = opt.icon || '📁';

        return `
            <div onclick="manejarAccionSeccion_cirnodirad('${opt.id}')" role="button" tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();manejarAccionSeccion_cirnodirad('${opt.id}');}"
                class="area-btn bg-white rounded-2xl p-6 border border-stone-200/80 hover:border-[#249444]/60 shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between text-left">
                <div class="flex items-center gap-3.5 mb-3">
                    <div class="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#249444] group-hover:bg-[#249444] group-hover:text-white transition-colors flex items-center justify-center shrink-0 text-lg [&>svg]:w-5 [&>svg]:h-5">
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

    contenedor.innerHTML = `
        <section class="bg-white rounded-3xl p-6 md:p-9 shadow-sm border border-stone-200/70 mb-8 animate-fade-in">
            <div class="flex items-start gap-4 pb-6 mb-7 border-b border-stone-100">
                <div class="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-6 [&>svg]:h-6">
                    ${window.cirnodiradConfig.icon || ''}
                </div>
                <div>
                    <h3 class="font-extrabold text-[#16a34a] text-xl md:text-2xl uppercase tracking-wide leading-tight">
                        MENÚ DEL DEPARTAMENTO
                    </h3>
                    <p class="text-sm text-stone-500 mt-1">
                        ${window.cirnodiradConfig.subtitle || ''}
                    </p>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                ${tarjetasHtml}
            </div>
        </section>
    `;
};

async function procesarCargaInicialSeccionDirAd(event) {
    if (!esDepartamentoCirnodiradActivo_(event)) return;
    const estado = leerEstadoRutaDir_(event);
    const seccion = estado.seccion || '';
    const contenedor = obtenerContenedorDirAd_();

    sessionStorage.setItem('depto_activo', 'cirnodirad');
    localStorage.setItem('depto_activo_actual', 'cirnodirad');

    if (seccion) {
        sessionStorage.setItem('submodulo_activo_cirnodirad', seccion);
        configurarBotonRegresarDir_(true);
        ejecutarCargaSeccionDirAd_(seccion);
    } else {
        sessionStorage.removeItem('submodulo_activo_cirnodirad');
        sessionStorage.removeItem('submoduloActivoId');
        configurarBotonRegresarDir_(false);
        if (contenedor) contenedor.innerHTML = '';
        window.cargarMenuDepartamentoDirAd();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('popstate', (event) => {
    procesarCargaInicialSeccionDirAd(event);
});

window.addEventListener('hashchange', () => {
    procesarCargaInicialSeccionDirAd({ state: null });
});

document.addEventListener('DOMContentLoaded', () => {
    if (!window.location.pathname.includes('main.html')) return;
    const estado = leerEstadoRutaDir_(null);
    if (estado.depto !== 'cirnodirad') return;

    const urlMenu = construirUrlProtegidaDir_('');
    const urlInicial = construirUrlProtegidaDir_(estado.seccion);

    if (estado.seccion) {
        window.history.replaceState({ depto: 'cirnodirad', seccion: null }, '', urlMenu);
        window.history.pushState({ depto: 'cirnodirad', seccion: estado.seccion }, '', urlInicial);
    } else {
        window.history.replaceState({ depto: 'cirnodirad', seccion: null }, '', urlMenu);
    }

    setTimeout(() => {
        procesarCargaInicialSeccionDirAd({ state: { depto: 'cirnodirad', seccion: estado.seccion || null } });
    }, 120);
});

function cifrarRutaInternaDir_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnodiradConfig?.claveDep || '1').trim();
    if (window.SriRutaSegura && typeof window.SriRutaSegura.cifrar === 'function') {
        return window.SriRutaSegura.cifrar(depLimpio, subId);
    }
    return `sri_${btoa(subId ? `${depLimpio}:${subId}` : depLimpio)}`;
}

function descifrarRutaInternaDir_(tokenHash) {
    if (window.SriRutaSegura && typeof window.SriRutaSegura.descifrar === 'function') {
        return window.SriRutaSegura.descifrar(tokenHash);
    }
    return null;
}