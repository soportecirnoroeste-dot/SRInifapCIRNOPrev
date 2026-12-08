/**
 * ============================================================================
 * api.js - Cliente Frontend (Login directo a backend / Resto a Apps Script)
 * ============================================================================
 */

const APPS_SCRIPT_URL =
    (window.SRIAmbiente && window.SRIAmbiente.appsScriptUrl) ||
    "https://script.google.com/macros/s/AKfycbxCHnQUUDwzdyxkzY9ZzpzGtdWlfTkfBBS0ht6UdHD-ptwiRM1cP6Ilr_ZpHbDg_RhNTw/exec";

const LOGIN_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.loginUrl) ||
    "https://mighty-gainesville-bobby-nationally.trycloudflare.com/api/login";

const API_TIMEOUT_MS = 25000;

/**
 * Obtiene la URL activa de Google Apps Script según el ambiente
 */
function obtenerUrlAppsScriptActual_() {
    return (window.SRIAmbiente && window.SRIAmbiente.appsScriptUrl) || APPS_SCRIPT_URL;
}

/**
 * Obtiene la URL activa del endpoint directo de login
 */
function obtenerUrlLoginActual_() {
    return (window.SRIAmbiente && window.SRIAmbiente.loginUrl) || LOGIN_API_URL;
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
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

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
            redirect: "follow",
            signal: controller.signal,
            headers: {
                "Content-Type": "text/plain;charset=utf-8"
            },
            body: JSON.stringify(bodyFinal)
        });

        if (!response.ok) {
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const rawText = await response.text();
        try {
            return JSON.parse(rawText);
        } catch (_) {
            throw new Error("La respuesta del servidor no es JSON válido.");
        }
    } catch (error) {
        const esTimeout = error?.name === "AbortError";
        const mensajeError = esTimeout
            ? "Tiempo de espera agotado al conectar con el servidor."
            : "Error de conexión con el servidor en la nube.";

        console.error(`Error al comunicarse con Google Apps Script [${action}]:`, error);
        return {
            success: false,
            message: mensajeError,
            error: error?.message || String(error)
        };
    } finally {
        clearTimeout(timerId);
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
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlLogin = obtenerUrlLoginActual_();
            const headers = {
                "Content-Type": "application/json"
            };

            const token = window.SRIAmbiente && window.SRIAmbiente.apiToken;
            if (token) {
                headers["x-api-token"] = token;
            }

            const database = window.SRIAmbiente && window.SRIAmbiente.database;

            const response = await fetch(urlLogin, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    usuario,
                    password,
                    ...(database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }

            const rawText = await response.text();
            try {
                return JSON.parse(rawText);
            } catch (_) {
                throw new Error("La respuesta del servidor no es JSON válido.");
            }
        } catch (error) {
            const esTimeout = error?.name === "AbortError";
            const mensajeError = esTimeout
                ? "Tiempo de espera agotado al conectar con el servidor."
                : "Error de conexión al iniciar sesión.";

            console.error("Error en API.login directo:", error);
            return {
                success: false,
                message: mensajeError,
                error: error?.message || String(error)
            };
        } finally {
            clearTimeout(timerId);
        }
    }
};

window.API = API;