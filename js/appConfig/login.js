// ========================================================
// MÓDULO DE AUTENTICACIÓN - SISTEMA INIFAP
// ========================================================
window.SriAislamiento = window.SriAislamiento || (function () {
    const CLAVES_SESION = [
        'usuario_sesion',
        'session_userName',
        'session_noEmp',
        'session_regId',
        'session_area',
        'centro_activo_actual',
        'sri_session_id',
        'isLoggedIn',
        'usuarioActivo',
        'ultima_seccion',
        'nombre_usuario'
    ];

    function detectarEntorno() {
        const host = String(window.location.hostname || 'local').toLowerCase().replace(/[^a-z0-9.-]/g, '_');
        const partes = String(window.location.pathname || '/')
            .toLowerCase()
            .split('/')
            .filter(Boolean)
            .filter((p) => !p.endsWith('.html'));

        const raiz = partes[0] || 'root';
        const ambGlobal = window.SRIAmbiente;
        const etiquetaAmb = String(
            (typeof ambGlobal === 'string' ? ambGlobal : (ambGlobal?.nombre || ambGlobal?.modo || ambGlobal?.env || ''))
        ).toLowerCase();

        let canal = 'env';
        if (etiquetaAmb.includes('prev') || raiz.includes('prev')) canal = 'prev';
        else if (etiquetaAmb.includes('prod') || raiz === 'srinifap') canal = 'prod';
        else if (host.includes('localhost') || host === '127.0.0.1') canal = 'local';

        const slug = `${canal}_${host}_${raiz}`.replace(/[^a-z0-9_]/g, '_');
        return { canal, host, raiz, slug, ns: `sri_ns_${slug}::` };
    }

    const ENV = detectarEntorno();

    function keyNs(baseKey) {
        return `${ENV.ns}${String(baseKey || '').trim()}`;
    }

    function getStorage(tipo) {
        try {
            return tipo === 'local' ? window.localStorage : window.sessionStorage;
        } catch (_) {
            return null;
        }
    }

    function getItem(baseKey, { allowLegacyFallback = true } = {}) {
        const k = keyNs(baseKey);
        const ss = getStorage('session');
        if (ss) {
            const v = ss.getItem(k);
            if (v !== null && v !== undefined) return v;
        }
        if (allowLegacyFallback) {
            const ls = getStorage('local');
            if (ls) {
                const vNs = ls.getItem(k);
                if (vNs !== null && vNs !== undefined) return vNs;
                const vLeg = ls.getItem(baseKey);
                if (vLeg !== null && vLeg !== undefined) return vLeg;
            }
        }
        return null;
    }

    function setItem(baseKey, value, { mirrorLocalNs = false } = {}) {
        const k = keyNs(baseKey);
        const val = String(value ?? '');
        const ss = getStorage('session');
        if (ss) {
            try { ss.setItem(k, val); } catch (_) { }
        }
        if (mirrorLocalNs) {
            const ls = getStorage('local');
            if (ls) {
                try { ls.setItem(k, val); } catch (_) { }
            }
        }
    }

    function removeItem(baseKey, { removeLegacy = false } = {}) {
        const k = keyNs(baseKey);
        const ss = getStorage('session');
        const ls = getStorage('local');
        try { ss && ss.removeItem(k); } catch (_) { }
        try { ls && ls.removeItem(k); } catch (_) { }
        if (removeLegacy) {
            try { ss && ss.removeItem(baseKey); } catch (_) { }
            try { ls && ls.removeItem(baseKey); } catch (_) { }
        }
    }

    function limpiarEntornoActual({ incluirLegacy = false } = {}) {
        CLAVES_SESION.forEach((k) => removeItem(k, { removeLegacy: incluirLegacy }));
        removeItem('sri_permisos_usuario', { removeLegacy: incluirLegacy });
        removeItem('sri_fecha_sesion', { removeLegacy: incluirLegacy });
        removeItem('depto_activo', { removeLegacy: incluirLegacy });
        removeItem('submoduloActivoId', { removeLegacy: incluirLegacy });
        removeItem('seccion_activa_actual', { removeLegacy: incluirLegacy });
        removeItem('sri_route_nonce', { removeLegacy: incluirLegacy });

        [getStorage('session'), getStorage('local')].forEach((st) => {
            if (!st) return;
            try {
                Object.keys(st).forEach((k) => {
                    if (k.startsWith(ENV.ns)) st.removeItem(k);
                });
            } catch (_) { }
        });
    }

    return {
        env: ENV,
        keyNs,
        getItem,
        setItem,
        removeItem,
        limpiarEntornoActual
    };
})();

const CLAVE_PERMISOS_SESION = 'sri_permisos_usuario';
const CLAVE_FECHA_SESION = 'sri_fecha_sesion';
const FLAG_PRESENCIA_DIRTY = 'sri_presencia_dirty_v1';
let _geoCacheLogin = '';
let _cerrandoPorExpiracion = false;

// Sedes de referencia (Plan B de ubicación cuando la IP pasa por túnel)
const SEDES_REFERENCIA_LOGIN_ = [
    { nombre: 'CIRNO Obregón (Campo Valle del Yaqui)', lat: 27.3728, lon: -109.9315, radioKm: 15 }
];

function obtenerFechaLocalIsoLogin_() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function obtenerHoraLimiteDiaIso_(fechaIso) {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(String(fechaIso || '').trim())
        ? String(fechaIso).trim()
        : obtenerFechaLocalIsoLogin_();
    return `${base} 23:59:59`;
}

function marcarPresenciaDirtyLogin_() {
    try {
        window.SriAislamiento.setItem(FLAG_PRESENCIA_DIRTY, String(Date.now()));
    } catch (e) { }
}

function persistirSesionEntorno_({
    usuarioId,
    nombreReal,
    noEmp,
    area,
    regId,
    cenId,
    sessionId,
    usuarioObj,
    incluirUltimaSeccion = false
}) {
    const A = window.SriAislamiento;
    const setIf = (k, v) => {
        if (v !== undefined && v !== null && String(v) !== '') {
            A.setItem(k, String(v));
        }
    };

    setIf('usuario_sesion', usuarioId);
    setIf('session_userName', nombreReal);
    setIf('session_noEmp', noEmp);
    setIf('session_area', area);
    setIf('session_regId', regId);
    setIf('centro_activo_actual', cenId);
    setIf('sri_session_id', sessionId);
    A.setItem('isLoggedIn', 'true');
    A.setItem(CLAVE_FECHA_SESION, obtenerFechaLocalIsoLogin_());
    try { A.setItem('usuarioActivo', JSON.stringify(usuarioObj || {})); } catch (_) { }
    if (incluirUltimaSeccion) {
        A.setItem('ultima_seccion', 'home');
    }
}

function obtenerEtiquetaDispositivoLogin_() {
    try {
        const ua = String(navigator.userAgent || '');
        let so = 'Equipo';
        if (/Windows NT/i.test(ua)) so = 'Windows';
        else if (/Android/i.test(ua)) so = 'Android';
        else if (/iPhone|iPad|iPod/i.test(ua)) so = 'iOS';
        else if (/Mac OS X/i.test(ua)) so = 'macOS';
        else if (/Linux/i.test(ua)) so = 'Linux';

        let nav = 'Navegador';
        if (/Edg\//i.test(ua)) nav = 'Edge';
        else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) nav = 'Opera';
        else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) nav = 'Chrome';
        else if (/Firefox\//i.test(ua)) nav = 'Firefox';
        else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) nav = 'Safari';

        return `${nav} en ${so}`.slice(0, 120);
    } catch (_) {
        return 'Navegador / Equipo';
    }
}

async function obtenerGeolocalizacionLogin_(timeoutMs = 8000) {
    return new Promise((resolve) => {
        try {
            if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
                return resolve(_geoCacheLogin || '');
            }

            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const lat = Number(pos?.coords?.latitude);
                    const lon = Number(pos?.coords?.longitude);
                    const acc = Math.round(Number(pos?.coords?.accuracy) || 0);
                    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
                        return resolve(_geoCacheLogin || '');
                    }
                    const textoGeo = acc > 0
                        ? `${lat.toFixed(6)},${lon.toFixed(6)} (±${acc}m)`
                        : `${lat.toFixed(6)},${lon.toFixed(6)}`;
                    _geoCacheLogin = textoGeo.slice(0, 120);
                    resolve(_geoCacheLogin);
                },
                () => resolve(_geoCacheLogin || ''),
                {
                    enableHighAccuracy: false,
                    timeout: timeoutMs,
                    maximumAge: 60000
                }
            );
        } catch (_) {
            resolve(_geoCacheLogin || '');
        }
    });
}

async function obtenerIpPrivadaWebRTC_(timeoutMs = 700) {
    return new Promise((resolve) => {
        const RTCPeer = window.RTCPeerConnection || window.mozRTCPeerConnection || window.webkitRTCPeerConnection;
        if (!RTCPeer) return resolve('');

        let resuelto = false;
        const finalizar = (val = '') => {
            if (resuelto) return;
            resuelto = true;
            clearTimeout(timer);
            try { pc.close(); } catch (_) {}
            resolve(val);
        };

        let pc;
        try {
            pc = new RTCPeerConnection({ iceServers: [] });
        } catch (_) {
            return resolve('');
        }

        const timer = setTimeout(() => finalizar(''), timeoutMs);

        try {
            pc.createDataChannel('sri-ip-check');
        } catch (_) {
            return resolve('');
        }

        const esIpPrivada = (ip) => {
            if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) return false;
            const oct = ip.split('.').map(Number);
            if (oct.some((n) => n < 0 || n > 255)) return false;
            if (oct[0] === 10) return true;
            if (oct[0] === 192 && oct[1] === 168) return true;
            if (oct[0] === 172 && oct[1] >= 16 && oct[1] <= 31) return true;
            return false;
        };

        pc.onicecandidate = (event) => {
            if (!event || !event.candidate || !event.candidate.candidate) {
                return;
            }
            const cand = event.candidate.candidate;
            const matches = cand.match(/(?:\d{1,3}\.){3}\d{1,3}/g) || [];
            for (const ip of matches) {
                if (esIpPrivada(ip)) {
                    return finalizar(ip);
                }
            }
        };

        pc.createOffer()
            .then((offer) => pc.setLocalDescription(offer))
            .catch(() => finalizar(''));
    });
}

function extraerCoordenadasGeo_(rawGeo) {
    const txt = String(rawGeo || '').trim();
    if (!txt) return null;

    const match = txt.match(/(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/);
    if (!match) return null;

    const lat = Number(match[1]);
    const lon = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

    const accMatch = txt.match(/±\s*(\d+)\s*m/i);
    const precisionM = accMatch ? Number(accMatch[1]) : null;
    return { lat, lon, precisionM };
}

function construirUrlMapaDesdeGeo_(rawGeo) {
    const coords = extraerCoordenadasGeo_(rawGeo);
    if (!coords) return '';
    return `https://www.google.com/maps?q=${encodeURIComponent(`${coords.lat},${coords.lon}`)}`;
}

function distanciaKmHaversine_(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function describirReferenciaGeoPlanB_(rawGeo) {
    const coords = extraerCoordenadasGeo_(rawGeo);
    if (!coords) return '';

    let mejor = null;
    for (const sede of SEDES_REFERENCIA_LOGIN_) {
        const distKm = distanciaKmHaversine_(coords.lat, coords.lon, sede.lat, sede.lon);
        if (!mejor || distKm < mejor.distKm) {
            mejor = { sede, distKm };
        }
    }

    const margenTexto = (coords.precisionM && coords.precisionM > 1500)
        ? ' · ubicación aproximada por red'
        : '';

    if (mejor && mejor.distKm <= mejor.sede.radioKm) {
        return `Zona cercana a ${mejor.sede.nombre} (~${mejor.distKm.toFixed(1)} km)${margenTexto}`;
    }

    if (mejor) {
        return `A ~${mejor.distKm.toFixed(0)} km de ${mejor.sede.nombre}${margenTexto}`;
    }

    return `Coordenadas registradas${margenTexto}`;
}

function mostrarConfirmacionSesionActivaModal_(infoSesion) {
    const modal = document.getElementById('modal-sesion-activa');
    const elIp = document.getElementById('sesion-activa-ip');
    const elDisp = document.getElementById('sesion-activa-dispositivo');
    const elGeo = document.getElementById('sesion-activa-geo');
    const elInicio = document.getElementById('sesion-activa-inicio');
    const elSid = document.getElementById('sesion-activa-sid');
    const btnCancelar = document.getElementById('btn-cancelar-sesion-activa');
    const btnCerrar = document.getElementById('btn-cerrar-modal-sesion');
    const btnTumbar = document.getElementById('btn-tumbar-sesion-activa');

    const ip = infoSesion?.ip || 'IP_NO_DISPONIBLE';
    const geoTxt = infoSesion?.geo ? String(infoSesion.geo).trim() : 'No disponible';
    const refPlanB = describirReferenciaGeoPlanB_(infoSesion?.geo);
    const dispBase = infoSesion?.dispositivo || 'Equipo / Navegador';
    const disp = elGeo
        ? `${dispBase}${refPlanB ? ` · ${refPlanB}` : ''}`
        : `${dispBase}${infoSesion?.geo ? ` · Geo ${infoSesion.geo}` : ''}`;
    const inicio = infoSesion?.inicio || 'No registrada';
    const sidCorto = infoSesion?.sesionCorta || '-';

    if (!modal || !btnCancelar || !btnTumbar) {
        return Promise.resolve(
            window.confirm(
                `Ya existe una sesión abierta para este empleado en ${disp} (desde ${inicio}).\n\n¿Deseas cerrar esa sesión e iniciar aquí?`
            )
        );
    }

    if (elIp) elIp.textContent = ip;
    if (elDisp) elDisp.textContent = disp;
    if (elGeo) {
        const urlMapa = construirUrlMapaDesdeGeo_(infoSesion?.geo);
        if (urlMapa) {
            elGeo.innerHTML = '';
            const linkMapa = document.createElement('a');
            linkMapa.href = urlMapa;
            linkMapa.target = '_blank';
            linkMapa.rel = 'noopener noreferrer';
            linkMapa.textContent = `${geoTxt} · Ver en mapa`;
            linkMapa.style.color = '#1b5e20';
            linkMapa.style.textDecoration = 'underline';
            elGeo.appendChild(linkMapa);
        } else {
            elGeo.textContent = geoTxt;
        }
    }
    if (elInicio) elInicio.textContent = inicio;
    if (elSid) elSid.textContent = sidCorto ? `#${sidCorto}` : '-';

    return new Promise((resolve) => {
        let resuelto = false;

        const finalizar = (decision) => {
            if (resuelto) return;
            resuelto = true;
            modal.style.display = 'none';
            btnCancelar.onclick = null;
            btnTumbar.onclick = null;
            if (btnCerrar) btnCerrar.onclick = null;
            resolve(Boolean(decision));
        };

        btnCancelar.onclick = () => finalizar(false);
        btnTumbar.onclick = () => finalizar(true);
        if (btnCerrar) btnCerrar.onclick = () => finalizar(false);

        modal.style.display = 'flex';
    });
}

async function registrarPresenciaLoginChat_(noEmp, regId) {
    const empLimpio = String(noEmp || '').trim();
    const regLimpio = String(regId || '').trim();
    if (!empLimpio) return;

    try {
        window.SriAislamiento.removeItem(`sri_ingreso_registrado_${empLimpio}`, { removeLegacy: false });
    } catch (e) { }

    marcarPresenciaDirtyLogin_();

    if (!window.API || typeof window.API.registrarInicioSesionChat !== 'function') return;

    try {
        await Promise.race([
            window.API.registrarInicioSesionChat({
                empNum: empLimpio,
                empActual: empLimpio,
                regId: regLimpio ? (parseInt(regLimpio, 10) || 0) : 0,
                empAutor: empLimpio,
                noEmpleadoSesion: empLimpio,
                usuario: empLimpio
            }),
            new Promise(resolve => setTimeout(resolve, 1500))
        ]);
        marcarPresenciaDirtyLogin_();
    } catch (e) {
        // No bloquear el acceso si tarda o falla la presencia
    }
}

function extraerMapaPermisos(fuente) {
    if (!fuente || typeof fuente !== 'object' || Array.isArray(fuente)) return null;
    if (fuente.success === false) return null;

    if (fuente.permisos && typeof fuente.permisos === 'object' && !Array.isArray(fuente.permisos)) {
        return fuente.permisos;
    }
    if (fuente.permisosMap && typeof fuente.permisosMap === 'object' && !Array.isArray(fuente.permisosMap)) {
        return fuente.permisosMap;
    }
    if (fuente.usuario && typeof fuente.usuario === 'object') {
        if (fuente.usuario.permisos && typeof fuente.usuario.permisos === 'object') return fuente.usuario.permisos;
        if (fuente.usuario.permisosMap && typeof fuente.usuario.permisosMap === 'object') return fuente.usuario.permisosMap;
    }

    const claves = Object.keys(fuente).filter(k => k !== 'success' && k !== 'message' && k !== 'error');
    if (claves.length > 0 && claves.every(k => typeof fuente[k] === 'object' && fuente[k] !== null)) {
        const soloDeptos = {};
        claves.forEach(k => { soloDeptos[k] = fuente[k]; });
        return soloDeptos;
    }

    return null;
}

function guardarPermisosEnSesion(mapaPermisos) {
    const mapaLimpio = (mapaPermisos && typeof mapaPermisos === 'object' && !Array.isArray(mapaPermisos) && mapaPermisos.success !== false)
        ? mapaPermisos
        : {};

    window.permisosUsuario = mapaLimpio;
    window.permisosMapUsuario = mapaLimpio;
    window.userPermisosCache = mapaLimpio;

    try {
        window.SriAislamiento.setItem(CLAVE_PERMISOS_SESION, JSON.stringify(mapaLimpio));
    } catch (e) {
        console.warn("No se pudieron persistir los permisos en storage:", e);
    }

    if (window.AppPermisos && typeof window.AppPermisos.guardar === 'function') {
        window.AppPermisos.guardar(mapaLimpio);
    }
}

function limpiarPermisosEnSesion() {
    window.permisosUsuario = {};
    window.permisosMapUsuario = {};
    window.userPermisosCache = {};

    try {
        window.SriAislamiento.removeItem(CLAVE_PERMISOS_SESION, { removeLegacy: false });
    } catch (e) { }

    if (window.AppPermisos && typeof window.AppPermisos.limpiar === 'function') {
        window.AppPermisos.limpiar();
    }
}

function limpiarCacheSistemaAnterior() {
    const A = window.SriAislamiento;
    const prefijoCache = `${A.env.slug}_`;
    try {
        [sessionStorage, localStorage].forEach((st) => {
            if (!st) return;
            Object.keys(st).forEach((k) => {
                const esCacheEntorno =
                    (k.includes('sistema_cache_datos_') || k.includes('sistema_cache_tiempo_')) &&
                    k.includes(prefijoCache);
                const esSubmoduloNs = k.startsWith(A.env.ns + 'submodulo_activo_');
                const esResumenChatNs = k.startsWith(A.env.ns + 'sri_resumen_chat_v1_');
                if (esCacheEntorno || esSubmoduloNs || esResumenChatNs) {
                    st.removeItem(k);
                }
            });
        });
        A.removeItem('depto_activo', { removeLegacy: false });
        A.removeItem('submoduloActivoId', { removeLegacy: false });
        A.removeItem('seccion_activa_actual', { removeLegacy: false });
        A.removeItem('sri_route_nonce', { removeLegacy: false });
    } catch (e) { }
}

async function precargarDatosSistemaEnLogin(noEmp = '', regId = '') {
    if (!window.API || typeof window.API.obtenerCatalogoGral !== 'function') return;
    try {
        const A = window.SriAislamiento;
        const empLimpio = String(noEmp || '').trim();
        const regLimpio = String(regId || '').trim();
        const respuestaRed = await window.API.obtenerCatalogoGral({
            estatus: 'ACTIVO',
            ...(empLimpio ? {
                empAutor: empLimpio,
                noEmpleadoSesion: empLimpio,
                usuario: empLimpio
            } : {})
        });
        if (respuestaRed && respuestaRed.success !== false) {
            const deps = respuestaRed.departamentos || respuestaRed.modulos || [];
            const subs = respuestaRed.submodulos || [];
            if (deps.length > 0 || subs.length > 0) {
                const datosReales = {
                    success: true,
                    departamentos: deps,
                    regionales: respuestaRed.regionales || [],
                    campos: respuestaRed.campos || [],
                    submodulos: subs
                };
                const claveCache = `${A.env.slug}_${empLimpio || 'anon'}_${regLimpio || 'sinreg'}`;
                A.setItem(`sistema_cache_datos_${claveCache}`, JSON.stringify(datosReales));
                A.setItem(`sistema_cache_tiempo_${claveCache}`, String(new Date().getTime()));
            }
        }
    } catch (err) {
        console.warn("No se pudo precargar catálogo en login, se cargará en index:", err);
    }
}

async function obtenerPermisosPostLogin(respuestaLogin, identificadorUsuario, noEmp) {
    const directo = extraerMapaPermisos(respuestaLogin);
    if (directo && Object.keys(directo).length > 0) {
        return directo;
    }

    const numEmpLimpio = String(noEmp || identificadorUsuario || '').trim();
    if (!numEmpLimpio || !window.API) {
        return {};
    }

    if (typeof window.API.obtenerMatrizSisPermisos === 'function') {
        try {
            const respMatriz = await window.API.obtenerMatrizSisPermisos({
                numEmp: numEmpLimpio,
                empAutor: numEmpLimpio,
                noEmpleadoSesion: numEmpLimpio,
                usuario: numEmpLimpio
            });
            const mapaMatriz = extraerMapaPermisos(respMatriz);
            if (mapaMatriz && Object.keys(mapaMatriz).length > 0) {
                return mapaMatriz;
            }
        } catch (err) {
            console.warn("No se pudieron cargar permisos con obtenerMatrizSisPermisos:", err);
        }
    }

    if (typeof window.API.obtenerPermisosColaborador === 'function') {
        try {
            const respColab = await window.API.obtenerPermisosColaborador({
                usuario: numEmpLimpio,
                numEmp: numEmpLimpio,
                SRIEmpNum: numEmpLimpio,
                empAutor: numEmpLimpio,
                noEmpleadoSesion: numEmpLimpio
            });
            const mapaColab = extraerMapaPermisos(respColab);
            if (mapaColab && Object.keys(mapaColab).length > 0) {
                return mapaColab;
            }
        } catch (err2) {
            console.warn("Respaldo obtenerPermisosColaborador omitido:", err2);
        }
    }

    return {};
}

async function registrarSalidaChat_(noEmp, regId, metaCierre = {}) {
    const empLimpio = String(noEmp || '').trim();
    const regLimpio = String(regId || '').trim();
    if (!empLimpio) return;

    try {
        window.SriAislamiento.removeItem(`sri_ingreso_registrado_${empLimpio}`, { removeLegacy: false });
    } catch (e) { }

    marcarPresenciaDirtyLogin_();

    if (!window.API || typeof window.API.cerrarSesionChat !== 'function') return;

    const fechaInicio = String(metaCierre.fechaSesion || obtenerFechaLocalIsoLogin_()).trim();
    const esExpiracion = Boolean(metaCierre.cierrePorTiempo);
    const horaLimite = esExpiracion ? null : obtenerHoraLimiteDiaIso_(fechaInicio);

    try {
        await Promise.race([
            window.API.cerrarSesionChat({
                empNum: empLimpio,
                empActual: empLimpio,
                regId: regLimpio ? (parseInt(regLimpio, 10) || 0) : 0,
                empAutor: empLimpio,
                noEmpleadoSesion: empLimpio,
                usuario: empLimpio,
                ...(metaCierre.sessionId ? { sessionId: metaCierre.sessionId } : {}),
                motivoCierre: metaCierre.motivo || 'LOGOUT',
                cierrePorTiempo: esExpiracion,
                fechaSesion: fechaInicio,
                ...(horaLimite ? { fechaCierreLimite: horaLimite } : {})
            }),
            new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
        marcarPresenciaDirtyLogin_();
    } catch (e) {
        // No bloquear el cierre de sesión si falla la red o el token ya expiró
    }
}

async function limpiarEstadoSesionLocal_(redirigirA = 'login.html', metaCierre = {}) {
    const A = window.SriAislamiento;
    const empActual = String(
        A?.getItem('session_noEmp', { allowLegacyFallback: false }) ||
        A?.getItem('usuario_sesion', { allowLegacyFallback: false }) ||
        ''
    ).trim();

    const regActual = String(
        A?.getItem('session_regId', { allowLegacyFallback: false }) ||
        ''
    ).trim();

    const fechaSesion = String(A?.getItem(CLAVE_FECHA_SESION, { allowLegacyFallback: false }) || '').trim();
    const sessionIdActual = String(A?.getItem('sri_session_id', { allowLegacyFallback: false }) || '').trim();

    try { window.SriNotisPanel?.detener?.(); } catch (_) { }
    try { window.detenerPollingChatNotis?.(); } catch (_) { }
    try { A?.removeItem('sri_chats_abiertos_v1', { removeLegacy: false }); } catch (_) { }

    if (empActual) {
        await registrarSalidaChat_(empActual, regActual, {
            motivo: metaCierre.motivo || 'LOGOUT',
            cierrePorTiempo: Boolean(metaCierre.cierrePorTiempo),
            fechaSesion,
            sessionId: sessionIdActual
        }).catch(() => { });
    }

    if (window.API && typeof window.API.limpiarSesionToken === 'function') {
        try { window.API.limpiarSesionToken(); } catch (_) { }
    }

    limpiarPermisosEnSesion();
    limpiarCacheSistemaAnterior();
    A?.removeItem(CLAVE_FECHA_SESION, { removeLegacy: false });
    A?.limpiarEntornoActual({ incluirLegacy: false });

    const actual = String(window.location.pathname || '').toLowerCase();
    const destinoBase = String(redirigirA || 'login.html').split('?')[0].toLowerCase();
    if (!actual.endsWith(`/${destinoBase}`)) {
        window.location.replace(redirigirA);
    }
}

async function logout() {
    await limpiarEstadoSesionLocal_('login.html', { motivo: 'LOGOUT', cierrePorTiempo: false });
}

async function forzarSalidaPorExpiracion(motivo = 'SESION_EXPIRADA') {
    if (_cerrandoPorExpiracion) return true;
    _cerrandoPorExpiracion = true;
    const destino = `login.html?motivo=${encodeURIComponent(motivo)}`;
    await limpiarEstadoSesionLocal_(destino, { motivo, cierrePorTiempo: true });
    return true;
}

function verificarCambioFechaSesion() {
    const A = window.SriAislamiento;
    const sesionActiva = A?.getItem('isLoggedIn', { allowLegacyFallback: false }) === 'true';
    if (!sesionActiva) return false;

    const hoy = obtenerFechaLocalIsoLogin_();
    const fechaGuardada = String(A?.getItem(CLAVE_FECHA_SESION, { allowLegacyFallback: false }) || '').trim();

    if (!fechaGuardada) {
        A.setItem(CLAVE_FECHA_SESION, hoy);
        return false;
    }

    if (fechaGuardada !== hoy) {
        forzarSalidaPorExpiracion('CAMBIO_FECHA');
        return true;
    }
    return false;
}

function manejarRespuestaNoAutorizada(status, contexto = '') {
    if (Number(status) === 401) {
        const motivo = contexto ? `HTTP_401_${String(contexto).toUpperCase()}` : 'HTTP_401';
        forzarSalidaPorExpiracion(motivo);
        return true;
    }
    return false;
}

var AuthModule = {

    togglePasswordVisibility: function () {
        var passInput = document.getElementById('login-pass');
        var eyeOpen = document.getElementById('eye-open');
        var eyeClosed = document.getElementById('eye-closed');

        if (!passInput) return;

        if (passInput.type === 'password') {
            passInput.type = 'text';
            if (eyeOpen) eyeOpen.style.display = 'none';
            if (eyeClosed) eyeClosed.style.display = 'block';
        } else {
            passInput.type = 'password';
            if (eyeOpen) eyeOpen.style.display = 'block';
            if (eyeClosed) eyeClosed.style.display = 'none';
        }
    },

    ejecutarLogin: async function (opciones = {}) {
        if (window._loginEnProceso) return;
        window._loginEnProceso = true;

        var usuarioInput = (document.getElementById('login-user')?.value || '').trim();
        var passwordInput = String(document.getElementById('login-pass')?.value ?? '');
        const forzarCierre = Boolean(opciones && opciones.forzarCierre === true);
        const dispositivo = obtenerEtiquetaDispositivoLogin_();

        if (!usuarioInput || !passwordInput) {
            mostrarAlertaSistema("Por favor llena todos los campos.");
            window._loginEnProceso = false;
            return;
        }

        const btnIngresar = document.querySelector('button[type="submit"]') || document.getElementById('btn-ingresar');
        const textoOriginal = btnIngresar ? btnIngresar.innerHTML : "Ingresar al Sistema";

        try {
            if (btnIngresar) {
                btnIngresar.disabled = true;
                btnIngresar.style.opacity = "0.8";
                btnIngresar.style.cursor = "not-allowed";
                btnIngresar.innerHTML = `
                    <span style="display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
                        <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="animation: rotarSpinner 0.8s linear infinite;">
                            <style>
                                @keyframes rotarSpinner {
                                    0% { transform: rotate(0deg); }
                                    100% { transform: rotate(360deg); }
                                }
                            </style>
                            <path d="M12,4V2A10,10 0 0,0 2,12H4A8,8 0 0,1 12,4Z" fill="currentColor"/>
                        </svg>
                        Procesando acceso...
                    </span>
                `;
            }

            const [geo, ipLocal] = await Promise.all([
                obtenerGeolocalizacionLogin_(forzarCierre ? 1500 : 8000),
                obtenerIpPrivadaWebRTC_(700)
            ]);

            var res = await API.login(usuarioInput, passwordInput, {
                dispositivo,
                forzarCierre,
                ...(geo ? { geo } : {}),
                ...(ipLocal ? { ipLocal } : {})
            });

            if (res && !res.success && res.code === 'SESION_ACTIVA') {
                AuthModule.restaurarBoton(btnIngresar, textoOriginal);
                window._loginEnProceso = false;

                const confirmar = await mostrarConfirmacionSesionActivaModal_(res.sesionActiva);
                if (confirmar) {
                    return AuthModule.ejecutarLogin({ forzarCierre: true });
                }
                return;
            }

            if (res && res.success) {
                limpiarPermisosEnSesion();
                limpiarCacheSistemaAnterior();

                const usuarioObj = (res.usuario && typeof res.usuario === 'object') ? res.usuario : res;
                const nombreReal = usuarioObj.userName || usuarioObj.nombre || usuarioObj.SRIEmpNom || res.userName || res.nombre || res.usuario || usuarioInput;
                const noEmp = String(usuarioObj.noEmp || usuarioObj.numEmpleado || usuarioObj.SRIEmpNum || res.noEmp || res.numEmpleado || res.id || usuarioInput).trim();
                const usuarioId = String(usuarioObj.usuario || res.usuario || noEmp || usuarioInput).trim();
                const regId = (usuarioObj.SRIRegId !== undefined && usuarioObj.SRIRegId !== null) ? String(usuarioObj.SRIRegId).trim() : '';
                const cenId = (usuarioObj.SRICenId !== undefined && usuarioObj.SRICenId !== null) ? String(usuarioObj.SRICenId).trim() : '';
                const sessionId = res.sessionId ? String(res.sessionId).trim() : '';
                const area = usuarioObj.area || res.area || "CIRNODIR";

                persistirSesionEntorno_({
                    usuarioId,
                    nombreReal,
                    noEmp,
                    area,
                    regId,
                    cenId,
                    sessionId,
                    usuarioObj,
                    incluirUltimaSeccion: true
                });

                const permisosDirectos = extraerMapaPermisos(res);
                if (permisosDirectos && Object.keys(permisosDirectos).length > 0) {
                    guardarPermisosEnSesion(permisosDirectos);
                    await precargarDatosSistemaEnLogin(noEmp, regId);
                } else {
                    const [mapaPermisos] = await Promise.all([
                        obtenerPermisosPostLogin(res, usuarioId, noEmp),
                        precargarDatosSistemaEnLogin(noEmp, regId)
                    ]);
                    guardarPermisosEnSesion(mapaPermisos);
                }

                await registrarPresenciaLoginChat_(noEmp, regId);
                window.location.href = "./index.html";
            } else {
                var msg = res && res.message ? res.message : "Número de empleado o contraseña incorrectos.";
                mostrarAlertaSistema(msg);
                AuthModule.restaurarBoton(btnIngresar, textoOriginal);
                window._loginEnProceso = false;
            }
        } catch (err) {
            console.error("Error atrapado en el login:", err);
            mostrarAlertaSistema("Error al conectar con el servidor.");
            AuthModule.restaurarBoton(btnIngresar, textoOriginal);
            window._loginEnProceso = false;
        }
    },

    restaurarBoton: function (boton, textoOriginal) {
        if (!boton) return;
        boton.disabled = false;
        boton.style.opacity = "1";
        boton.style.cursor = "pointer";
        boton.innerHTML = textoOriginal;
    },

    logout: logout,
    forzarSalidaPorExpiracion: forzarSalidaPorExpiracion,
    verificarCambioFechaSesion: verificarCambioFechaSesion,
    manejarRespuestaNoAutorizada: manejarRespuestaNoAutorizada
};

window.AuthModule = AuthModule;
window.logout = logout;

document.addEventListener("DOMContentLoaded", () => {
    obtenerGeolocalizacionLogin_(8000);

    var passInput = document.getElementById('login-pass');
    if (passInput) {
        passInput.classList.remove('uppercase');
        passInput.setAttribute('autocapitalize', 'none');
        passInput.setAttribute('autocorrect', 'off');
        passInput.setAttribute('spellcheck', 'false');
        passInput.style.textTransform = 'none';
    }

    var btnToggle = document.getElementById('btn-toggle-pass');
    if (btnToggle) {
        btnToggle.addEventListener('click', AuthModule.togglePasswordVisibility);
    }

    const params = new URLSearchParams(window.location.search || '');
    const motivo = String(params.get('motivo') || '').trim();
    if (motivo && typeof mostrarAlertaSistema === 'function') {
        const msj = motivo === 'CAMBIO_FECHA'
            ? 'Tu sesión se cerró automáticamente por cambio de fecha. Inicia sesión de nuevo.'
            : 'Tu sesión expiró o no está autorizada. Inicia sesión de nuevo.';
        mostrarAlertaSistema(msj);
    }
});

async function procesarAccesoExitoso(respuestaServidor) {
    limpiarPermisosEnSesion();
    limpiarCacheSistemaAnterior();

    const usuarioObj = (respuestaServidor && respuestaServidor.usuario && typeof respuestaServidor.usuario === 'object')
        ? respuestaServidor.usuario
        : (respuestaServidor || {});
    const noEmp = String(usuarioObj.noEmp || usuarioObj.numEmpleado || usuarioObj.SRIEmpNum || '').trim();
    const usuarioId = String(usuarioObj.usuario || noEmp || '').trim();
    const nombreReal = usuarioObj.userName || usuarioObj.nombre || usuarioObj.SRIEmpNom || respuestaServidor?.userName || respuestaServidor?.nombre || usuarioId;
    const regId = (usuarioObj.SRIRegId !== undefined && usuarioObj.SRIRegId !== null) ? String(usuarioObj.SRIRegId).trim() : '';
    const cenId = (usuarioObj.SRICenId !== undefined && usuarioObj.SRICenId !== null) ? String(usuarioObj.SRICenId).trim() : '';
    const sessionId = respuestaServidor?.sessionId ? String(respuestaServidor.sessionId).trim() : '';
    const area = usuarioObj.area || respuestaServidor?.area || 'CIRNODIR';

    persistirSesionEntorno_({
        usuarioId,
        nombreReal,
        noEmp,
        area,
        regId,
        cenId,
        sessionId,
        usuarioObj,
        incluirUltimaSeccion: false
    });

    const [mapaPermisos] = await Promise.all([
        obtenerPermisosPostLogin(respuestaServidor, usuarioId, noEmp),
        precargarDatosSistemaEnLogin(noEmp, regId)
    ]);

    guardarPermisosEnSesion(mapaPermisos);
    await registrarPresenciaLoginChat_(noEmp, regId);
    window.location.href = "./index.html";
}