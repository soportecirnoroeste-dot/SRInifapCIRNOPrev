// ==========================================
// AISLAMIENTO AUTOMÁTICO POR AMBIENTE (IDEMPOTENTE)
// ==========================================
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

// ==========================================
// CONTROL DE SPINNER / OVERLAY DE CARGA
// ==========================================
window.mostrarAlertaSistema = function(mensaje, titulo = 'SISTEMA REGIONAL INTERNO', onAceptar = null) {
    const modal = document.getElementById('modal-aviso-sistema');
    const elTitulo = document.getElementById('aviso-sistema-titulo');
    const elMensaje = document.getElementById('aviso-sistema-mensaje');
    const btnAceptar = document.getElementById('btn-aviso-sistema-aceptar');

    if (!modal || !elMensaje || !btnAceptar) {
        alert(mensaje);
        if (typeof onAceptar === 'function') onAceptar();
        return;
    }

    if (elTitulo) elTitulo.textContent = titulo;
    elMensaje.textContent = String(mensaje || '');

    btnAceptar.onclick = () => {
        window.cerrarAvisoSistema();
        if (typeof onAceptar === 'function') onAceptar();
    };

    modal.style.display = 'flex';
};

window.cerrarAvisoSistema = function() {
    const modal = document.getElementById('modal-aviso-sistema');
    if (modal) modal.style.display = 'none';
};

function mostrarCarga() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'flex';
}

function ocultarCarga() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'none';
}

// ==========================================
// 0. FUNCIÓN AUXILIAR DE MAYÚSCULAS
// ==========================================
function convertirObjetoAMayusculas(datos) {
    let datosMayus = {};
    for (let key in datos) {
        if (typeof datos[key] === 'string' && key !== 'pass' && key !== 'email') {
            datosMayus[key] = datos[key].toUpperCase();
        } else {
            datosMayus[key] = datos[key];
        }
    }
    return datosMayus;
}

// ==========================================
// 1. CONTROLADOR DE ACCESO (AUTH GUARD)
// ==========================================
const AuthGuard = {
    verificarAcceso: () => {
        const A = window.SriAislamiento;
        const usuarioSesion = A.getItem('usuario_sesion', { allowLegacyFallback: false });
        const paginaActual = window.location.pathname;
        const queryActual = window.location.search;
        const rutaCompletaActual = paginaActual + queryActual;

        if (!usuarioSesion && !paginaActual.includes('login.html')) {
            window.location.href = 'login.html';
        } else if (usuarioSesion && paginaActual.includes('login.html')) {
            window.location.href = 'index.html';
        } else {
            document.body.classList.add('auth-checked');

            const labelUser = document.getElementById('user-display-name');
            if (labelUser) {
                let nombreReal = 'Usuario';
                try {
                    const usuarioActivoObj = JSON.parse(A.getItem('usuarioActivo', { allowLegacyFallback: false }) || '{}');
                    nombreReal = A.getItem('session_userName', { allowLegacyFallback: false }) ||
                        usuarioActivoObj.userName ||
                        usuarioActivoObj.nombre ||
                        usuarioActivoObj.usuario ||
                        A.getItem('nombre_usuario', { allowLegacyFallback: false }) ||
                        A.getItem('usuario_sesion', { allowLegacyFallback: false }) ||
                        'Usuario';
                } catch (e) {
                    nombreReal = A.getItem('session_userName', { allowLegacyFallback: false }) ||
                        A.getItem('usuario_sesion', { allowLegacyFallback: false }) ||
                        'Usuario';
                }
                labelUser.textContent = nombreReal;
            }

            if (!paginaActual.includes('login.html')) {
                A.setItem('ultima_ruta_completa', rutaCompletaActual);

                if (paginaActual.includes('index.html') || paginaActual.endsWith('/')) {
                    SistemaGlobal.init();
                } else if (paginaActual.includes('main.html')) {
                    SistemaGlobal.inicializarMain();
                }
            }
        }
    }
};

// ==========================================
// 2. NÚCLEO CENTRAL DEL SISTEMA
// ==========================================
const SistemaGlobal = {
    datos: null,

    obtenerNumeroEmpleadoActual() {
        const A = window.SriAislamiento;
        let usuarioActivoObj = {};
        try { usuarioActivoObj = JSON.parse(A.getItem('usuarioActivo', { allowLegacyFallback: false }) || '{}'); } catch (e) { }

        return String(
            A.getItem('session_noEmp', { allowLegacyFallback: false }) ||
            usuarioActivoObj.noEmp ||
            usuarioActivoObj.noEmpleado ||
            usuarioActivoObj.SRIEmpNum ||
            usuarioActivoObj.SRIPerNumE ||
            usuarioActivoObj.numEmp ||
            A.getItem('usuario_sesion', { allowLegacyFallback: false }) ||
            ''
        ).trim();
    },

    obtenerRegionActual() {
        const A = window.SriAislamiento;
        let usuarioActivoObj = {};
        try { usuarioActivoObj = JSON.parse(A.getItem('usuarioActivo', { allowLegacyFallback: false }) || '{}'); } catch (e) { }

        return String(
            usuarioActivoObj.SRIRegId ||
            usuarioActivoObj.sriregid ||
            usuarioActivoObj.claveReg ||
            usuarioActivoObj.regId ||
            A.getItem('session_regId', { allowLegacyFallback: false }) ||
            ''
        ).trim();
    },

    obtenerClaveCache_() {
        const A = window.SriAislamiento;
        const emp = this.obtenerNumeroEmpleadoActual() || 'anon';
        const reg = this.obtenerRegionActual() || 'sinreg';
        return `${A.env.slug}_${emp}_${reg}`;
    },

    esMapaPermisosValido(obj) {
        return !!(
            obj &&
            typeof obj === 'object' &&
            !Array.isArray(obj) &&
            obj.success !== false &&
            !obj.message &&
            !obj.error
        );
    },

    tieneNivelCincoEnMapa_(mapa) {
        if (window.AppPermisos && typeof window.AppPermisos.esAdminNivelCinco === 'function') {
            if (window.AppPermisos.esAdminNivelCinco()) return true;
        }
        if (!mapa || typeof mapa !== 'object') return false;
        for (const kDep of Object.keys(mapa)) {
            const valDep = mapa[kDep];
            if (valDep && typeof valDep === 'object') {
                if (Number(valDep.nivper ?? valDep.nivPer ?? valDep.nivel ?? 0) >= 5 || Number(valDep.poderTotal) === 1) {
                    return true;
                }
                for (const kSub of Object.keys(valDep)) {
                    const valSub = valDep[kSub];
                    if (valSub && typeof valSub === 'object') {
                        if (Number(valSub.nivper ?? valSub.nivPer ?? valSub.nivel ?? 0) >= 5 || Number(valSub.poderTotal) === 1) {
                            return true;
                        }
                    }
                }
            } else if (Number(valDep) >= 5) {
                return true;
            }
        }
        return false;
    },

    async inicializarMain() {
        const noEmp = this.obtenerNumeroEmpleadoActual();
        const [permisosUsuario] = await Promise.all([
            this.resolverPermisosUsuario(noEmp, true),
            this.asegurarCatalogosCargados(true)
        ]);
        window.userPermisosCache = permisosUsuario;
        window.userNoEmpCache = noEmp;
        await this.actualizarEncabezadoRegional();
    },

    async asegurarCatalogosCargados(forzarRed = false) {
        const A = window.SriAislamiento;
        const claveCache = this.obtenerClaveCache_();
        const datosEnCache = A.getItem(`sistema_cache_datos_${claveCache}`, { allowLegacyFallback: false });
        const tiempoCache = A.getItem(`sistema_cache_tiempo_${claveCache}`, { allowLegacyFallback: false });
        const ahora = new Date().getTime();

        if (!forzarRed && datosEnCache && tiempoCache && (ahora - Number(tiempoCache) < 30 * 60 * 1000)) {
            try {
                const parseado = JSON.parse(datosEnCache);
                const depsCache = parseado?.departamentos || parseado?.modulos || [];
                const subsCache = parseado?.submodulos || [];
                const regsCache = parseado?.regionales || [];

                if (depsCache.length > 0 && subsCache.length > 0 && regsCache.length > 0) {
                    this.datos = parseado;
                    window.allSubModulosData = subsCache;
                    window.allModulosData = depsCache;
                    return parseado;
                }
            } catch (e) { }
        }

        if (window.API && typeof window.API.obtenerCatalogoGral === 'function') {
            const noEmp = this.obtenerNumeroEmpleadoActual();
            const payloadCatalogo = {
                estatus: 'ACTIVO',
                ...(noEmp ? {
                    empAutor: noEmp,
                    noEmpleadoSesion: noEmp,
                    usuario: noEmp
                } : {})
            };

            for (let intento = 0; intento < 2; intento++) {
                try {
                    const respuestaRed = await window.API.obtenerCatalogoGral(payloadCatalogo);
                    if (respuestaRed && respuestaRed.success !== false) {
                        const depsRed = respuestaRed.departamentos || respuestaRed.modulos || [];
                        const subsRed = respuestaRed.submodulos || [];
                        window.allSubModulosData = subsRed;
                        window.allModulosData = depsRed;
                        if (depsRed.length > 0 || subsRed.length > 0) {
                            this.guardarEnCache(respuestaRed);
                            this.datos = respuestaRed;
                            return respuestaRed;
                        }
                    }
                } catch (err) { }
            }
        }

        return this.datos || { departamentos: [], submodulos: [], regionales: [], campos: [] };
    },

    async actualizarEncabezadoRegional() {
        const A = window.SriAislamiento;
        const labelRegional = document.getElementById('user-regional-display');
        if (!labelRegional) return;

        let claveRegUser = this.obtenerRegionActual();
        const claveCache = this.obtenerClaveCache_();

        let regionales = [];
        try {
            const cacheRaw = A.getItem(`sistema_cache_datos_${claveCache}`, { allowLegacyFallback: false });
            if (cacheRaw) {
                const cacheParsed = JSON.parse(cacheRaw);
                regionales = cacheParsed?.regionales || [];
            }
        } catch (e) { }

        if ((!regionales || regionales.length === 0) && window.API && typeof window.API.obtenerCatalogoGral === 'function') {
            try {
                const noEmp = this.obtenerNumeroEmpleadoActual();
                const resp = await window.API.obtenerCatalogoGral({
                    estatus: 'ACTIVO',
                    ...(noEmp ? {
                        empAutor: noEmp,
                        noEmpleadoSesion: noEmp,
                        usuario: noEmp
                    } : {})
                });
                if (resp && Array.isArray(resp.regionales)) {
                    regionales = resp.regionales;
                }
            } catch (e) { }
        }

        if (!claveRegUser && regionales.length > 0) {
            claveRegUser = String(
                regionales[0].SRIRegId ||
                regionales[0].sriregid ||
                regionales[0].claveReg ||
                regionales[0].regId || ''
            ).trim();
        }

        this.renderizarRegional(claveRegUser, regionales);
    },

    async resolverPermisosUsuario(noEmp, forzarRed = false) {
        const A = window.SriAislamiento;
        if (!forzarRed) {
            if (window.AppPermisos && typeof window.AppPermisos.obtenerMapa === 'function') {
                const mapaApp = window.AppPermisos.obtenerMapa();
                if (this.esMapaPermisosValido(mapaApp) && Object.keys(mapaApp).length > 0) {
                    return mapaApp;
                }
            }

            try {
                const rawPerm = A.getItem('sri_permisos_usuario', { allowLegacyFallback: false });
                if (rawPerm) {
                    const parsed = JSON.parse(rawPerm);
                    if (this.esMapaPermisosValido(parsed) && Object.keys(parsed).length > 0) {
                        if (window.AppPermisos && typeof window.AppPermisos.guardar === 'function') {
                            window.AppPermisos.guardar(parsed);
                        }
                        return parsed;
                    }
                }
            } catch (e) { }
        }

        if (noEmp && window.API && typeof window.API.obtenerMatrizSisPermisos === 'function') {
            try {
                const respMatriz = await window.API.obtenerMatrizSisPermisos({
                    numEmp: String(noEmp).trim(),
                    empAutor: String(noEmp).trim(),
                    noEmpleadoSesion: String(noEmp).trim(),
                    usuario: String(noEmp).trim()
                });
                const mapa = (respMatriz && respMatriz.success && respMatriz.permisos && typeof respMatriz.permisos === 'object')
                    ? respMatriz.permisos
                    : (this.esMapaPermisosValido(respMatriz) ? respMatriz : {});
                if (Object.keys(mapa).length > 0) {
                    if (window.AppPermisos && typeof window.AppPermisos.guardar === 'function') {
                        window.AppPermisos.guardar(mapa);
                    }
                    A.setItem('sri_permisos_usuario', JSON.stringify(mapa));
                    return mapa;
                }
            } catch (e) { }
        }

        return {};
    },

    async init(forzarRed = false) {
        mostrarCarga();

        try {
            const noEmp = this.obtenerNumeroEmpleadoActual();

            let [datosReales, permisosUsuario] = await Promise.all([
                this.asegurarCatalogosCargados(forzarRed),
                this.resolverPermisosUsuario(noEmp, true)
            ]);

            const depsIniciales = datosReales?.departamentos || datosReales?.modulos || [];
            if (depsIniciales.length === 0 && !forzarRed) {
                datosReales = await this.asegurarCatalogosCargados(true);
            }
            if ((!permisosUsuario || Object.keys(permisosUsuario).length === 0) && noEmp && !forzarRed) {
                permisosUsuario = await this.resolverPermisosUsuario(noEmp, true);
            }

            this.datos = datosReales || { departamentos: [], submodulos: [], regionales: [], campos: [] };
            window.userPermisosCache = permisosUsuario;
            window.userNoEmpCache = noEmp;

            const respuestaProcesada = this.procesarRespuestaServidor(this.datos) || {};

            let claveRegUser = this.obtenerRegionActual();

            if (!claveRegUser && Array.isArray(respuestaProcesada.regionales) && respuestaProcesada.regionales.length > 0) {
                claveRegUser = String(
                    respuestaProcesada.regionales[0].SRIRegId ||
                    respuestaProcesada.regionales[0].sriregid ||
                    respuestaProcesada.regionales[0].claveReg ||
                    respuestaProcesada.regionales[0].regId || ''
                ).trim();
            }

            if (typeof this.renderizarRegional === 'function') {
                this.renderizarRegional(claveRegUser, respuestaProcesada.regionales || []);
            }

            if (typeof this.renderizarFiltroCampos === 'function') {
                this.renderizarFiltroCampos(respuestaProcesada.campos || [], claveRegUser);
            }

            const fuenteModulos = respuestaProcesada.departamentos || respuestaProcesada.modulos || [];
            window.allModulosData = fuenteModulos;

            this.pintarTarjetasDepartamentos(fuenteModulos);
        } finally {
            ocultarCarga();
        }
    },

    guardarEnCache(respuestaServidor) {
        const A = window.SriAislamiento;
        const claveCache = this.obtenerClaveCache_();
        const deps = respuestaServidor.departamentos || respuestaServidor.modulos || [];
        const subs = respuestaServidor.submodulos || [];
        const datosReales = {
            success: respuestaServidor.success !== undefined ? respuestaServidor.success : true,
            departamentos: deps,
            regionales: respuestaServidor.regionales || [],
            campos: respuestaServidor.campos || [],
            submodulos: subs
        };

        A.setItem(`sistema_cache_datos_${claveCache}`, JSON.stringify(datosReales));
        A.setItem(`sistema_cache_tiempo_${claveCache}`, String(new Date().getTime()));
        window.allSubModulosData = subs;
        window.allModulosData = deps;
    },

    procesarRespuestaServidor(respuesta) {
        if (!respuesta) return null;
        if (typeof respuesta === 'string') {
            try {
                return JSON.parse(respuesta);
            } catch (e) {
                return respuesta;
            }
        }
        return respuesta;
    },

    puedeVerEntradaPermiso(entrada) {
        if (entrada === undefined || entrada === null) return false;
        if (typeof entrada === 'object') {
            const niv = Number(entrada.nivper ?? entrada.nivPer ?? entrada.SRIPermEm ?? entrada.nivel ?? 0) || 0;
            if (niv >= 5 || Number(entrada.poderTotal) === 1) return true;
            if (entrada.ver !== undefined) return Number(entrada.ver) === 1;
            return niv >= 1;
        }
        return Number(entrada) >= 1;
    },

    pintarTarjetasDepartamentos(listaDepartamentos) {
        const contenedorMenu = document.getElementById('menu-dinamico-departamentos');
        if (!contenedorMenu) return;

        const permisosUsuario = this.esMapaPermisosValido(window.userPermisosCache)
            ? window.userPermisosCache
            : ((window.AppPermisos && typeof window.AppPermisos.obtenerMapa === 'function') ? window.AppPermisos.obtenerMapa() : {});

        const esAdminTotal = this.tieneNivelCincoEnMapa_(permisosUsuario);

        const submodulosCrudos = window.allSubModulosData || (this.datos && this.datos.submodulos) || [];
        const submodulosTotales = submodulosCrudos.map(sub => ({
            SRIModId: String(sub.SRIModId ?? sub.srimodid ?? sub.ClaveDep ?? sub.claveDep ?? '').trim(),
            SRISubMId: String(sub.SRISubMId ?? sub.srisubmid ?? sub.SModClave ?? sub.sModClave ?? sub.id ?? '').trim(),
            SRISubMDes: String(sub.SRISubMDes ?? sub.srimodmdes ?? sub.SRIModNom ?? sub.SModNom ?? 'Submódulo').trim(),
            SRISubMIco: sub.SRISubMIco ?? sub.srisubmico ?? sub.SModIcon ?? sub.icono ?? ''
        }));

        let modulosFuente = listaDepartamentos;
        if (!modulosFuente || modulosFuente.length === 0) {
            modulosFuente = window.allModulosData || (this.datos && this.datos.modulos) || [];
        }

        let htmlAcumulado = '';

        modulosFuente.forEach((dep) => {
            const modId = String(dep.SRIModId ?? dep.srimodid ?? dep.claveDep ?? dep.id ?? '').trim();
            const claveDep = String(dep.SRIModNomC ?? dep.srimodnomc ?? dep.nomCorDep ?? dep.claveDep ?? '').toUpperCase().trim();
            const nombreDepReal = String(
                dep.nomDep ||
                dep.SRIModNom ||
                dep.srimodnom ||
                dep.SRIModDesc ||
                dep.srimoddesc ||
                dep.nombre ||
                dep.descripcion ||
                dep.ModNom ||
                dep.Nombre ||
                'Módulo'
            );

            let iconoSvgCrudo = dep.SRIModIcon || dep.srimodicon || dep.icono || '';
            let iconoSvgHtml = '';

            if (iconoSvgCrudo && iconoSvgCrudo.trim() !== '') {
                iconoSvgHtml = iconoSvgCrudo.includes('width=')
                    ? iconoSvgCrudo
                    : iconoSvgCrudo.replace('<svg', '<svg width="24" height="24"');
            } else {
                iconoSvgHtml = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-folder"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>`;
            }

            const submodulosDelModulo = submodulosTotales.filter(sub => {
                return sub.SRIModId === modId || (claveDep && sub.SRIModId.toUpperCase() === claveDep);
            });

            const permisosMod =
                permisosUsuario[modId] ||
                permisosUsuario[Number(modId)] ||
                (claveDep && permisosUsuario[claveDep]) ||
                permisosUsuario[String(modId).toLowerCase()] ||
                null;

            const submodulosPermitidos = esAdminTotal
                ? submodulosDelModulo
                : submodulosDelModulo.filter(sub => {
                    if (window.AppPermisos && typeof window.AppPermisos.puedeVerSubmodulo === 'function') {
                        return window.AppPermisos.puedeVerSubmodulo(modId, sub.SRISubMId);
                    }
                    if (!permisosMod) return false;
                    if (typeof permisosMod === 'object') {
                        const entradaSub = permisosMod[sub.SRISubMId] ?? permisosMod[Number(sub.SRISubMId)] ?? permisosMod[String(sub.SRISubMId)];
                        return this.puedeVerEntradaPermiso(entradaSub);
                    }
                    return this.puedeVerEntradaPermiso(permisosMod);
                });

            if (esAdminTotal || submodulosPermitidos.length > 0) {
                const destinoSlug = (claveDep || modId).toLowerCase();
                const textoSubmodulos = submodulosPermitidos.length > 0
                    ? `${submodulosPermitidos.length} submódulos disponibles`
                    : 'Acceso total disponible';

                htmlAcumulado += `
                <button onclick="seleccionarModulo('${destinoSlug}', '${modId}', this)" 
                    class="area-btn border-stone-200 flex flex-col items-center justify-center p-6 rounded-xl border hover:border-[#249444] hover:bg-emerald-50/50 transition-all text-center cursor-pointer group shadow-sm bg-white">
                    <div class="w-12 h-12 rounded-xl bg-emerald-50 text-[#249444] flex items-center justify-center group-hover:bg-[#249444] group-hover:text-white transition-all mb-3 shadow-inner [&>svg]:w-6 [&>svg]:h-6">
                        ${iconoSvgHtml}
                    </div>
                    <span class="uppercase text-xs font-bold text-stone-700 group-hover:text-[#249444] tracking-wide">${nombreDepReal}</span>
                    <span class="text-[10px] text-stone-400 mt-1">${textoSubmodulos}</span>
                </button>`;
            }
        });

        if (!htmlAcumulado) {
            contenedorMenu.innerHTML = '<p class="text-xs text-stone-400 col-span-full text-center py-8">No hay módulos disponibles con permisos asignados para este usuario.</p>';
            return;
        }

        contenedorMenu.innerHTML = htmlAcumulado;
    },

    renderizarRegional(claveReg, regionales) {
        const listaReg = Array.isArray(regionales) ? regionales : [];
        const infoRegional = listaReg.find(r => {
            const rId = String(r.SRIRegId ?? r.sriregid ?? r.claveReg ?? r.regId ?? '').trim();
            return claveReg && rId.toLowerCase() === String(claveReg).toLowerCase();
        }) || listaReg[0] || null;

        const idFinal = String(
            claveReg ||
            (infoRegional && (infoRegional.SRIRegId ?? infoRegional.sriregid ?? infoRegional.claveReg ?? infoRegional.regId)) ||
            ''
        ).trim();

        const nombreRegionalOficial = infoRegional
            ? String(infoRegional.SRIRegNom || infoRegional.sriregnom || infoRegional.regional || infoRegional.nombre || infoRegional.NomReg || '').trim()
            : '';

        const labelRegional = document.getElementById('user-regional-display');
        if (labelRegional) {
            if (idFinal && nombreRegionalOficial) {
                labelRegional.textContent = `${idFinal} - ${nombreRegionalOficial}`;
            } else {
                labelRegional.textContent = idFinal || nombreRegionalOficial || 'REGIONAL NO ASIGNADA';
            }
        }
    },

    renderizarFiltroCampos(campos, claveReg) {
        const A = window.SriAislamiento;
        const listaCampos = Array.isArray(campos) ? campos : [];
        const camposFiltradosPorReg = claveReg
            ? listaCampos.filter(c => {
                const regC = String(c.SRIRegId ?? c.sriregid ?? c.claveReg ?? c.regId ?? '').trim();
                return regC.toLowerCase() === String(claveReg).toLowerCase();
            })
            : listaCampos;

        const camposDeLaRegional = camposFiltradosPorReg.length > 0 ? camposFiltradosPorReg : listaCampos;

        const selectFiltro = document.getElementById('filtro-campos-regional');
        const labelCampo = document.getElementById('user-campo-display');

        let usuarioActivoObjTemp = {};
        try { usuarioActivoObjTemp = JSON.parse(A.getItem('usuarioActivo', { allowLegacyFallback: false }) || '{}'); } catch (e) { }

        const claveCentroUser = String(
            A.getItem('centro_activo_actual', { allowLegacyFallback: false }) ||
            usuarioActivoObjTemp.SRICenId ||
            usuarioActivoObjTemp.sricenid ||
            usuarioActivoObjTemp.claveCentro ||
            usuarioActivoObjTemp.cenId ||
            usuarioActivoObjTemp.centroId ||
            usuarioActivoObjTemp.campoId ||
            ''
        ).trim();

        const campoEncontrado = camposDeLaRegional.find(campo => {
            const cId = String(campo.SRICenId ?? campo.sricenid ?? campo.claveCentro ?? campo.cenId ?? campo.centroId ?? '').trim();
            return claveCentroUser && cId.toLowerCase() === claveCentroUser.toLowerCase();
        });

        let textoCampoActivo = 'NO ASIGNADO';
        if (campoEncontrado) {
            const cIdFinal = String(campoEncontrado.SRICenId ?? campoEncontrado.sricenid ?? campoEncontrado.claveCentro ?? campoEncontrado.cenId ?? '').trim();
            const cNomFinal = String(
                campoEncontrado.SRICenNom ||
                campoEncontrado.sricennom ||
                campoEncontrado.centro ||
                campoEncontrado.nombreCentro ||
                campoEncontrado.NomCentro ||
                campoEncontrado.nombre ||
                ''
            ).trim();
            textoCampoActivo = cNomFinal ? `${cIdFinal} - ${cNomFinal}` : cIdFinal;
        } else if (claveCentroUser) {
            textoCampoActivo = claveCentroUser;
        } else if (camposDeLaRegional.length === 1) {
            const unico = camposDeLaRegional[0];
            const uId = String(unico.SRICenId ?? unico.sricenid ?? unico.claveCentro ?? unico.cenId ?? '').trim();
            const uNom = String(unico.SRICenNom || unico.sricennom || unico.centro || unico.nombreCentro || unico.NomCentro || '').trim();
            textoCampoActivo = (uId && uNom) ? `${uId} - ${uNom}` : (uId || uNom || 'NO ASIGNADO');
        }

        if (labelCampo) {
            labelCampo.textContent = textoCampoActivo;
        }

        if (selectFiltro) {
            selectFiltro.innerHTML = '<option value="">Seleccionar campo</option>';
            camposDeLaRegional.forEach(campo => {
                const cId = String(campo.SRICenId ?? campo.sricenid ?? campo.claveCentro ?? campo.cenId ?? campo.centroId ?? '').trim();
                const cNom = String(
                    campo.SRICenNom ||
                    campo.sricennom ||
                    campo.centro ||
                    campo.nombreCentro ||
                    campo.NomCentro ||
                    campo.nombre ||
                    ''
                ).trim();

                selectFiltro.innerHTML += `<option value="${cId}">${cId}${cNom ? ' - ' + cNom : ''}</option>`;
            });

            if (claveCentroUser) {
                selectFiltro.value = claveCentroUser;
            }

            if (labelCampo) labelCampo.classList.remove('hidden');
            selectFiltro.classList.add('hidden');
        }
    },

    filtrarPorCampo() {
        const departamentosBase = this.datos?.departamentos || this.datos?.modulos || window.allModulosData || [];
        if (!departamentosBase.length) return;
        this.pintarTarjetasDepartamentos(departamentosBase);
    },

    seleccionarDepartamento(NomCorDep, elementoBtn) {
        const A = window.SriAislamiento;
        document.querySelectorAll('.area-btn').forEach(btn => {
            btn.classList.remove('border-[#249444]', 'bg-emerald-50/80', 'shadow-sm');
            btn.classList.add('border-stone-200');
            let divIcon = btn.querySelector('div');
            if (divIcon) {
                divIcon.classList.remove('bg-[#249444]', 'text-white');
                divIcon.classList.add('bg-emerald-50', 'text-[#249444]');
            }
        });

        elementoBtn.classList.remove('border-stone-200');
        elementoBtn.classList.add('border-[#249444]', 'bg-emerald-50/80', 'shadow-sm');
        let iconoDiv = elementoBtn.querySelector('div');
        if (iconoDiv) {
            iconoDiv.classList.remove('bg-emerald-50', 'text-[#249444]');
            iconoDiv.classList.add('bg-[#249444]', 'text-white');
        }

        const deptoKey = NomCorDep.toString().toLowerCase().trim().replace(/\s+/g, '');
        A.setItem('depto_activo', deptoKey);

        setTimeout(() => {
            window.location.href = `main.html?depto=${deptoKey}`;
        }, 150);
    }
};

// ==========================================
// 3. PUENTES GLOBALES PARA EL HTML
// ==========================================
function filtrarPorCampoRegional(claveCentro) {
    const A = window.SriAislamiento;
    if (claveCentro) {
        A.setItem('centro_activo_actual', String(claveCentro).trim());
    } else {
        A.removeItem('centro_activo_actual', { removeLegacy: false });
    }
    SistemaGlobal.filtrarPorCampo(claveCentro);
}

function seleccionarDepartamento(NomCorDep, elementoBtn) {
    SistemaGlobal.seleccionarDepartamento(NomCorDep, elementoBtn);
}

function seleccionarModulo(claveDep, modId, elementoBtn) {
    SistemaGlobal.seleccionarDepartamento(claveDep, elementoBtn);
}

// ==========================================
// 4. DISPARADOR ÚNICO DE INICIO
// ==========================================
function arrancarAppGlobal_() {
    if (window.__sriAppIniciada) return;
    window.__sriAppIniciada = true;

    const A = window.SriAislamiento;
    const urlParams = new URLSearchParams(window.location.search);
    const deptoParam = String(urlParams.get('depto') || '').trim().toLowerCase();
    const abrirReuFlag = A.getItem('sri_reu_abrir_modulo', { allowLegacyFallback: false }) === '1';

    if (deptoParam === 'sistemas' || deptoParam === 'cirnosis' || abrirReuFlag) {
        A.setItem('depto_activo', 'cirnosis');
    }

    AuthGuard.verificarAcceso();

    const deptoGuardado = A.getItem('depto_activo', { allowLegacyFallback: false });
    if (!urlParams.get('depto') && deptoGuardado && window.location.pathname.includes('main.html')) {
        window.history.replaceState({}, '', `main.html?depto=${deptoGuardado}`);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arrancarAppGlobal_);
} else {
    arrancarAppGlobal_();
}

// ==========================================
// UTILIDAD CENTRALIZADA PARA SUBMÓDULOS DINÁMICOS
// ==========================================
window.AppConfigUtils = {
    crearOpcionesDinamicas(claveDepDepto, deptoKey) {
        const A = window.SriAislamiento;
        let fuenteDatos = window.allSubModulosData || (SistemaGlobal.datos && SistemaGlobal.datos.submodulos);

        if (!fuenteDatos || !Array.isArray(fuenteDatos)) {
            const claveCache = SistemaGlobal.obtenerClaveCache_();
            try {
                const cacheRaw = A.getItem(`sistema_cache_datos_${claveCache}`, { allowLegacyFallback: false });
                if (cacheRaw) {
                    const parsed = JSON.parse(cacheRaw);
                    fuenteDatos = parsed?.submodulos || [];
                    window.allSubModulosData = fuenteDatos;
                }
            } catch (e) { }
        }

        if (!fuenteDatos || !Array.isArray(fuenteDatos)) {
            return [];
        }

        const submodulosFiltrados = fuenteDatos.filter(item => {
            const depModId = String(item.SRIModId || item.srimodid || '').trim();
            const depClaveDep = String(item.ClaveDep || item.sModClave || item.claveDep || item.SRIDepId || '').trim();
            const depNomC = String(item.SRIModNomC || item.srimodnomc || '').trim();

            const busqueda = String(claveDepDepto).trim().toUpperCase();

            const coincideDepto =
                depModId.toUpperCase() === busqueda ||
                depClaveDep.toUpperCase() === busqueda ||
                depNomC.toUpperCase() === busqueda ||
                depModId.toLowerCase() === String(deptoKey).toLowerCase();

            if (!coincideDepto) return false;

            const idSub = String(item.SRISubMId || item.srisubmid || item.SModClave || item.sModClave || item.id || '').trim();
            if (window.AppPermisos && typeof window.AppPermisos.puedeVerSubmodulo === 'function') {
                return window.AppPermisos.puedeVerSubmodulo(depModId || claveDepDepto, idSub);
            }
            return true;
        });

        return submodulosFiltrados.map(sub => {
            const idSheet = String(sub.SRISubMId || sub.srisubmid || sub.SModClave || sub.sModClave || sub.id);
            const nombreSheet = String(sub.SRIModNom || sub.SRISubMDes || sub.srimodmdes || sub.SModNom || sub.sModNom || sub.nombre || 'Submódulo');
            const iconoSheet = sub.SRISubMIco || sub.srisubmico || sub.SModIcon || sub.sModIcon || sub.icono || '';

            const iconoPorDefecto = "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><rect width='18' height='18' x='3' y='3' rx='2'/></svg>";

            return {
                id: idSheet,
                title: nombreSheet,
                icon: iconoSheet && iconoSheet.trim() !== "" ? iconoSheet : iconoPorDefecto,
                action: `manejarAccionSeccion_${deptoKey}('${idSheet}')`
            };
        });
    }
};

// ==========================================
// MENÚ DESPLEGABLE DE SALIR Y CAMBIO DE CONTRASEÑA
// ==========================================
function toggleMenuSalir(event) {
    if (event) event.stopPropagation();
    const dropdown = document.getElementById('dropdown-salir');
    if (!dropdown) return;
    dropdown.classList.toggle('hidden');
}

document.addEventListener('click', (event) => {
    const dropdown = document.getElementById('dropdown-salir');
    const btn = document.getElementById('btn-menu-salir');
    if (!dropdown || dropdown.classList.contains('hidden')) return;
    if (btn && btn.contains(event.target)) return;
    if (!dropdown.contains(event.target)) {
        dropdown.classList.add('hidden');
    }
});

function toggleVisibilidadPassword(inputId, iconoId) {
    const input = document.getElementById(inputId);
    const icono = document.getElementById(iconoId);
    if (!input) return;

    const mostrar = input.type === 'password';
    input.type = mostrar ? 'text' : 'password';

    if (icono) {
        icono.innerHTML = mostrar
            ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line>`
            : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
    }
}

function validarReglasPassword(pass) {
    const valor = String(pass || '');
    return {
        longitud: valor.length >= 8,
        mayus: /[A-ZÁÉÍÓÚÑ]/.test(valor),
        numero: /[0-9]/.test(valor),
        signo: /[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ\s]/.test(valor)
    };
}

function esPasswordSegura(pass) {
    const r = validarReglasPassword(pass);
    return r.longitud && r.mayus && r.numero && r.signo;
}

function actualizarEstiloRequisito(elementoId, cumplido, tieneTexto) {
    const el = document.getElementById(elementoId);
    if (!el) return;

    const bullet = el.querySelector('span:first-child');
    el.classList.remove('text-stone-500', 'text-emerald-700', 'text-red-500');

    if (cumplido) {
        el.classList.add('text-emerald-700');
        if (bullet) bullet.textContent = '✓';
    } else if (tieneTexto) {
        el.classList.add('text-red-500');
        if (bullet) bullet.textContent = '✕';
    } else {
        el.classList.add('text-stone-500');
        if (bullet) bullet.textContent = '•';
    }
}

function evaluarSeguridadPassword() {
    const passNueva = document.getElementById('pass-nueva')?.value || '';
    const tieneTexto = passNueva.length > 0;
    const reglas = validarReglasPassword(passNueva);

    actualizarEstiloRequisito('req-longitud', reglas.longitud, tieneTexto);
    actualizarEstiloRequisito('req-mayus', reglas.mayus, tieneTexto);
    actualizarEstiloRequisito('req-numero', reglas.numero, tieneTexto);
    actualizarEstiloRequisito('req-signo', reglas.signo, tieneTexto);
}

function abrirModalCambiarPassword() {
    const dropdown = document.getElementById('dropdown-salir');
    if (dropdown) dropdown.classList.add('hidden');

    const modal = document.getElementById('modal-cambiar-password');
    const form = document.getElementById('form-cambiar-password');
    const msg = document.getElementById('mensaje-cambio-password');

    if (form) form.reset();

    ['pass-actual', 'pass-nueva', 'pass-confirmar'].forEach((id) => {
        const inp = document.getElementById(id);
        if (inp) inp.type = 'password';
    });

    ['ojo-pass-actual', 'ojo-pass-nueva', 'ojo-pass-confirmar'].forEach((ojoId) => {
        const ojo = document.getElementById(ojoId);
        if (ojo) {
            ojo.innerHTML = `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
        }
    });

    evaluarSeguridadPassword();

    if (msg) {
        msg.textContent = '';
        msg.className = 'hidden text-xs font-semibold rounded-lg px-3 py-2';
    }
    if (modal) modal.style.display = 'flex';
}

function cerrarModalCambiarPassword() {
    const modal = document.getElementById('modal-cambiar-password');
    if (modal) modal.style.display = 'none';
}

function mostrarMensajePassword(texto, esExito) {
    const msg = document.getElementById('mensaje-cambio-password');
    if (!msg) return;
    msg.textContent = texto;
    msg.classList.remove('hidden');
    msg.className = esExito
        ? 'text-xs font-semibold rounded-lg px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200'
        : 'text-xs font-semibold rounded-lg px-3 py-2 bg-red-50 text-red-600 border border-red-200';
}

async function guardarNuevaPassword(event) {
    event.preventDefault();

    const passActual = document.getElementById('pass-actual')?.value || '';
    const passNueva = document.getElementById('pass-nueva')?.value || '';
    const passConfirmar = document.getElementById('pass-confirmar')?.value || '';
    const btnGuardar = document.getElementById('btn-guardar-password');

    evaluarSeguridadPassword();

    if (!esPasswordSegura(passNueva)) {
        mostrarMensajePassword(
            'La nueva contraseña debe tener al menos 8 caracteres, incluir mayúsculas, 1 número y 1 signo especial.',
            false
        );
        return;
    }

    if (passNueva !== passConfirmar) {
        mostrarMensajePassword('La nueva contraseña y su confirmación no coinciden.', false);
        return;
    }

    if (passActual === passNueva) {
        mostrarMensajePassword('La nueva contraseña debe ser distinta a la actual.', false);
        return;
    }

    const noEmp = SistemaGlobal.obtenerNumeroEmpleadoActual();

    if (!noEmp) {
        mostrarMensajePassword('No se pudo identificar el número de empleado de la sesión.', false);
        return;
    }

    if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.textContent = 'Guardando...';
    }

    try {
        if (!window.API || typeof window.API.cambiarPasswordUsuario !== 'function') {
            mostrarMensajePassword('No está disponible el servicio de conexión.', false);
            return;
        }

        const resp = await window.API.cambiarPasswordUsuario({
            numEmp: noEmp,
            noEmp: noEmp,
            passActual: passActual,
            passwordActual: passActual,
            passNueva: passNueva,
            nuevaPassword: passNueva
        });

        if (resp && resp.success) {
            mostrarMensajePassword(resp.message || 'Contraseña actualizada correctamente.', true);
            setTimeout(() => {
                cerrarModalCambiarPassword();
            }, 1200);
        } else {
            mostrarMensajePassword((resp && resp.message) || 'No se pudo actualizar la contraseña.', false);
        }
    } catch (err) {
        mostrarMensajePassword('Error de comunicación al intentar cambiar la contraseña.', false);
    } finally {
        if (btnGuardar) {
            btnGuardar.disabled = false;
            btnGuardar.textContent = 'Guardar contraseña';
        }
    }
}

// ==========================================
// CIFRADO DINÁMICO POR SESIÓN PARA RUTAS (HASH)
// ==========================================
window.SriRutaSegura = window.SriRutaSegura || (function () {
    const PREFIJO = 'sri_';
    const SAL_BASE = 'CIRNO_2026_SRI_SEGURIDAD';
    const CLAVE_NONCE = 'sri_route_nonce';

    function obtenerSemillaSesion() {
        const A = window.SriAislamiento;
        try {
            let nonce = A.getItem(CLAVE_NONCE, { allowLegacyFallback: false });
            if (!nonce) {
                const rand = Math.random().toString(36).slice(2, 10);
                nonce = `${Date.now().toString(36)}_${rand}`;
                A.setItem(CLAVE_NONCE, nonce);
            }
            return `${SAL_BASE}:${A.env.slug}:${nonce}`;
        } catch (e) {
            return SAL_BASE;
        }
    }

    function obtenerLlaveBytes(semilla) {
        const raw = new TextEncoder().encode(semilla);
        const key = new Uint8Array(32);
        for (let i = 0; i < 32; i++) {
            key[i] = raw[i % raw.length] ^ ((i * 31 + 17) & 0xff);
        }
        return key;
    }

    return {
        cifrar(claveDep, subId = '') {
            const dep = String(claveDep || '').trim();
            const sub = subId ? String(subId).trim() : '';
            const payload = sub ? `${dep}:${sub}` : `${dep}`;

            const s1 = Math.floor(Math.random() * 255) + 1;
            const s2 = Math.floor(Math.random() * 255) + 1;

            const datos = new TextEncoder().encode(payload);
            const key = obtenerLlaveBytes(obtenerSemillaSesion());

            const out = new Uint8Array(datos.length + 2);
            out[0] = s1;
            out[1] = s2;

            for (let i = 0; i < datos.length; i++) {
                const mascara = key[i % key.length] ^ ((s1 + i * 13) & 0xff) ^ ((s2 * 7) & 0xff);
                out[i + 2] = datos[i] ^ mascara;
            }

            let bin = '';
            out.forEach(b => { bin += String.fromCharCode(b); });
            const b64Url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            return `${PREFIJO}${b64Url}`;
        },

        descifrar(tokenHash) {
            try {
                const limpio = String(tokenHash || '').replace(/^#\/?/, '').trim();
                if (!limpio.startsWith(PREFIJO)) return null;

                let b64 = limpio.slice(PREFIJO.length).replace(/-/g, '+').replace(/_/g, '/');
                while (b64.length % 4) b64 += '=';

                const bin = atob(b64);
                const raw = Uint8Array.from(bin, c => c.charCodeAt(0));
                if (raw.length < 3) return null;

                const s1 = raw[0];
                const s2 = raw[1];
                const key = obtenerLlaveBytes(obtenerSemillaSesion());

                const orig = new Uint8Array(raw.length - 2);
                for (let i = 0; i < orig.length; i++) {
                    const mascara = key[i % key.length] ^ ((s1 + i * 13) & 0xff) ^ ((s2 * 7) & 0xff);
                    orig[i] = raw[i + 2] ^ mascara;
                }

                const texto = new TextDecoder().decode(orig);
                const [claveDep, subId] = texto.split(':');
                if (!claveDep) return null;

                return {
                    claveDep: String(claveDep).trim(),
                    seccion: subId ? String(subId).trim() : ''
                };
            } catch (e) {
                return null;
            }
        }
    };
})();

// ==========================================
// NAVEGACIÓN DIRECTA AL MENÚ PRINCIPAL DESDE EL LOGO
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const logoHeader = document.querySelector('header .inifap-logo-wrapperIndex');
    if (!logoHeader) return;

    if (logoHeader.dataset.sriNavBound === 'true') return;
    logoHeader.dataset.sriNavBound = 'true';

    if (!window.location.pathname.toLowerCase().includes('index.html')) {
        logoHeader.style.cursor = 'pointer';
        logoHeader.setAttribute('role', 'button');
        logoHeader.setAttribute('tabindex', '0');
        logoHeader.setAttribute('title', 'Ir al Panel de Menú Principal');

        const irAlMenuPrincipal = (evento) => {
            if (evento) evento.preventDefault();
            const A = window.SriAislamiento;
            try {
                A.removeItem('submoduloActivoId', { removeLegacy: false });
                A.removeItem('seccion_activa_actual', { removeLegacy: false });
                Object.keys(sessionStorage).forEach((clave) => {
                    if (clave.includes('submodulo_activo_')) {
                        sessionStorage.removeItem(clave);
                    }
                });
            } catch (_) {}

            window.location.href = './index.html';
        };

        logoHeader.addEventListener('click', irAlMenuPrincipal);
        logoHeader.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                irAlMenuPrincipal(e);
            }
        });
    }
});

// ==========================================
// MANITA (CURSOR POINTER) EN TÍTULOS Y ELEMENTOS CLICABLES
// ==========================================
(function activarManitaEnClicables_() {
    const ESTILO_ID = 'sri-cursor-pointer-style';

    function inyectarEstilosCursor_() {
        if (document.getElementById(ESTILO_ID)) return;
        const style = document.createElement('style');
        style.id = ESTILO_ID;
        style.textContent = `
            a[href],
            button:not(:disabled),
            [role="button"],
            [onclick],
            .area-btn,
            .area-btn h1,
            .area-btn h2,
            .area-btn h3,
            .area-btn h4,
            .area-btn h5,
            .area-btn h6,
            [onclick] h1,
            [onclick] h2,
            [onclick] h3,
            [onclick] h4,
            [onclick] h5,
            [onclick] h6,
            [role="button"] h1,
            [role="button"] h2,
            [role="button"] h3,
            [role="button"] h4,
            [role="button"] h5,
            [role="button"] h6,
            a[href] h1,
            a[href] h2,
            a[href] h3,
            a[href] h4,
            a[href] h5,
            a[href] h6,
            button h1,
            button h2,
            button h3,
            button h4,
            button h5,
            button h6,
            .sri-titulo-clic {
                cursor: pointer !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function marcarTitulosClicables_(raiz = document) {
        if (!raiz || typeof raiz.querySelectorAll !== 'function') return;

        const candidatos = raiz.querySelectorAll(
            'h1, h2, h3, h4, h5, h6, [onclick], [role="button"], a[href]'
        );

        candidatos.forEach((el) => {
            const esEncabezado = /^H[1-6]$/.test(el.tagName);
            const tieneAccionDirecta =
                el.hasAttribute('onclick') ||
                el.getAttribute('role') === 'button' ||
                (el.tagName === 'A' && el.hasAttribute('href'));

            const estaDentroDeClicable = Boolean(
                el.closest('[onclick], [role="button"], a[href], button, .area-btn')
            );

            if ((esEncabezado && (tieneAccionDirecta || estaDentroDeClicable)) || tieneAccionDirecta) {
                el.classList.add('sri-titulo-clic');
                el.style.cursor = 'pointer';
            }
        });
    }

    function iniciar_() {
        inyectarEstilosCursor_();
        marcarTitulosClicables_(document);

        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver((mutations) => {
                for (const mut of mutations) {
                    mut.addedNodes.forEach((nodo) => {
                        if (nodo && nodo.nodeType === 1) {
                            marcarTitulosClicables_(nodo);
                        }
                    });
                }
            });

            observer.observe(document.body || document.documentElement, {
                childList: true,
                subtree: true
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar_);
    } else {
        iniciar_();
    }
})();
