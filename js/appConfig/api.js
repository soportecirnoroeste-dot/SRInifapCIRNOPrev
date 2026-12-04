/**
 * ============================================================================
 * api.js - Cliente Frontend para conectar con Google Apps Script
 * ============================================================================
 */

const APPS_SCRIPT_URL =
    (window.SRIAmbiente && window.SRIAmbiente.appsScriptUrl) ||
    "https://script.google.com/macros/s/AKfycbxCHnQUUDwzdyxkzY9ZzpzGtdWlfTkfBBS0ht6UdHD-ptwiRM1cP6Ilr_ZpHbDg_RhNTw/exec";

/**
* Obtiene el número de empleado de la sesión activa (session_noEmp / usuarioActivo)
*/
function obtenerUrlAppsScriptActual_() {
    return (window.SRIAmbiente && window.SRIAmbiente.appsScriptUrl) || APPS_SCRIPT_URL_FALLBACK;
}

/**
 * Obtiene el número de empleado de la sesión activa (session_noEmp / usuarioActivo)
 */
function obtenerEmpSesionActual() {
    const storages = [sessionStorage, localStorage];

    for (const st of storages) {
        if (!st) continue;

        const noEmpDirecto = st.getItem("session_noEmp");
        if (noEmpDirecto && /^\d+$/.test(String(noEmpDirecto).trim())) {
            return String(noEmpDirecto).trim();
        }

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
        const urlDestino = obtenerUrlAppsScriptActual_();
        const empSesion = obtenerEmpSesionActual();
        const datosPayload = (payload && typeof payload === "object") ? payload : {};

        const bodyFinal = {
            action,
            ...(empSesion ? {
                empAutor: empSesion,
                noEmpleadoSesion: empSesion,
                usuario: datosPayload.usuario || empSesion
            } : {}),
            ...datosPayload
        };

        const response = await fetch(urlDestino, {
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
    async getSistemaDatos(extra = {}) {
        return await callAppsScript("getSistemaDatos", extra);
    },
    async login(usuario, password) {
        return await callAppsScript("login", { usuario, password });
    }
};