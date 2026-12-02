/**
 * ============================================================================
 * api.js - Cliente Frontend para conectar con Google Apps Script
 * URL del Web App: https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec
 * ============================================================================
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec";

/**
 * Obtiene el número de empleado de la sesión activa (session_noEmp / usuarioActivo)
 */
function obtenerEmpSesionActual() {
    const storages = [sessionStorage, localStorage];

    for (const st of storages) {
        if (!st) continue;

        // 1. Revisar llave directa session_noEmp
        const noEmpDirecto = st.getItem("session_noEmp");
        if (noEmpDirecto && /^\d+$/.test(String(noEmpDirecto).trim())) {
            return String(noEmpDirecto).trim();
        }

        // 2. Revisar objeto usuarioActivo
        const rawActivo = st.getItem("usuarioActivo");
        if (rawActivo) {
            try {
                const obj = JSON.parse(rawActivo);
                const cand = obj?.SRIEmpNum || obj?.noEmpleado || obj?.numEmp;
                if (cand && /^\d+$/.test(String(cand).trim())) {
                    return String(cand).trim();
                }
            } catch (_) {}
        }
    }
    return "";
}

/**
 * Función genérica para enviar peticiones POST a Google Apps Script
 */
async function callAppsScript(action, payload = {}) {
    try {
        const empSesion = obtenerEmpSesionActual();
        const bodyFinal = {
            action,
            ...(empSesion ? { empAutor: empSesion, noEmpleadoSesion: empSesion } : {}),
            ...payload
        };

        const response = await fetch(APPS_SCRIPT_URL, {
            method: "POST",
            mode: "cors",
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(bodyFinal)
        });

        if (!response.ok) {
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const result = await response.json();
        return result;
    } catch (error) {
        console.error("Error al comunicarse con Google Apps Script:", error);
        return {
            success: false,
            message: "Error de conexión con el servidor en la nube.",
            error: error.message
        };
    }
}

/**
 * ==========================================
 * MÉTODOS DE LA API (Endpoints del Cliente)
 * ==========================================
 */

const API = {
    async checkHealth() {
        return await callAppsScript("health");
    },
    async getSistemaDatos() {
        return await callAppsScript("getSistemaDatos");
    },
    async login(usuario, password) {
        return await callAppsScript("login", { usuario, password });
    }
};

window.API = API;