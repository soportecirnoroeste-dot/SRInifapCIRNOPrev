/**
 * ============================================================================
 * api.js - Cliente Frontend para conectar con Google Apps Script
 * URL del Web App: https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec
 * ============================================================================
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbylGqLUoXKuvvECfXPMxR4kszlDSsB2m65sQQRIaypnm-0C4CSBdQHT207vNQJtAzUj0Q/exec";

/**
 * Obtiene el número de empleado de la sesión activa desde storage
 */
function obtenerEmpSesionActual() {
    const fuentes = [sessionStorage, localStorage];
    const clavesObjeto = [
        "usuarioSesion",
        "sesionUsuario",
        "sesion",
        "usuario",
        "user",
        "datosUsuario",
        "sriUsuario",
        "sriSesion"
    ];
    const clavesDirectas = [
        "SRIEmpNum",
        "noEmpleado",
        "numEmp",
        "usuarioEmpNum",
        "idEmpleado"
    ];

    for (const storage of fuentes) {
        if (!storage) continue;

        for (const clave of clavesObjeto) {
            const raw = storage.getItem(clave);
            if (!raw) continue;
            try {
                const obj = JSON.parse(raw);
                const candidato =
                    obj?.SRIEmpNum ||
                    obj?.noEmpleado ||
                    obj?.numEmp ||
                    obj?.empNum ||
                    obj?.usuario?.SRIEmpNum ||
                    obj?.usuario?.noEmpleado;
                if (candidato) return String(candidato).trim();
            } catch (_) {
                // Si no es JSON, revisar si es un número directo
                if (/^\d+$/.test(String(raw).trim())) {
                    return String(raw).trim();
                }
            }
        }

        for (const clave of clavesDirectas) {
            const val = storage.getItem(clave);
            if (val && String(val).trim()) {
                return String(val).trim();
            }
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
            mode: "cors", // Importante para permitir peticiones cross-origin
            headers: {
                "Content-Type": "text/plain;charset=utf-8" // Usar text/plain evita bloqueos de preflight CORS en Apps Script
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
    /**
     * Verificar estado del sistema
     */
    async checkHealth() {
        return await callAppsScript("health");
    },

    /**
     * Obtener los datos del sistema (módulos, regiones, sitios, etc.)
     */
    async getSistemaDatos() {
        return await callAppsScript("getSistemaDatos");
    },

    /**
     * Ejemplo de función para el login de usuarios
     */
    async login(usuario, password) {
        return await callAppsScript("login", { usuario, password });
    }
};

// Exportar o hacer global para usarlo en tus otros scripts del frontend
window.API = API;