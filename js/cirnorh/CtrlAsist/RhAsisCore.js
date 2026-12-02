// js/cirnorh/asistencia/RhAsisCore.js

function _fallbackRenderizarVistaModulo(claveModulo, subtitulo, tarjetas) {
    const contenedor = document.getElementById('app-container') || document.querySelector('main') || document.body;
    if (!contenedor) {
        console.warn("No se encontró contenedor para renderizar el módulo:", claveModulo);
        return;
    }

    const itemsHtml = (Array.isArray(tarjetas) ? tarjetas : []).map(item => {
        const accionSegura = String(item.action || "").replace(/"/g, '&quot;');
        return `
            <div class="bg-white rounded-2xl border border-stone-200 p-5 shadow-xs flex flex-col justify-between gap-4">
                <div>
                    <h4 class="font-bold text-stone-800 text-sm uppercase tracking-wide">${item.titulo || ""}</h4>
                    <p class="text-xs text-stone-500 mt-1">${item.desc || ""}</p>
                </div>
                <div>
                    <button type="button" onclick="${accionSegura}"
                        class="px-4 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition cursor-pointer">
                        Abrir
                    </button>
                </div>
            </div>
        `;
    }).join("");

    contenedor.innerHTML = `
        <div class="space-y-6 animate-fade-in pb-10">
            <div class="bg-white rounded-2xl shadow-sm border border-stone-200 p-6">
                <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">${String(claveModulo || "MÓDULO").toUpperCase()}</h3>
                <p class="text-xs text-stone-500 mt-1">${subtitulo || ""}</p>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                    ${itemsHtml}
                </div>
            </div>
        </div>
    `;
}

function cargarAsistenciaRh() {
    const tarjetas = [
        {
            titulo: "CARGA DE DATOS BIOMÉTRICO",
            desc: "Importación masiva de checadas (TXT/CSV/Excel) del dispositivo físico.",
            action: "RhAsisCasc.mostrarVistaBiometrico()"
        },
        {
            titulo: "CONTROL DE RETARDOS",
            desc: "Monitoreo y acumulación quincenal de entradas tarde.",
            action: "RhAsisCasc.mostrarControlRetardos()"
        },
        {
            titulo: "JUSTIFICANTES MÉDICOS",
            desc: "Carga y validación de incapacidades o permisos oficiales.",
            action: "RhAsisCasc.mostrarModalJustificante()"
        },
        {
            titulo: "REPORTE DE ASISTENCIA",
            desc: "Generación de listas de asistencia globales por centro.",
            action: "RhAsisCasc.mostrarReporteGlobal()"
        }
    ];

    if (typeof window.renderizarVistaModulo === "function") {
        window.renderizarVistaModulo('asistencia', "Registro de retardos, faltas, permisos y justificantes.", tarjetas);
    } else if (typeof renderizarVistaModulo === "function") {
        renderizarVistaModulo('asistencia', "Registro de retardos, faltas, permisos y justificantes.", tarjetas);
    } else {
        _fallbackRenderizarVistaModulo('asistencia', "Registro de retardos, faltas, permisos y justificantes.", tarjetas);
    }
}

window.cargarAsistenciaRh = cargarAsistenciaRh;
window.RhAsisCore = {
    init: function () {
        cargarAsistenciaRh();
    }
};