/**
 * ============================================================================
 * api.js - Cliente Frontend (Login, Puente SQL, Biométrico, CamposCentros,
 *          CatalogoGral y ChatyNotis directo a backend / Resto a GAS)
 * ============================================================================
 */
const APPS_SCRIPT_URL =
    (window.SRIAmbiente && window.SRIAmbiente.appsScriptUrl) ||
    "https://script.google.com/macros/s/AKfycbxCHnQUUDwzdyxkzY9ZzpzGtdWlfTkfBBS0ht6UdHD-ptwiRM1cP6Ilr_ZpHbDg_RhNTw/exec";

const LOGIN_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.loginUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/login";

const PUENTE_OPERACION_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.puenteOperacionUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/puente-operacion";

const BIOMETRICO_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.biometricoUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/biometrico";

const CAMPOS_CENTROS_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.camposCentrosUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/campos-centros";

const CATALOGO_GRAL_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.catalogoGralUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/catalogo-gral";

const CHAT_NOTIS_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.chatNotisUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/chat-notis";

const CTRL_PERMISOS_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.ctrlPermisosUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/ctrl-permisos";

const CNFG_MENU_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.cnfgMenuUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/cnfg-menu";

const PERSONAL_API_URL =
    (window.SRIAmbiente && window.SRIAmbiente.personalUrl) ||
    "https://api.srinifapcirno.dpdns.org/api/personal";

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
 * Obtiene la URL activa del endpoint directo de puente SQL (/api/puente-operacion)
 */
function obtenerUrlPuenteOperacionActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.puenteOperacionUrl) {
        return window.SRIAmbiente.puenteOperacionUrl;
    }
    const urlLogin = obtenerUrlLoginActual_();
    if (urlLogin && urlLogin.includes("/api/login")) {
        return urlLogin.replace("/api/login", "/api/puente-operacion");
    }
    return PUENTE_OPERACION_API_URL;
}

/**
 * Obtiene la URL activa del endpoint directo de biométrico (/api/biometrico)
 */
function obtenerUrlBiometricoActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.biometricoUrl) {
        return window.SRIAmbiente.biometricoUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/biometrico");
    }
    return BIOMETRICO_API_URL;
}

/**
 * Obtiene la URL activa del endpoint directo de campos y centros (/api/campos-centros)
 */
function obtenerUrlCamposCentrosActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.camposCentrosUrl) {
        return window.SRIAmbiente.camposCentrosUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/campos-centros");
    }
    return CAMPOS_CENTROS_API_URL;
}

/**
 * Obtiene la URL activa del endpoint directo de catálogo general (/api/catalogo-gral)
 */
function obtenerUrlCatalogoGralActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.catalogoGralUrl) {
        return window.SRIAmbiente.catalogoGralUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/catalogo-gral");
    }
    return CATALOGO_GRAL_API_URL;
}

/**
 * Helper: resuelve la URL activa del endpoint directo de chat y notificaciones (/api/chat-notis)
 */
function obtenerUrlChatNotisActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.chatNotisUrl) {
        return window.SRIAmbiente.chatNotisUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/chat-notis");
    }
    return CHAT_NOTIS_API_URL;
}

/**
 * Construye headers y base de datos para peticiones directas al backend local
 */
function obtenerContextoBackendDirecto_() {
    const headers = {
        "Content-Type": "application/json"
    };

    const token = window.SRIAmbiente && window.SRIAmbiente.apiToken;
    if (token) {
        headers["x-api-token"] = token;
    }

    const database = window.SRIAmbiente && window.SRIAmbiente.database;
    const ambiente = (window.SRIAmbiente && window.SRIAmbiente.nombre) || "PREV";

    return { headers, database, ambiente };
}

/**
 * Llama al endpoint directo /api/puente-operacion (OBTENER | CONSULTA | COMANDO)
 */
async function callPuenteOperacion(modo, { sqlTexto = null, ambiente = null, database = null } = {}) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        const ctx = obtenerContextoBackendDirecto_();
        const modoLimpio = String(modo || "").trim().toUpperCase();
        const dbElegida = database || ctx.database;
        const ambElegido = ambiente || ctx.ambiente;

        const response = await fetch(urlPuente, {
            method: "POST",
            mode: "cors",
            signal: controller.signal,
            headers: ctx.headers,
            body: JSON.stringify({
                modo: modoLimpio,
                sqlTexto,
                ambiente: ambElegido,
                ...(dbElegida ? { database: dbElegida } : {})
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
            : "Error de conexión con el puente SQL.";

        console.error(`Error en callPuenteOperacion [${modo}]:`, error);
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
 * Llama al endpoint directo /api/biometrico (GUARDAR | VERIFICAR | LISTAR_PLANO)
 */
async function callBiometricoDirecto(payload = {}) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
        const urlBio = obtenerUrlBiometricoActual_();
        const { headers, database } = obtenerContextoBackendDirecto_();
        const datos = (payload && typeof payload === "object") ? payload : {};

        const response = await fetch(urlBio, {
            method: "POST",
            mode: "cors",
            signal: controller.signal,
            headers,
            body: JSON.stringify({
                ...datos,
                accion: String(datos.accion || "").trim().toUpperCase(),
                ...(database && !datos.database ? { database } : {})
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
            : "Error de conexión con el módulo biométrico.";

        console.error("Error en callBiometricoDirecto:", error);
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
 * Llama al endpoint directo /api/chat-notis
 */
/**
 * Obtiene el ID de regional de la sesión activa (session_regId / SRIRegId / regId)
 */
function obtenerRegIdSesionActual_() {
    const storages = [sessionStorage, localStorage];

    for (const st of storages) {
        if (!st) continue;

        const regDirecto = st.getItem("session_regId") || st.getItem("sri_regId");
        if (regDirecto && /^\d+$/.test(String(regDirecto).trim())) {
            return parseInt(String(regDirecto).trim(), 10);
        }

        const rawActivo = st.getItem("usuarioActivo");
        if (rawActivo) {
            try {
                const obj = JSON.parse(rawActivo);
                const cand =
                    obj?.SRIRegId ??
                    obj?.regId ??
                    obj?.usuario?.SRIRegId ??
                    obj?.usuario?.regId ??
                    obj?.perfil?.SRIRegId ??
                    obj?.perfil?.regId;
                if (cand !== undefined && cand !== null && /^\d+$/.test(String(cand).trim())) {
                    return parseInt(String(cand).trim(), 10);
                }
            } catch (_) {}
        }
    }
    return 0;
}

/**
 * Llama al endpoint directo /api/chat-notis
 */
async function callChatNotisDirecto(accion, datos = {}) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
        const urlChat = obtenerUrlChatNotisActual_();
        const { headers, database } = obtenerContextoBackendDirecto_();
        const payload = (datos && typeof datos === "object") ? datos : {};
        const empSesion = obtenerEmpSesionActual();
        const regSesion = obtenerRegIdSesionActual_();
        const accionLimpia = String(accion || payload.accion || "RESUMEN").trim().toUpperCase();

        const response = await fetch(urlChat, {
            method: "POST",
            mode: "cors",
            signal: controller.signal,
            headers,
            body: JSON.stringify({
                ...(empSesion && !payload.empActual && !payload.empNum ? { empActual: empSesion } : {}),
                ...(regSesion > 0 && payload.regId === undefined && payload.SRIRegId === undefined ? { regId: regSesion } : {}),
                ...payload,
                accion: accionLimpia,
                ...(database && !payload.database ? { database } : {})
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
            : "Error de conexión con chat y notificaciones.";

        console.error(`Error en callChatNotisDirecto [${accion}]:`, error);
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

function obtenerUrlCtrlPermisosActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.ctrlPermisosUrl) {
        return window.SRIAmbiente.ctrlPermisosUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/ctrl-permisos");
    }
    return CTRL_PERMISOS_API_URL;
}

function obtenerUrlCnfgMenuActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.cnfgMenuUrl) {
        return window.SRIAmbiente.cnfgMenuUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/cnfg-menu");
    }
    return CNFG_MENU_API_URL;
}

function obtenerUrlPersonalActual_() {
    if (window.SRIAmbiente && window.SRIAmbiente.personalUrl) {
        return window.SRIAmbiente.personalUrl;
    }
    const urlPuente = obtenerUrlPuenteOperacionActual_();
    if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
        return urlPuente.replace("/api/puente-operacion", "/api/personal");
    }
    return PERSONAL_API_URL;
}

/**
 * Obtiene el ID de regional de la sesión activa (session_regId / SRIRegId / regId)
 */
function obtenerRegIdSesionActual_() {
    const storages = [sessionStorage, localStorage];

    for (const st of storages) {
        if (!st) continue;

        const regDirecto = st.getItem("session_regId") || st.getItem("sri_regId");
        if (regDirecto && /^\d+$/.test(String(regDirecto).trim())) {
            return parseInt(String(regDirecto).trim(), 10);
        }

        const rawActivo = st.getItem("usuarioActivo");
        if (rawActivo) {
            try {
                const obj = JSON.parse(rawActivo);
                const cand =
                    obj?.SRIRegId ??
                    obj?.regId ??
                    obj?.usuario?.SRIRegId ??
                    obj?.usuario?.regId ??
                    obj?.perfil?.SRIRegId ??
                    obj?.perfil?.regId;
                if (cand !== undefined && cand !== null && /^\d+$/.test(String(cand).trim())) {
                    return parseInt(String(cand).trim(), 10);
                }
            } catch (_) {}
        }
    }
    return 0;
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
    async obtenerEntornoPuente(extra = {}) {
        return await callPuenteOperacion("OBTENER", extra);
    },
    async ejecutarConsultaPuente(sqlTexto, extra = {}) {
        return await callPuenteOperacion("CONSULTA", { ...extra, sqlTexto });
    },
    async ejecutarComandoPuente(sqlTexto, extra = {}) {
        return await callPuenteOperacion("COMANDO", { ...extra, sqlTexto });
    },
    async llamarBiometrico(payload = {}) {
        return await callBiometricoDirecto(payload);
    },
    async guardarBiometrico(datos = {}) {
        return await callBiometricoDirecto({ ...datos, accion: "GUARDAR" });
    },
    async verificarBiometrico(datos = {}) {
        return await callBiometricoDirecto({ ...datos, accion: "VERIFICAR" });
    },
    async listarBiometricoPlano(datos = {}) {
        return await callBiometricoDirecto({ ...datos, accion: "LISTAR_PLANO" });
    },
    async llamarChatNotis(accion, datos = {}) {
        return await callChatNotisDirecto(accion, datos);
    },
    async obtenerResumenChatYNotis(datos = {}) {
        return await callChatNotisDirecto("RESUMEN", datos);
    },
    async obtenerConversacionChat(datos = {}) {
        return await callChatNotisDirecto("CONVERSACION", datos);
    },
    async enviarMensajeChat(datos = {}) {
        return await callChatNotisDirecto("ENVIAR", datos);
    },
    async marcarChatLeido(datos = {}) {
        return await callChatNotisDirecto("MARCAR_LEIDO", datos);
    },
    async cambiarEstadoPresencia(datos = {}) {
        return await callChatNotisDirecto("CAMBIAR_ESTADO", datos);
    },
    async registrarInicioSesionChat(datos = {}) {
        return await callChatNotisDirecto("INICIO_SESION", datos);
    },
    async cerrarSesionChat(datos = {}) {
        return await callChatNotisDirecto("CERRAR_SESION", datos);
    },
    async login(usuario, password) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlLogin = obtenerUrlLoginActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();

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
    },
    async obtenerCamposPorRegional(datos = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlCampos = obtenerUrlCamposCentrosActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (datos && typeof datos === "object") ? datos : {};

            const response = await fetch(urlCampos, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error("Error en API.obtenerCamposPorRegional:", error);
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al obtener centros.",
                data: []
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async obtenerCatalogoGral(params = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlCatalogo = obtenerUrlCatalogoGralActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (params && typeof params === "object") ? params : {};

            const response = await fetch(urlCatalogo, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error("Error en API.obtenerCatalogoGral:", error);
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al obtener catálogos generales."
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async llamarCtrlPermisos(accion, datos = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlPerm = obtenerUrlCtrlPermisosActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (datos && typeof datos === "object") ? datos : {};

            const response = await fetch(urlPerm, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    accion: String(accion || payload.accion || "MATRIZ").trim().toUpperCase(),
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error(`Error en API.llamarCtrlPermisos [${accion}]:`, error);
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al consultar o guardar permisos."
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async obtenerPermisosColaborador(params = {}) {
        const res = await this.llamarCtrlPermisos("OBTENER_COLABORADOR", params);
        return (res && res.success && res.permisos) ? res.permisos : {};
    },
    async obtenerPermisoSubmodulo(datos = {}) {
        return await this.llamarCtrlPermisos("SUBMODULO", datos);
    },
    async obtenerMatrizSisPermisos(params = {}) {
        return await this.llamarCtrlPermisos("MATRIZ", params);
    },
    async guardarPermisos(datos = {}) {
        return await this.llamarCtrlPermisos("GUARDAR", datos);
    },
    async guardarModuloMenu(datos = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlMenu = obtenerUrlCnfgMenuActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (datos && typeof datos === "object") ? datos : {};

            const response = await fetch(urlMenu, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    tipo: "MODULO",
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error("Error en API.guardarModuloMenu:", error);
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al guardar el módulo."
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async guardarSubmoduloMenu(datos = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlMenu = obtenerUrlCnfgMenuActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (datos && typeof datos === "object") ? datos : {};

            const response = await fetch(urlMenu, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    tipo: "SUBMODULO",
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error("Error en API.guardarSubmoduloMenu:", error);
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al guardar el submódulo."
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async llamarPersonal(accion, datos = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlPersonal = obtenerUrlPersonalActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const payload = (datos && typeof datos === "object") ? datos : {};
            const accionLimpia = String(accion || payload.accion || "LISTAR").trim().toUpperCase();

            const response = await fetch(urlPersonal, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...payload,
                    accion: accionLimpia,
                    ...(database && !payload.database ? { database } : {})
                })
            });

            if (!response.ok) {
                throw new Error(`Error HTTP: ${response.status}`);
            }
            return await response.json();
        } catch (error) {
            console.error(`Error en API.llamarPersonal [${accion}]:`, error);
            const esListar = String(accion || "LISTAR").trim().toUpperCase() === "LISTAR";
            return {
                success: false,
                message: error?.name === "AbortError"
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión con el módulo de personal.",
                ...(esListar ? { data: [] } : {})
            };
        } finally {
            clearTimeout(timerId);
        }
    },
    async obtenerPersonal(params = {}) {
        const res = await this.llamarPersonal("LISTAR", params);
        return (res && res.success && Array.isArray(res.data)) ? res.data : [];
    },
    async guardarPersonal(datos = {}) {
        return await this.llamarPersonal("GUARDAR", datos);
    },
    async actualizarPersonal(datos = {}) {
        return await this.llamarPersonal("ACTUALIZAR", datos);
    },
    async darDeBajaPersonal(datos = {}) {
        return await this.llamarPersonal("BAJA", datos);
    },
    async cambiarPasswordUsuario(datos = {}) {
        return await this.llamarPersonal("CAMBIAR_PASSWORD", datos);
    },
};

window.API = API;