// ============================================================================
// ambiente.js - Detección automática + respaldo manual (PREV / PROD)
// ============================================================================
(function () {
    const MODO_AMBIENTE = "AUTO";

    const CONFIG_AMBIENTES = {
        PREV: {
            codigo: "PREV",
            esPrevio: true,
            etiquetaCorta: "PREVIO",
            etiquetaFooter: "Previo",
            appsScriptUrl: "https://script.google.com/macros/s/AKfycbxCHnQUUDwzdyxkzY9ZzpzGtdWlfTkfBBS0ht6UdHD-ptwiRM1cP6Ilr_ZpHbDg_RhNTw/exec",
            loginUrl: "https://api.srinifapcirno.dpdns.org/api/login",
            apiToken: "S3rv3r5R1n1fa9",
            database: "PrevSRInifapCIRNO",
            githubRepo: "soportecirnoroeste-dot/SRInifapCIRNOPrev"
        },
        PROD: {
            codigo: "PROD",
            esPrevio: false,
            etiquetaCorta: "",
            etiquetaFooter: "Productivo",
            appsScriptUrl: "https://script.google.com/macros/s/AKfycbyZRiloQ-1PS_E7zXAGwXu8RYmtQmdXy9I4ZWV9VN7SSymleDpGc7VqXWeX8oUfab_fNg/exec",
            loginUrl: "https://api.srinifapcirno.dpdns.org/api/login",
            apiToken: "S3rv3r5R1n1fa9",
            database: "SRInifapCIRNO",
            githubRepo: "soportecirnoroeste-dot/SRInifap"
        }
    };

    function resolverAmbiente() {
        if (MODO_AMBIENTE === "PREV" || MODO_AMBIENTE === "PROD") {
            return MODO_AMBIENTE;
        }
        const ruta = (window.location.pathname || "").toLowerCase();
        const host = (window.location.hostname || "").toLowerCase();

        if (
            ruta.includes("srinifapcirnoprev") ||
            ruta.includes("prev") ||
            host === "localhost" ||
            host === "127.0.0.1"
        ) {
            return "PREV";
        }
        return "PROD";
    }

    const ambienteDetectado = resolverAmbiente();
    const cfg = CONFIG_AMBIENTES[ambienteDetectado] || CONFIG_AMBIENTES.PROD;
    window.SRIAmbiente = Object.freeze(cfg);

    window.aplicarSenuelosAmbiente = function () {
        const amb = window.SRIAmbiente;
        if (!amb) return;

        const elAnio = document.getElementById("anio-actual");
        if (elAnio) elAnio.textContent = String(new Date().getFullYear());

        const badgeLogin = document.getElementById("badge-ambiente-login");
        if (badgeLogin) {
            if (amb.esPrevio && amb.etiquetaCorta) {
                badgeLogin.textContent = amb.etiquetaCorta;
                badgeLogin.classList.remove("hidden");
            } else {
                badgeLogin.textContent = "";
                badgeLogin.classList.add("hidden");
            }
        }

        const badgeModal = document.getElementById("badge-ambiente-modal");
        if (badgeModal) {
            if (amb.esPrevio && amb.etiquetaCorta) {
                badgeModal.textContent = amb.etiquetaCorta;
                badgeModal.classList.remove("hidden");
            } else {
                badgeModal.textContent = "";
                badgeModal.classList.add("hidden");
            }
        }

        const elAmbFooter = document.getElementById("ambiente-footer");
        if (elAmbFooter) {
            elAmbFooter.textContent = amb.etiquetaFooter;
        }

        const elFecha = document.getElementById("fecha-actualizacion");
        if (elFecha) {
            const formatearFechaHora = (fechaObj) =>
                fechaObj.toLocaleString("es-MX", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit"
                });

            fetch(`https://api.github.com/repos/${amb.githubRepo}/commits?per_page=1`)
                .then((res) => (res.ok ? res.json() : Promise.reject()))
                .then((commits) => {
                    const iso = commits?.[0]?.commit?.committer?.date;
                    const fecha = iso ? new Date(iso) : new Date(document.lastModified);
                    elFecha.textContent = !isNaN(fecha) ? formatearFechaHora(fecha) : "03/12/2026, 11:00 a.m.";
                })
                .catch(() => {
                    const fallback = new Date(document.lastModified);
                    elFecha.textContent = !isNaN(fallback) ? formatearFechaHora(fallback) : "03/12/2026, 11:00 a.m.";
                });
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", window.aplicarSenuelosAmbiente);
    } else {
        window.aplicarSenuelosAmbiente();
    }
})();