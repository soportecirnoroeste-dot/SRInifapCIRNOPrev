// ==========================================
// ROUTER PROTEGIDO Y VISTAS (CIRNOOF)
// ==========================================
const ROUTE_PREFIX_OFI_ = 'sri_';
const ROUTE_SALT_OFI_ = 'CIRNO2026';

function cifrarRutaInternaOfi_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnoofConfig?.claveDep || '2').trim();
    const subLimpio = subId ? String(subId).trim() : '';
    const crudo = subLimpio ? `${depLimpio}:${subLimpio}` : `${depLimpio}`;

    const bytes = new TextEncoder().encode(crudo);
    const keyBytes = new TextEncoder().encode(ROUTE_SALT_OFI_);
    const xorBytes = bytes.map((b, i) => b ^ keyBytes[i % keyBytes.length]);

    let bin = '';
    xorBytes.forEach(b => { bin += String.fromCharCode(b); });
    const b64Url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${ROUTE_PREFIX_OFI_}${b64Url}`;
}

function descifrarRutaInternaOfi_(tokenHash) {
    try {
        const limpio = String(tokenHash || '').replace(/^#\/?/, '').trim();
        if (!limpio.startsWith(ROUTE_PREFIX_OFI_)) return null;

        let b64 = limpio.slice(ROUTE_PREFIX_OFI_.length).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';

        const bin = atob(b64);
        const xorBytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        const keyBytes = new TextEncoder().encode(ROUTE_SALT_OFI_);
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

function construirUrlProtegidaOfi_(subId = '') {
    const claveDepOfi = String(window.cirnoofConfig?.claveDep || '2').trim();
    return `main.html#${cifrarRutaInternaOfi_(claveDepOfi, subId)}`;
}

function leerEstadoRutaOfi_(event) {
    const claveDepOfi = String(window.cirnoofConfig?.claveDep || '2').trim();

    if (event && event.state && event.state.depto === 'cirnoof') {
        return {
            depto: 'cirnoof',
            claveDep: claveDepOfi,
            seccion: event.state.seccion ? String(event.state.seccion).trim() : ''
        };
    }

    const desdeHash = descifrarRutaInternaOfi_(window.location.hash);
    if (desdeHash && (desdeHash.claveDep === claveDepOfi || desdeHash.claveDep.toLowerCase() === 'cirnoof')) {
        return {
            depto: 'cirnoof',
            claveDep: claveDepOfi,
            seccion: desdeHash.seccion ? String(desdeHash.seccion).trim() : ''
        };
    }

    const params = new URLSearchParams(window.location.search);
    const deptoQuery = (params.get('depto') || sessionStorage.getItem('depto_activo') || localStorage.getItem('depto_activo_actual') || '').toLowerCase().trim();
    return {
        depto: deptoQuery || '',
        claveDep: claveDepOfi,
        seccion: (params.get('seccion') || '').trim()
    };
}

function esDepartamentoCirnoofActivo_(event = null) {
    return leerEstadoRutaOfi_(event).depto === 'cirnoof';
}

function configurarBotonRegresarOfi_(haySeccionActiva) {
    const btnRegresar = document.getElementById('btn-regresar');
    if (btnRegresar) {
        if (haySeccionActiva) {
            const urlMenu = construirUrlProtegidaOfi_('');
            btnRegresar.setAttribute('href', urlMenu);
            btnRegresar.onclick = function (e) {
                e.preventDefault();
                window.history.pushState({ depto: 'cirnoof', seccion: null }, '', urlMenu);
                procesarCargaInicialSeccionOfi({ state: { depto: 'cirnoof', seccion: null } });
            };
        } else {
            btnRegresar.setAttribute('href', 'index.html');
            btnRegresar.onclick = null;
        }
    }

    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar(haySeccionActiva ? 'submodulo' : 'principal', 'cirnoof');
    }
}

window.cirnoofConfig = {
    deptoKey: "cirnoof",
    claveDep: "2",
    subtitle: "Control centralizado de correspondencia, folios y documentación oficial.",
    icon: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-mailbox-icon lucide-mailbox"><path d="M22 17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9.5C2 7 4 5 6.5 5H18c2.2 0 4 1.8 4 4v8Z"/><polyline points="15,9 18,9 18,11"/><path d="M6.5 5C9 5 11 7 11 9.5V17a2 2 0 0 1-2 2"/><line x1="6" x2="7" y1="10" y2="10"/></svg>`,
    options: [
        {
            id: "recibidos",
            title: "Recibidos",
            icon: "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242'/><path d='M12 12v9'/><path d='m8 17 4 4 4-4'/></svg>",
            action: "manejarAccionSeccion_cirnoof('recibidos')"
        },
        {
            id: "emitidos",
            title: "Emitidos",
            icon: "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242'/><path d='M12 21v-9'/><path d='m16 16-4-4-4 4'/></svg>",
            action: "manejarAccionSeccion_cirnoof('emitidos')"
        },
        {
            id: "pendientes",
            title: "Pendientes",
            icon: "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/></svg>",
            action: "manejarAccionSeccion_cirnoof('pendientes')"
        },
        {
            id: "busqueda",
            title: "Buscar Folio",
            icon: "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><circle cx='11' cy='11' r='8'/><path d='m21 21-4.3-4.3'/></svg>",
            action: "manejarAccionSeccion_cirnoof('busqueda')"
        },
        {
            id: "nuevo",
            title: "Nuevo Oficio",
            icon: "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M5 12h14'/><path d='M12 5v14'/></svg>",
            action: "manejarAccionSeccion_cirnoof('nuevo')"
        }
    ]
};

window.cirnoof = window.cirnoofConfig;

function obtenerContenedorOfi_() {
    return document.getElementById('app-container') || document.querySelector('main') || document.body;
}

function puedeAccederOfi_(idOpt) {
    if (!idOpt) return false;
    if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') return true;
    const mapa = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
    if (!mapa || Object.keys(mapa).length === 0) return false;
    return window.AppPermisos.puedeVerSubmodulo(String(window.cirnoofConfig.claveDep), String(idOpt));
}

function cargarRecibidosOfiGen() {
    renderizarVistaModuloOfi('recibidos', "Listado general de documentos oficiales ingresados a la institución.");
}

function cargarEmitidosOfiGen() {
    renderizarVistaModuloOfi('emitidos', "Registro y seguimiento de salidas de correspondencia y circulares.");
}

function cargarPendientesOfiGen() {
    renderizarVistaModuloOfi('pendientes', "Seguimiento de turnos y respuestas pendientes por área.");
}

function cargarBusquedaOfiGen() {
    renderizarVistaModuloOfi('busqueda', "Localiza rápidamente documentos por número de folio, emisor o asunto.");
}

function cargarNuevoOfiGen() {
    renderizarVistaModuloOfi('nuevo', "Formulario de captura para alta y asignación de folios oficiales.");
}

function renderizarVistaModuloOfi(idOpt, descripcion) {
    const subId = String(idOpt || '').trim();
    const contenedor = obtenerContenedorOfi_();
    if (!contenedor) return;

    if (!puedeAccederOfi_(subId)) {
        contenedor.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        return;
    }

    const opt = window.cirnoofConfig.options.find(o => o.id === subId);
    if (opt) {
        configurarBotonRegresarOfi_(true);

        contenedor.innerHTML = `
            <section class="bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 mb-8 animate-fade-in">
                <div class="flex items-center gap-3 mb-6 pb-4 border-b border-stone-100">
                    <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center">
                        ${opt.icon}
                    </div>
                    <div>
                        <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">${opt.title} - Oficialía</h3>
                        <p class="text-xs text-stone-500">${descripcion}</p>
                    </div>
                </div>
                <div id="contenido-submodulo-dinamico" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4"></div>
            </section>
        `;
    }
}

function ejecutarCargaSeccionOfi_(idOpt) {
    const subId = String(idOpt || '').trim();
    const handlers = {
        'recibidos': cargarRecibidosOfiGen,
        'emitidos': cargarEmitidosOfiGen,
        'pendientes': cargarPendientesOfiGen,
        'busqueda': cargarBusquedaOfiGen,
        'nuevo': cargarNuevoOfiGen
    };
    if (typeof handlers[subId] === 'function') {
        handlers[subId]();
    } else {
        renderizarVistaModuloOfi(subId, "Gestión documental de oficialía.");
    }
}

window.manejarAccionSeccion_cirnoof = function (idOpt) {
    if (!idOpt) return;
    const subId = String(idOpt).trim();
    if (!puedeAccederOfi_(subId)) {
        const cont = obtenerContenedorOfi_();
        if (cont) {
            cont.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
        }
        return;
    }

    localStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submoduloActivoId', subId);
    sessionStorage.setItem('submodulo_activo_cirnoof', subId);

    const urlBaseDepto = construirUrlProtegidaOfi_('');
    const urlSubmodulo = construirUrlProtegidaOfi_(subId);

    if (!window.history.state || window.history.state.depto !== 'cirnoof' || window.history.state.seccion !== null) {
        window.history.replaceState({ depto: 'cirnoof', seccion: null }, '', urlBaseDepto);
    }
    window.history.pushState({ depto: 'cirnoof', seccion: subId }, '', urlSubmodulo);

    ejecutarCargaSeccionOfi_(subId);
};

window.cargarMenuDepartamentoOfi = function () {
    if (!esDepartamentoCirnoofActivo_()) return;
    const contenedor = obtenerContenedorOfi_();
    if (!contenedor) return;

    const tituloHeader = document.getElementById('header-depto-title');
    if (tituloHeader) {
        tituloHeader.textContent = 'SISTEMA REGIONAL INTERNO / OFICIALÍA';
    }

    const opciones = Array.isArray(window.cirnoofConfig?.options) ? window.cirnoofConfig.options : [];
    const opcionesVisibles = opciones.filter(opt => puedeAccederOfi_(opt.id));

    if (opcionesVisibles.length === 0) {
        contenedor.innerHTML = '<p class="text-xs text-stone-400 text-center py-8">No hay submódulos disponibles para este departamento.</p>';
        return;
    }

    const tarjetasHtml = opcionesVisibles.map(opt => {
        const tituloLimpio = String(opt.title || 'Módulo').trim();
        const descripcionCorta = `Módulo de gestión para ${tituloLimpio.toLowerCase()}.`;
        const iconoTarjeta = opt.icon || '';

        return `
            <div onclick="manejarAccionSeccion_cirnoof('${opt.id}')" role="button" tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();manejarAccionSeccion_cirnoof('${opt.id}');}"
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

    contenedor.innerHTML = `
        <section class="bg-white rounded-3xl p-6 md:p-9 shadow-sm border border-stone-200/70 mb-8 animate-fade-in">
            <div class="flex items-start gap-4 pb-6 mb-7 border-b border-stone-100">
                <div class="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-6 [&>svg]:h-6">
                    ${window.cirnoofConfig.icon || ''}
                </div>
                <div>
                    <h3 class="font-extrabold text-[#16a34a] text-xl md:text-2xl uppercase tracking-wide leading-tight">
                        MENÚ DEL DEPARTAMENTO
                    </h3>
                    <p class="text-sm text-stone-500 mt-1">
                        ${window.cirnoofConfig.subtitle || ''}
                    </p>
                </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                ${tarjetasHtml}
            </div>
        </section>
    `;
};

async function procesarCargaInicialSeccionOfi(event) {
    if (!esDepartamentoCirnoofActivo_(event)) return;
    const estado = leerEstadoRutaOfi_(event);
    const seccion = estado.seccion || '';
    const contenedor = obtenerContenedorOfi_();

    sessionStorage.setItem('depto_activo', 'cirnoof');
    localStorage.setItem('depto_activo_actual', 'cirnoof');

    if (seccion) {
        sessionStorage.setItem('submodulo_activo_cirnoof', seccion);
        configurarBotonRegresarOfi_(true);
        ejecutarCargaSeccionOfi_(seccion);
    } else {
        sessionStorage.removeItem('submodulo_activo_cirnoof');
        sessionStorage.removeItem('submoduloActivoId');
        configurarBotonRegresarOfi_(false);
        if (contenedor) contenedor.innerHTML = '';
        window.cargarMenuDepartamentoOfi();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.addEventListener('popstate', (event) => {
    procesarCargaInicialSeccionOfi(event);
});

window.addEventListener('hashchange', () => {
    procesarCargaInicialSeccionOfi({ state: null });
});

document.addEventListener('DOMContentLoaded', () => {
    if (!window.location.pathname.includes('main.html')) return;
    const estado = leerEstadoRutaOfi_(null);
    if (estado.depto !== 'cirnoof') return;

    const urlMenu = construirUrlProtegidaOfi_('');
    const urlInicial = construirUrlProtegidaOfi_(estado.seccion);

    if (estado.seccion) {
        window.history.replaceState({ depto: 'cirnoof', seccion: null }, '', urlMenu);
        window.history.pushState({ depto: 'cirnoof', seccion: estado.seccion }, '', urlInicial);
    } else {
        window.history.replaceState({ depto: 'cirnoof', seccion: null }, '', urlMenu);
    }

    setTimeout(() => {
        procesarCargaInicialSeccionOfi({ state: { depto: 'cirnoof', seccion: estado.seccion || null } });
    }, 120);
});

function cifrarRutaInternaOfi_(claveDep, subId = '') {
    const depLimpio = String(claveDep || window.cirnoofConfig?.claveDep || '2').trim();
    if (window.SriRutaSegura && typeof window.SriRutaSegura.cifrar === 'function') {
        return window.SriRutaSegura.cifrar(depLimpio, subId);
    }
    return `sri_${btoa(subId ? `${depLimpio}:${subId}` : depLimpio)}`;
}

function descifrarRutaInternaOfi_(tokenHash) {
    if (window.SriRutaSegura && typeof window.SriRutaSegura.descifrar === 'function') {
        return window.SriRutaSegura.descifrar(tokenHash);
    }
    return null;
}