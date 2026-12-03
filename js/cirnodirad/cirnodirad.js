// js/cirnodirad.js
window.cirnodiradConfig = {
    deptoKey: "cirnodirad",
    claveDep: "1",
    subtitle: "Supervisión general, toma de decisiones estratégicas y vinculación institucional.",
    options: [
        { id: "dashboard", title: "Resumen", icon: "📊", action: "cargarDashboardDir()" },
        { id: "proyectos", title: "Proyectos", icon: "🚀", action: "cargarProyectosDir()" },
        { id: "agenda", title: "Agenda", icon: "📅", action: "cargarAgendaDir()" },
        { id: "reportes", title: "Reportes", icon: "📈", action: "cargarReportesDir()" },
        { id: "normativa", title: "Normativa", icon: "⚖️", action: "cargarNormativaDir()" },
        { id: "generar-oficios", title: "Generar Oficios", icon: "✍️", action: "cargarGenerarOficiosDir()" }
    ]
};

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
    if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') return true;
    const mapa = typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {};
    if (!mapa || Object.keys(mapa).length === 0) return true;
    return window.AppPermisos.puedeVerSubmodulo(window.cirnodiradConfig.claveDep, seccionId);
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

    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar('submodulo', 'cirnodirad');
    }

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