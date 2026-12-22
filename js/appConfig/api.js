/**
 * ============================================================================
 * api.js - Cliente Frontend directo a Backend Node / SQL Server (PREV / PROD)
 * ============================================================================
 */
(function () {
    const API_TIMEOUT_MS = 25000;
    let manejandoDesplazamiento_ = false;
    let manejando401_ = false;

    const URLS_POR_AMBIENTE = {
        PREV: {
            login: "https://prev-api.srinifapcirno.dpdns.org/api/login",
            puenteOperacion: "https://prev-api.srinifapcirno.dpdns.org/api/puente-operacion",
            biometrico: "https://prev-api.srinifapcirno.dpdns.org/api/biometrico",
            camposCentros: "https://prev-api.srinifapcirno.dpdns.org/api/campos-centros",
            catalogoGral: "https://prev-api.srinifapcirno.dpdns.org/api/catalogo-gral",
            chatNotis: "https://prev-api.srinifapcirno.dpdns.org/api/chat-notis",
            ctrlPermisos: "https://prev-api.srinifapcirno.dpdns.org/api/ctrl-permisos",
            cnfgMenu: "https://prev-api.srinifapcirno.dpdns.org/api/cnfg-menu",
            personal: "https://prev-api.srinifapcirno.dpdns.org/api/personal",
            reuniones: "https://prev-api.srinifapcirno.dpdns.org/api/reuniones"
        },
        PROD: {
            login: "https://api.srinifapcirno.dpdns.org/api/login",
            puenteOperacion: "https://api.srinifapcirno.dpdns.org/api/puente-operacion",
            biometrico: "https://api.srinifapcirno.dpdns.org/api/biometrico",
            camposCentros: "https://api.srinifapcirno.dpdns.org/api/campos-centros",
            catalogoGral: "https://api.srinifapcirno.dpdns.org/api/catalogo-gral",
            chatNotis: "https://api.srinifapcirno.dpdns.org/api/chat-notis",
            ctrlPermisos: "https://api.srinifapcirno.dpdns.org/api/ctrl-permisos",
            cnfgMenu: "https://api.srinifapcirno.dpdns.org/api/cnfg-menu",
            personal: "https://api.srinifapcirno.dpdns.org/api/personal",
            reuniones: "https://api.srinifapcirno.dpdns.org/api/reuniones"
        }
    };

    function storageNs_() {
        return window.SriAislamiento || null;
    }

    function leerNs_(clave) {
        const A = storageNs_();
        if (A) return A.getItem(clave, { allowLegacyFallback: false });
        try { return sessionStorage.getItem(clave); } catch (_) { return null; }
    }

    function escribirNs_(clave, valor) {
        const A = storageNs_();
        if (A) {
            A.setItem(clave, valor);
            return;
        }
        try { sessionStorage.setItem(clave, valor); } catch (_) { }
    }

    function borrarNs_(clave) {
        const A = storageNs_();
        if (A) {
            A.removeItem(clave, { removeLegacy: false });
            return;
        }
        try { sessionStorage.removeItem(clave); } catch (_) { }
    }

    function leerJsonSeguro_(raw) {
        if (!raw) return null;
        try { return JSON.parse(raw); } catch (_) { return null; }
    }

    function detectarClaveAmbienteApi_() {
        const amb = window.SRIAmbiente;
        if (amb && typeof amb === "object") {
            if (amb.esPrevio === true || String(amb.codigo || amb.nombre || "").trim().toUpperCase() === "PREV") {
                return "PREV";
            }
            if (String(amb.database || "").trim().toLowerCase() === "prevsrinifapcirno") {
                return "PREV";
            }
            if (String(amb.codigo || amb.nombre || "").trim().toUpperCase() === "PROD") {
                return "PROD";
            }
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

    function obtenerUrlsBaseActuales_() {
        const clave = detectarClaveAmbienteApi_();
        return URLS_POR_AMBIENTE[clave] || URLS_POR_AMBIENTE.PROD;
    }

    function obtenerApiTokenActual_() {
        const amb = window.SRIAmbiente || {};
        const directo = amb.apiToken || amb.sqlApiToken || amb.token || window.SQL_API_TOKEN || "";
        if (directo && String(directo).trim()) {
            return String(directo).trim();
        }
        const enNs = leerNs_("sri_api_token");
        return (enNs && String(enNs).trim()) ? String(enNs).trim() : "";
    }

    function obtenerUrlLoginActual_() {
        const urls = obtenerUrlsBaseActuales_();
        return (window.SRIAmbiente && window.SRIAmbiente.loginUrl) || urls.login;
    }

    function obtenerUrlPuenteOperacionActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.puenteOperacionUrl) {
            return window.SRIAmbiente.puenteOperacionUrl;
        }
        const urlLogin = obtenerUrlLoginActual_();
        if (urlLogin && urlLogin.includes("/api/login")) {
            return urlLogin.replace("/api/login", "/api/puente-operacion");
        }
        return urls.puenteOperacion;
    }

    function obtenerUrlBiometricoActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.biometricoUrl) {
            return window.SRIAmbiente.biometricoUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/biometrico");
        }
        return urls.biometrico;
    }

    function obtenerUrlCamposCentrosActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.camposCentrosUrl) {
            return window.SRIAmbiente.camposCentrosUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/campos-centros");
        }
        return urls.camposCentros;
    }

    function obtenerUrlCatalogoGralActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.catalogoGralUrl) {
            return window.SRIAmbiente.catalogoGralUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/catalogo-gral");
        }
        return urls.catalogoGral;
    }

    function obtenerUrlChatNotisActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.chatNotisUrl) {
            return window.SRIAmbiente.chatNotisUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/chat-notis");
        }
        return urls.chatNotis;
    }

    function obtenerUrlCtrlPermisosActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.ctrlPermisosUrl) {
            return window.SRIAmbiente.ctrlPermisosUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/ctrl-permisos");
        }
        return urls.ctrlPermisos;
    }

    function obtenerUrlCnfgMenuActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.cnfgMenuUrl) {
            return window.SRIAmbiente.cnfgMenuUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/cnfg-menu");
        }
        return urls.cnfgMenu;
    }

    function obtenerUrlPersonalActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.personalUrl) {
            return window.SRIAmbiente.personalUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/personal");
        }
        return urls.personal;
    }

    function obtenerUrlReunionesActual_() {
        const urls = obtenerUrlsBaseActuales_();
        if (window.SRIAmbiente && window.SRIAmbiente.reunionesUrl) {
            return window.SRIAmbiente.reunionesUrl;
        }
        const urlPuente = obtenerUrlPuenteOperacionActual_();
        if (urlPuente && urlPuente.includes("/api/puente-operacion")) {
            return urlPuente.replace("/api/puente-operacion", "/api/reuniones");
        }
        return urls.reuniones;
    }

    function obtenerTokenSesionActual_() {
        const tok = leerNs_("sri_session_token");
        if (tok && String(tok).trim()) {
            return String(tok).trim();
        }
        const obj = leerJsonSeguro_(leerNs_("usuarioActivo"));
        if (obj && obj.sessionToken) return String(obj.sessionToken).trim();
        return "";
    }

    function guardarTokenSesionActual_(token) {
        if (!token) return;
        escribirNs_("sri_session_token", String(token).trim());
    }

    function limpiarTokenSesionActual_() {
        borrarNs_("sri_session_token");
    }

    function limpiarStorageSesionLocal_() {
        limpiarTokenSesionActual_();
        const A = storageNs_();
        if (A) {
            A.limpiarEntornoActual({ incluirLegacy: false });
            A.removeItem("sri_chats_abiertos_v1", { removeLegacy: false });
            return;
        }
        try { sessionStorage.clear(); } catch (_) { }
    }

    function manejarSesionDesplazadaSiAplica_(payloadJson) {
        if (!payloadJson || typeof payloadJson !== "object") return;
        if (String(payloadJson.code || "").trim().toUpperCase() !== "SESION_DESPLAZADA") return;
        if (manejandoDesplazamiento_) return;
        manejandoDesplazamiento_ = true;

        limpiarStorageSesionLocal_();

        const mensaje = String(
            payloadJson.message ||
            "Tu sesión se cerró porque se inició sesión con tu cuenta desde otro equipo o ubicación."
        ).trim();

        const irALogin = () => {
            if (!window.location.pathname.toLowerCase().includes("login.html")) {
                window.location.href = "./login.html?motivo=SESION_DESPLAZADA";
            }
        };

        if (typeof window.mostrarAlertaSistema === "function") {
            window.mostrarAlertaSistema(mensaje, "SESIÓN CERRADA POR NUEVA CONEXIÓN", irALogin);
        } else {
            alert(mensaje);
            irALogin();
        }
    }

    function manejar401SiAplica_(statusCode, esLogin = false) {
        if (statusCode !== 401 || esLogin) return;
        if (manejando401_ || manejandoDesplazamiento_) return;
        manejando401_ = true;

        try { window.SriNotisPanel?.detener?.(); } catch (_) { }
        try { window.detenerPollingChatNotis?.(); } catch (_) { }

        if (window.AuthModule && typeof window.AuthModule.manejarRespuestaNoAutorizada === "function") {
            window.AuthModule.manejarRespuestaNoAutorizada(401, "API");
            return;
        }

        limpiarStorageSesionLocal_();
        if (!window.location.pathname.toLowerCase().includes("login.html")) {
            window.location.replace("./login.html?motivo=HTTP_401");
        }
    }

    async function parsearRespuestaConEstado_(response, mensajeErrorRed, { esLogin = false } = {}) {
        const statusCode = response.status || 0;
        const rawText = await response.text();
        let parsed = null;

        if (rawText) {
            try {
                parsed = JSON.parse(rawText);
            } catch (_) {
                parsed = null;
            }
        }

        if (parsed && typeof parsed === "object") {
            if (parsed.status === undefined) parsed.status = statusCode;
            if (statusCode === 401 && parsed.unauthorized === undefined) parsed.unauthorized = true;
            manejarSesionDesplazadaSiAplica_(parsed);
            manejar401SiAplica_(statusCode, esLogin);
            return parsed;
        }

        manejar401SiAplica_(statusCode, esLogin);

        if (!response.ok) {
            return {
                success: false,
                status: statusCode,
                unauthorized: statusCode === 401,
                message: mensajeErrorRed || `Error HTTP: ${statusCode}`
            };
        }

        return {
            success: false,
            status: statusCode,
            message: "La respuesta del servidor no es JSON válido."
        };
    }

    function obtenerContextoBackendDirecto_() {
        const headers = {
            "Content-Type": "application/json"
        };

        const token = obtenerApiTokenActual_();
        if (token) {
            headers["x-api-token"] = token;
        } else {
            console.warn("API: window.SRIAmbiente.apiToken no está definido; el backend devolverá 401.");
        }

        const sessionToken = obtenerTokenSesionActual_();
        if (sessionToken) {
            headers["x-session-token"] = sessionToken;
        }

        const database = window.SRIAmbiente && window.SRIAmbiente.database;
        const ambiente = (window.SRIAmbiente && (window.SRIAmbiente.nombre || window.SRIAmbiente.codigo)) || detectarClaveAmbienteApi_();

        return { headers, database, ambiente };
    }

    function obtenerEmpSesionActual() {
        const noEmpDirecto = leerNs_("session_noEmp");
        if (noEmpDirecto && /^\d+$/.test(String(noEmpDirecto).trim())) {
            return String(noEmpDirecto).trim();
        }
        const obj = leerJsonSeguro_(leerNs_("usuarioActivo"));
        const cand = obj?.SRIEmpNum || obj?.noEmpleado || obj?.numEmp || obj?.noEmp;
        return (cand && /^\d+$/.test(String(cand).trim())) ? String(cand).trim() : "";
    }

    function obtenerRegIdSesionActual_() {
        const regDirecto = leerNs_("session_regId") || leerNs_("sri_regId");
        if (regDirecto && /^\d+$/.test(String(regDirecto).trim())) {
            return parseInt(String(regDirecto).trim(), 10);
        }
        const obj = leerJsonSeguro_(leerNs_("usuarioActivo"));
        const cand = obj?.SRIRegId ?? obj?.regId ?? obj?.usuario?.SRIRegId ?? obj?.usuario?.regId;
        return (cand !== undefined && cand !== null && /^\d+$/.test(String(cand).trim())) ? parseInt(String(cand).trim(), 10) : 0;
    }

    async function callPuenteOperacion(modo, { sqlTexto = null, ambiente = null, database = null } = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlPuente = obtenerUrlPuenteOperacionActual_();
            const ctx = obtenerContextoBackendDirecto_();
            const empSesion = obtenerEmpSesionActual();
            const modoLimpio = String(modo || "").trim().toUpperCase();
            const dbElegida = database || ctx.database;
            const ambElegido = ambiente || ctx.ambiente;

            const response = await fetch(urlPuente, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers: ctx.headers,
                body: JSON.stringify({
                    ...(empSesion ? { empAutor: empSesion } : {}),
                    modo: modoLimpio,
                    sqlTexto,
                    ambiente: ambElegido,
                    ...(dbElegida ? { database: dbElegida } : {})
                })
            });

            return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
        } catch (error) {
            const esTimeout = error?.name === "AbortError";
            const statusCode = error?.status || 0;
            const mensajeError = esTimeout
                ? "Tiempo de espera agotado al conectar con el servidor."
                : "Error de conexión con el puente SQL.";

            console.error(`Error en callPuenteOperacion [${modo}]:`, error);
            return {
                success: false,
                status: statusCode,
                unauthorized: statusCode === 401,
                message: mensajeError,
                error: error?.message || String(error)
            };
        } finally {
            clearTimeout(timerId);
        }
    }

    async function callBiometricoDirecto(payload = {}) {
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        try {
            const urlBio = obtenerUrlBiometricoActual_();
            const { headers, database } = obtenerContextoBackendDirecto_();
            const datos = (payload && typeof payload === "object") ? payload : {};
            const empSesion = obtenerEmpSesionActual();

            const response = await fetch(urlBio, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify({
                    ...(empSesion && !datos.empAutor && !datos.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                    ...datos,
                    accion: String(datos.accion || "").trim().toUpperCase(),
                    ...(database && !datos.database ? { database } : {})
                })
            });

            return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
        } catch (error) {
            const esTimeout = error?.name === "AbortError";
            const statusCode = error?.status || 0;
            const mensajeError = esTimeout
                ? "Tiempo de espera agotado al conectar con el servidor."
                : "Error de conexión con el módulo biométrico.";

            console.error("Error en callBiometricoDirecto:", error);
            return {
                success: false,
                status: statusCode,
                unauthorized: statusCode === 401,
                message: mensajeError,
                error: error?.message || String(error)
            };
        } finally {
            clearTimeout(timerId);
        }
    }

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

            const cuerpoObj = {
                ...(empSesion && !payload.empActual && !payload.empNum ? { empActual: empSesion } : {}),
                ...(regSesion > 0 && payload.regId === undefined && payload.SRIRegId === undefined ? { regId: regSesion } : {}),
                ...payload,
                accion: accionLimpia,
                ...(database && !payload.database ? { database } : {})
            };

            const response = await fetch(urlChat, {
                method: "POST",
                mode: "cors",
                signal: controller.signal,
                headers,
                body: JSON.stringify(cuerpoObj)
            });

            const esSalida = accionLimpia === "CERRAR_SESION";
            return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`, { esLogin: esSalida });
        } catch (error) {
            const esTimeout = error?.name === "AbortError";
            const statusCode = error?.status || 0;
            const mensajeError = esTimeout
                ? "Tiempo de espera agotado al conectar con el servidor."
                : "Error de conexión con chat y notificaciones.";

            console.error(`Error en callChatNotisDirecto [${accion}]:`, error);
            return {
                success: false,
                status: statusCode,
                unauthorized: statusCode === 401,
                message: mensajeError,
                error: error?.message || String(error)
            };
        } finally {
            clearTimeout(timerId);
        }
    }

    const API = {
        limpiarSesionToken() {
            limpiarTokenSesionActual_();
        },
        async checkHealth() {
            const res = await this.obtenerCatalogoGral({ estatus: "ACTIVO" });
            return {
                success: Boolean(res && res.success),
                message: res?.message || (res?.success ? "OK" : "Error en backend")
            };
        },
        async getSistemaDatos(extra = {}) {
            const [catalogo, campos] = await Promise.all([
                this.obtenerCatalogoGral(extra),
                this.obtenerCamposPorRegional(extra)
            ]);
            return {
                success: Boolean(catalogo?.success || campos?.success),
                catalogo,
                campos
            };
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
        async reuniones(datos = {}) {
            const controller = new AbortController();
            const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

            try {
                const urlReu = obtenerUrlReunionesActual_();
                const { headers, database } = obtenerContextoBackendDirecto_();
                const payload = (datos && typeof datos === "object") ? datos : {};
                const empSesion = obtenerEmpSesionActual();
                const regSesion = obtenerRegIdSesionActual_();

                const response = await fetch(urlReu, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        ...(empSesion && !payload.empAutor && !payload.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                        ...(empSesion && !payload.empNum && !payload.solicitanteEmpNum ? { empNum: empSesion } : {}),
                        ...(regSesion > 0 && payload.regId === undefined && payload.SRIRegId === undefined ? { regId: regSesion } : {}),
                        ...payload,
                        accion: String(payload.accion || payload.action || "LISTAR_SOLICITANTE").trim().toUpperCase(),
                        ...(database && !payload.database ? { database } : {})
                    })
                });

                return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
            } catch (error) {
                const esTimeout = error?.name === "AbortError";
                const statusCode = error?.status || 0;
                const mensajeError = esTimeout
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión con el módulo de reuniones.";

                console.error("Error en API.reuniones:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
                    message: mensajeError,
                    data: []
                };
            } finally {
                clearTimeout(timerId);
            }
        },
        async login(usuario, password, extra = {}) {
            const controller = new AbortController();
            const timerId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

            try {
                const urlLogin = obtenerUrlLoginActual_();
                const { headers, database } = obtenerContextoBackendDirecto_();
                const opts = (extra && typeof extra === "object") ? extra : {};

                const response = await fetch(urlLogin, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        usuario,
                        password,
                        ...(opts.dispositivo ? { dispositivo: opts.dispositivo } : {}),
                        ...(opts.geo ? { geo: opts.geo } : {}),
                        ...(opts.ipLocal ? { ipLocal: opts.ipLocal } : {}),
                        ...(opts.forzarCierre ? { forzarCierre: true } : {}),
                        ...(database ? { database } : {})
                    })
                });

                const parsed = await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`, { esLogin: true });

                if (parsed && parsed.success && parsed.sessionToken) {
                    guardarTokenSesionActual_(parsed.sessionToken);
                }

                return parsed;
            } catch (error) {
                const esTimeout = error?.name === "AbortError";
                const statusCode = error?.status || 0;
                const mensajeError = esTimeout
                    ? "Tiempo de espera agotado al conectar con el servidor."
                    : "Error de conexión al iniciar sesión.";

                console.error("Error en API.login directo:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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

                return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error("Error en API.obtenerCamposPorRegional:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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

                return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error("Error en API.obtenerCatalogoGral:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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
                const empSesion = obtenerEmpSesionActual();

                const response = await fetch(urlPerm, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        ...(empSesion && !payload.empAutor && !payload.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                        ...payload,
                        accion: String(accion || payload.accion || "MATRIZ").trim().toUpperCase(),
                        ...(database && !payload.database ? { database } : {})
                    })
                });

                return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error(`Error en API.llamarCtrlPermisos [${accion}]:`, error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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
                const empSesion = obtenerEmpSesionActual();

                const response = await fetch(urlMenu, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        ...(empSesion && !payload.empAutor && !payload.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                        ...payload,
                        tipo: "MODULO",
                        ...(database && !payload.database ? { database } : {})
                    })
                });

                const dataJson = await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
                if (dataJson && dataJson.success && typeof refrescarCacheCatalogosTrasMenu_ === "function") {
                    await refrescarCacheCatalogosTrasMenu_();
                }
                return dataJson;
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error("Error en API.guardarModuloMenu:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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
                const empSesion = obtenerEmpSesionActual();

                const response = await fetch(urlMenu, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        ...(empSesion && !payload.empAutor && !payload.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                        ...payload,
                        tipo: "SUBMODULO",
                        ...(database && !payload.database ? { database } : {})
                    })
                });

                const dataJson = await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
                if (dataJson && dataJson.success && typeof refrescarCacheCatalogosTrasMenu_ === "function") {
                    await refrescarCacheCatalogosTrasMenu_();
                }
                return dataJson;
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error("Error en API.guardarSubmoduloMenu:", error);
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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
                const empSesion = obtenerEmpSesionActual();
                const accionLimpia = String(accion || payload.accion || "LISTAR").trim().toUpperCase();

                const response = await fetch(urlPersonal, {
                    method: "POST",
                    mode: "cors",
                    signal: controller.signal,
                    headers,
                    body: JSON.stringify({
                        ...(empSesion && !payload.empAutor && !payload.noEmpleadoSesion ? { empAutor: empSesion } : {}),
                        ...payload,
                        accion: accionLimpia,
                        ...(database && !payload.database ? { database } : {})
                    })
                });

                return await parsearRespuestaConEstado_(response, `Error HTTP: ${response.status}`);
            } catch (error) {
                const statusCode = error?.status || 0;
                console.error(`Error en API.llamarPersonal [${accion}]:`, error);
                const esListar = String(accion || "LISTAR").trim().toUpperCase() === "LISTAR";
                return {
                    success: false,
                    status: statusCode,
                    unauthorized: statusCode === 401,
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
        }
    };

    window.API = API;
})();