// js/cirnorh/asistencia/RhAsisCasc.js
(function () {
    let _camposCargadosEnSesion = false;
    let _permisoActualCache = null;
    let _centroRestringidoActual = "";
    let _cacheBiometricoPorClave = {};
    let _tabActivaAsistencia = "paso1";

    document.addEventListener("DOMContentLoaded", function () {
        if (document.getElementById('selectCentroCargaAdmin') && typeof RhAsisCasc.cargarCamposPorRegional === "function") {
            RhAsisCasc.cargarCamposPorRegional();
        }
    });

    function obtenerClaveCacheAsis_() {
        if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
            return window.SistemaGlobal.obtenerClaveCache_();
        }
        const emp = RhAsisCasc.obtenerNumEmpleadoLogueado() || 'anon';
        const reg = RhAsisCasc.obtenerRegionUsuarioLogueado() || 'sinreg';
        return `${emp}_${reg}`;
    }

    function obtenerLlaveCacheBiometrico_(nivel, centroUsuario) {
        const base = obtenerClaveCacheAsis_();
        const restriccion = (nivel < 4 && centroUsuario) ? RhAsisCasc.normalizarIdCentro(centroUsuario) : 'todos';
        return `${base}_niv${nivel}_cen${restriccion}`;
    }

    window.RhAsisCasc = {
        registrosBiometrico: [],
        rawHeaderGlobal: [
            "Centro", "Núm. Emp", "Hra.Entrada", "Hra. Salida",
            "Hra.Registro", "Registro", "Fecha Reg.", "Día Reg.",
            "Retardo Men.", "Retardo Med.", "Retardo May.", "Falta"
        ],

        urlsSistemasExternos: {
            paso1: {
                titulo: 'Paso 1 · Conexión Biométricos',
                url: 'http://biometrico.inifap.gob.mx/LoginBio.aspx?ReturnUrl=%2f',
                ventanaNombre: 'VisorBiometricoINIFAP'
            },
            paso2: {
                titulo: 'Paso 2 · Conexión SIGI',
                url: 'https://sigi.inifap.gob.mx/Login.aspx?ReturnUrl=%2flogueo.aspx'
            }
        },

        abrirVentanaBiometrico: function () {
            const config = RhAsisCasc.urlsSistemasExternos.paso1;
            if (!config) return null;
            const ancho = Math.min(1280, Math.floor(window.screen.availWidth * 0.9));
            const alto = Math.min(820, Math.floor(window.screen.availHeight * 0.88));
            const izquierda = Math.max(0, Math.floor((window.screen.availWidth - ancho) / 2));
            const arriba = Math.max(0, Math.floor((window.screen.availHeight - alto) / 2));

            const win = window.open(
                config.url,
                config.ventanaNombre,
                `width=${ancho},height=${alto},left=${izquierda},top=${arriba},resizable=yes,scrollbars=yes,status=yes`
            );
            if (win && typeof win.focus === 'function') {
                win.focus();
            }
            return win;
        },

        cambiarTabAsistencia: function (tabId) {
            const tabsValidas = ['paso1', 'paso2', 'paso3'];
            if (!tabsValidas.includes(tabId)) return;
            _tabActivaAsistencia = tabId;

            tabsValidas.forEach(id => {
                const btn = document.getElementById(`tab-btn-${id}`);
                const panel = document.getElementById(`tab-panel-${id}`);
                const activo = (id === tabId);

                if (btn) {
                    btn.className = activo
                        ? "px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer bg-[#249444] text-white shadow-xs"
                        : "px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer bg-stone-100 hover:bg-stone-200 text-stone-700";
                }
                if (panel) {
                    panel.classList.toggle('hidden', !activo);
                }
            });

            if (tabId === 'paso1' || tabId === 'paso2') {
                const iframe = document.getElementById(`iframe-${tabId}`);
                const config = RhAsisCasc.urlsSistemasExternos[tabId];
                if (iframe && config && (!iframe.getAttribute('src') || iframe.getAttribute('src') === 'about:blank')) {
                    iframe.src = config.url;
                }
            }
        },

        recargarIframeTab: function (tabId) {
            const iframe = document.getElementById(`iframe-${tabId}`);
            const config = RhAsisCasc.urlsSistemasExternos[tabId];
            if (iframe && config) {
                iframe.src = config.url;
            }
        },

        normalizarIdCentro: function (valor) {
            if (valor === null || valor === undefined) return "";
            const str = String(valor).trim();
            if (!str) return "";
            const parteId = str.split('-')[0].trim();
            const num = parseInt(parteId, 10);
            if (!isNaN(num) && num > 0) return String(num);
            return parteId.toLowerCase();
        },

        extraerHoraLegible: function (valor, esRegistroCompleto = false) {
            if (!valor) return "";
            let strVal = String(valor).trim();

            if (strVal.includes('T')) {
                const fechaObj = new Date(strVal);
                if (!isNaN(fechaObj.getTime())) {
                    const horas = String(fechaObj.getUTCHours()).padStart(2, '0');
                    const minutos = String(fechaObj.getUTCMinutes()).padStart(2, '0');

                    if (esRegistroCompleto) {
                        const segundos = String(fechaObj.getUTCSeconds()).padStart(2, '0');
                        return `${horas}:${minutos}:${segundos}`;
                    }
                    return `${horas}:${minutos}`;
                }
            }

            if (strVal.match(/^\d{1,2}:\d{2}(:\d{2})?$/)) {
                const partes = strVal.split(':');
                const h = partes[0].padStart(2, '0');
                const m = partes[1].padStart(2, '0');
                if (esRegistroCompleto && partes[2]) {
                    const s = partes[2].padStart(2, '0');
                    return `${h}:${m}:${s}`;
                }
                return `${h}:${m}`;
            }

            return strVal;
        },

        obtenerNumEmpleadoLogueado: function () {
            if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
                const empSis = window.SistemaGlobal.obtenerNumeroEmpleadoActual();
                if (empSis) return String(empSis).trim();
            }

            let numEmp = localStorage.getItem('usuario_numemp') ||
                localStorage.getItem('SRIPerNumE') ||
                localStorage.getItem('num_emp') ||
                localStorage.getItem('id_empleado') ||
                localStorage.getItem('session_noEmp') ||
                sessionStorage.getItem('session_noEmp') || "";

            if (!numEmp) {
                const clavesJson = ['usuarioActivo', 'usuario', 'usuarioLogueado', 'sesionActiva', 'SRIEmpleado', 'datosUsuario'];
                for (let i = 0; i < clavesJson.length; i++) {
                    const rawObj = localStorage.getItem(clavesJson[i]) || sessionStorage.getItem(clavesJson[i]);
                    if (rawObj) {
                        try {
                            const parsed = JSON.parse(rawObj);
                            numEmp = parsed.SRIPerNumE || parsed.SRIEmpNum || parsed.noEmpleado || parsed.numEmp || parsed.id || parsed.empleadoId || "";
                            if (numEmp) break;
                        } catch (e) { }
                    }
                }
            }
            return String(numEmp).trim();
        },

        obtenerRegionUsuarioLogueado: function () {
            if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerRegionActual === 'function') {
                const regSis = window.SistemaGlobal.obtenerRegionActual();
                if (regSis) return String(regSis).trim();
            }
            let usuarioActivo = {};
            try {
                usuarioActivo = JSON.parse(
                    localStorage.getItem('usuarioActivo') ||
                    sessionStorage.getItem('usuarioActivo') ||
                    '{}'
                );
            } catch (e) { }
            return String(
                usuarioActivo.SRIRegId ||
                usuarioActivo.sriregid ||
                usuarioActivo.regId ||
                sessionStorage.getItem('session_regId') ||
                localStorage.getItem('session_regId') ||
                ''
            ).trim();
        },

        obtenerCentroUsuarioLogueado: function () {
            let usuarioActivo = {};
            try {
                usuarioActivo = JSON.parse(
                    localStorage.getItem('usuarioActivo') ||
                    sessionStorage.getItem('usuarioActivo') ||
                    localStorage.getItem('sesionActiva') ||
                    '{}'
                );
            } catch (e) { }

            const candidatos = [
                usuarioActivo.SRICenId,
                usuarioActivo.sricenid,
                usuarioActivo.centroId,
                usuarioActivo.CenId,
                localStorage.getItem('centro_activo_actual'),
                localStorage.getItem('usuario_centro'),
                localStorage.getItem('session_cenId'),
                usuarioActivo.centro,
                usuarioActivo.SRICenNom
            ];

            for (let i = 0; i < candidatos.length; i++) {
                const idNorm = RhAsisCasc.normalizarIdCentro(candidatos[i]);
                if (idNorm) return idNorm;
            }

            try {
                const numEmp = RhAsisCasc.obtenerNumEmpleadoLogueado();
                const claveCache = obtenerClaveCacheAsis_();
                const cacheRaw =
                    localStorage.getItem(`sistema_cache_datos_${claveCache}`) ||
                    localStorage.getItem('sistema_cache_datos');
                if (numEmp && cacheRaw) {
                    const cache = JSON.parse(cacheRaw);
                    const listaPersonal = cache.personal || (cache.datos && cache.datos.personal) || [];
                    const emp = listaPersonal.find(p =>
                        String(p.SRIEmpNum || p.noEmpleado || '').trim() === numEmp
                    );
                    if (emp && (emp.SRICenId || emp.centro)) {
                        return RhAsisCasc.normalizarIdCentro(emp.SRICenId || emp.centro);
                    }
                }
            } catch (e) { }

            return "";
        },

        obtenerPermisoUsuarioDinamico: async function () {
            const numEmp = RhAsisCasc.obtenerNumEmpleadoLogueado();
            const configModulo = window.cirnorhConfig || {};
            const modId = String(configModulo.claveDep || "5").trim();
            const submoduloActual = localStorage.getItem('submoduloActivoId') || new URLSearchParams(window.location.search).get('seccion') || "";

            const usuarioActivo = (() => {
                try { return JSON.parse(localStorage.getItem('usuarioActivo') || '{}'); } catch (e) { return {}; }
            })();
            const moduloNombreCorto = usuarioActivo.SRIModNomC || configModulo.deptoKey || "";

            if (window.API && typeof window.API.obtenerPermisoSubmodulo === "function" && numEmp) {
                try {
                    const res = await window.API.obtenerPermisoSubmodulo({
                        numEmp: numEmp,
                        empAutor: numEmp,
                        noEmpleadoSesion: numEmp,
                        modId: modId,
                        moduloNombre: moduloNombreCorto,
                        submoduloNombre: submoduloActual
                    });

                    if (res && res.success && res.permiso !== undefined) {
                        const niv = parseInt(res.permiso, 10);
                        _permisoActualCache = niv;
                        return { permiso: niv, numEmp };
                    }
                } catch (e) {
                    console.warn("⚠️ [DINÁMICO] Falló consulta remota, usando respaldo local:", e);
                }
            }

            if (window.AppPermisos && typeof window.AppPermisos.obtenerPermiso === "function") {
                const mapa = typeof window.AppPermisos.obtenerMapa === "function" ? window.AppPermisos.obtenerMapa() : {};
                if (mapa && Object.keys(mapa).length > 0 && submoduloActual) {
                    const permLocal = window.AppPermisos.obtenerPermiso(modId, submoduloActual);
                    if (permLocal && Number(permLocal.nivper) > 0) {
                        const niv = parseInt(permLocal.nivper, 10);
                        _permisoActualCache = niv;
                        return { permiso: niv, numEmp };
                    }
                }
            }

            return { permiso: 0, numEmp };
        },

        obtenerClaveCentroActual: function () {
            const puedeElegirCentro = (_permisoActualCache !== null && _permisoActualCache >= 4);
            const selectCentro = document.getElementById('selectCentroCargaAdmin');

            if (!puedeElegirCentro) {
                const restringido = RhAsisCasc.normalizarIdCentro(_centroRestringidoActual) || RhAsisCasc.obtenerCentroUsuarioLogueado();
                return restringido;
            }

            if (selectCentro && selectCentro.tagName === 'SELECT' && !selectCentro.disabled && selectCentro.value) {
                return RhAsisCasc.normalizarIdCentro(selectCentro.value);
            }

            return RhAsisCasc.obtenerCentroUsuarioLogueado();
        },

        cargarCamposPorRegional: async function (forzarRecarga = false) {
            if (_permisoActualCache !== null && _permisoActualCache < 4) {
                return;
            }

            const selectElement = document.getElementById('selectCentroCargaAdmin');

            if (!selectElement || selectElement.tagName !== 'SELECT' || !window.API || typeof window.API.obtenerCamposPorRegional !== 'function') return;
            if (!forzarRecarga && _camposCargadosEnSesion && selectElement.options.length > 1) return;

            const numEmp = RhAsisCasc.obtenerNumEmpleadoLogueado();
            const regId = RhAsisCasc.obtenerRegionUsuarioLogueado();

            try {
                const res = await window.API.obtenerCamposPorRegional({
                    ...(regId ? { regId: regId } : {}),
                    ...(numEmp ? { empAutor: numEmp, noEmpleadoSesion: numEmp, usuario: numEmp } : {})
                });

                if (res && res.success && Array.isArray(res.data)) {
                    const camposOrdenados = [...res.data].sort((a, b) => {
                        const idA = parseInt(a.CenId ?? a.SRICenId, 10) || 0;
                        const idB = parseInt(b.CenId ?? b.SRICenId, 10) || 0;
                        return idA - idB;
                    });

                    const fragment = document.createDocumentFragment();
                    const optDefault = document.createElement('option');
                    optDefault.value = "";
                    optDefault.textContent = "SELECCIONE UN CENTRO DE TRABAJO...";
                    fragment.appendChild(optDefault);

                    camposOrdenados.forEach(campo => {
                        const idCentro = campo.CenId ?? campo.SRICenId ?? '';
                        const nombre = campo.CenNom ?? campo.SRICenNom ?? '';
                        const option = document.createElement('option');
                        option.value = idCentro;
                        option.textContent = `${idCentro} - ${nombre}`;
                        fragment.appendChild(option);
                    });

                    selectElement.innerHTML = '';
                    selectElement.appendChild(fragment);
                    _camposCargadosEnSesion = true;
                }
            } catch (e) {
                console.error("❌ Error en petición SQL de campos:", e);
            }
        },

        mostrarControlRetardos: function () {
            if (typeof mostrarAlertaSistema === "function") {
                mostrarAlertaSistema("Módulo de Control de Retardos en preparación.");
            }
        },

        mostrarModalJustificante: function () {
            if (window.RhAsisForm && typeof window.RhAsisForm.mostrarModalJustificante === "function") {
                window.RhAsisForm.mostrarModalJustificante();
            } else if (typeof mostrarAlertaSistema === "function") {
                mostrarAlertaSistema("Formulario para cargar justificantes médicos.");
            }
        },

        mostrarReporteGlobal: function () {
            RhAsisCasc.mostrarVistaBiometrico();
        },

        mostrarVistaBiometrico: async function () {
            const contenedor = document.getElementById('app-container') || document.querySelector('main') || document.body;

            if (!contenedor) {
                console.error("❌ ERROR: No se encontró ningún contenedor para pintar la vista.");
                return;
            }

            const nombreCortoActual = localStorage.getItem('depto_activo_actual') || 'cirnorh';
            if (typeof window.actualizarBotonRegresar === 'function') {
                window.actualizarBotonRegresar('vista-interna', nombreCortoActual, () => {
                    if (typeof window.restaurarMenuDepto === 'function') {
                        window.restaurarMenuDepto(nombreCortoActual);
                    } else {
                        window.location.href = `main.html?depto=${nombreCortoActual}`;
                    }
                });
            }

            const datosPermiso = await RhAsisCasc.obtenerPermisoUsuarioDinamico();
            const permisoUsuario = datosPermiso.permiso;
            _permisoActualCache = permisoUsuario;

            const puedeElegirCentro = (permisoUsuario >= 4);
            const centroUsuario = RhAsisCasc.obtenerCentroUsuarioLogueado();
            _centroRestringidoActual = !puedeElegirCentro ? centroUsuario : "";

            const etiquetaCentroListado = (!puedeElegirCentro && centroUsuario)
                ? ` <span class="text-[#249444]">— CENTRO ${centroUsuario}</span>`
                : "";

            const esHttps = window.location.protocol === 'https:';
            const avisoBioHttp = esHttps
                ? `<span class="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">Sitio en HTTP: si el navegador bloquea el marco, usa "Abrir en ventana".</span>`
                : '';

            const urlBio = RhAsisCasc.urlsSistemasExternos.paso1.url;
            const urlSigi = RhAsisCasc.urlsSistemasExternos.paso2.url;

            const filtroCentroHtml = puedeElegirCentro ? `
                <div class="flex flex-col gap-1">
                    <label for="filtroCentroBio" class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Centro</label>
                    <input type="text" id="filtroCentroBio" oninput="RhAsisCasc.aplicarFiltrosCombinados()" placeholder="Centro..."
                        class="w-32 px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs uppercase outline-none focus:ring-2 focus:ring-[#249444] transition-all shadow-xs text-stone-700">
                </div>
            ` : '';

            const selectorCentroHtml = puedeElegirCentro ? `
                <div id="contenedorSelectCentro" class="flex flex-col gap-1">
                    <label for="selectCentroCargaAdmin" class="text-[10px] font-bold text-[#249444] uppercase tracking-wider">
                        Selecciona centro para cargar datos
                    </label>
                    <select id="selectCentroCargaAdmin" onchange="RhAsisCasc.aplicarFiltrosCombinados()" class="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs uppercase outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 shadow-xs cursor-pointer h-[34px]">
                        <option value="">SELECCIONE UN CENTRO DE TRABAJO...</option>
                    </select>
                </div>
            ` : `<input type="hidden" id="selectCentroCargaAdmin" value="${centroUsuario}">`;

            contenedor.innerHTML = `
                <div class="space-y-6 animate-fade-in pb-10">
                    <div class="bg-white rounded-2xl shadow-sm border border-stone-200 p-6 space-y-6">
                        <div class="flex items-center justify-between pb-4 border-b border-stone-100 flex-wrap gap-3">
                            <div class="flex items-center gap-3">
                                <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="m16 19 2 2 4-4"/></svg>
                                </div>
                                <div>
                                    <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">CONTROL DE ASISTENCIA</h3>
                                    <p class="text-xs text-stone-500">Flujo en 3 pasos: Biométricos, SIGI y Gestión Interna</p>
                                </div>
                            </div>

                            <div class="flex flex-wrap items-center gap-2 bg-stone-50 p-1.5 rounded-2xl border border-stone-200">
                                <button type="button" id="tab-btn-paso1" onclick="RhAsisCasc.cambiarTabAsistencia('paso1')"
                                    class="px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer bg-[#249444] text-white shadow-xs">
                                    <span>Paso 1 · Conexión Biométricos</span>
                                </button>
                                <button type="button" id="tab-btn-paso2" onclick="RhAsisCasc.cambiarTabAsistencia('paso2')"
                                    class="px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer bg-stone-100 hover:bg-stone-200 text-stone-700">
                                    <span>Paso 2 · Conexión SIGI</span>
                                </button>
                                <button type="button" id="tab-btn-paso3" onclick="RhAsisCasc.cambiarTabAsistencia('paso3')"
                                    class="px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer bg-stone-100 hover:bg-stone-200 text-stone-700">
                                    <span>Paso 3 · Gestión y Carga</span>
                                </button>
                            </div>
                        </div>

                        <!-- TAB 1: CONEXIÓN BIOMÉTRICOS -->
                        <div id="tab-panel-paso1" class="space-y-4">
                            <div class="flex flex-wrap items-center justify-between gap-3 bg-stone-50/70 p-4 rounded-2xl border border-stone-200">
                                <div class="flex items-center gap-3 flex-wrap">
                                    <h4 class="font-bold text-stone-800 text-sm">Paso 1 · Conexión Biométricos</h4>
                                    ${avisoBioHttp}
                                </div>
                                <div class="flex items-center gap-2">
                                    <button type="button" onclick="RhAsisCasc.abrirVentanaBiometrico()"
                                        class="px-3.5 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition cursor-pointer">
                                        Abrir / Enfocar ventana
                                    </button>
                                    <button type="button" onclick="RhAsisCasc.cambiarTabAsistencia('paso2')"
                                        class="px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-bold transition cursor-pointer">
                                        Ir a Paso 2 →
                                    </button>
                                </div>
                            </div>
                            <div class="w-full rounded-2xl border border-stone-200 bg-stone-50/80 p-8 text-center space-y-4">
                                <p class="text-xs text-stone-600 max-w-xl mx-auto leading-relaxed">
                                    El portal de Biométricos opera en <span class="font-mono font-bold text-stone-800">HTTP</span> y el navegador bloquea su carga dentro de un marco <span class="font-mono">HTTPS</span>. Ábrelo en su ventana dedicada para iniciar sesión y descargar los datos, y luego continúa al Paso 2.
                                </p>
                                <div class="flex items-center justify-center gap-3 flex-wrap">
                                    <button type="button" onclick="RhAsisCasc.abrirVentanaBiometrico()"
                                        class="px-5 py-2.5 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs">
                                        Abrir Conexión Biométricos
                                    </button>
                                    <button type="button" onclick="RhAsisCasc.cambiarTabAsistencia('paso2')"
                                        class="px-5 py-2.5 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl text-xs font-bold transition cursor-pointer">
                                        Continuar a Paso 2 (SIGI)
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- TAB 2: CONEXIÓN SIGI -->
                        <div id="tab-panel-paso2" class="hidden space-y-4">
                            <div class="flex flex-wrap items-center justify-between gap-3 bg-stone-50/70 p-4 rounded-2xl border border-stone-200">
                                <div>
                                    <h4 class="font-bold text-stone-800 text-sm">Paso 2 · Conexión SIGI</h4>
                                </div>
                                <div class="flex items-center gap-2">
                                    <button type="button" onclick="RhAsisCasc.recargarIframeTab('paso2')"
                                        class="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition cursor-pointer">
                                        Recargar
                                    </button>
                                    <a href="${urlSigi}" target="_blank" rel="noopener noreferrer"
                                        class="px-3.5 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition no-underline">
                                        Abrir en ventana
                                    </a>
                                    <button type="button" onclick="RhAsisCasc.cambiarTabAsistencia('paso3')"
                                        class="px-3.5 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-xs font-bold transition cursor-pointer">
                                        Ir a Paso 3 →
                                    </button>
                                </div>
                            </div>
                            <div class="w-full rounded-2xl overflow-hidden border border-stone-200 bg-stone-50">
                                <iframe id="iframe-paso2" src="about:blank" title="Conexión SIGI"
                                    class="w-full h-[74vh] min-h-[540px] border-0 block"></iframe>
                            </div>
                        </div>

                        <!-- TAB 3: GESTIÓN Y CARGA DE DATOS -->
                        <div id="tab-panel-paso3" class="hidden space-y-6">
                            <div class="bg-stone-50/60 rounded-2xl border border-stone-200 p-5 space-y-4">
                                <div class="flex flex-col gap-4">
                                    <input type="file" id="uploadBiometrico" class="hidden" accept=".xlsx, .xlsm, .csv" onchange="RhAsisCasc.manejarCargaYGuardadoAutomatico(this)">

                                    <div class="flex flex-wrap items-center justify-between gap-3 w-full">
                                        <div class="flex items-center gap-4 flex-wrap">
                                            <h4 class="font-bold text-stone-800 text-sm">Paso 3 · Gestión de Asistencias</h4>
                                            ${selectorCentroHtml}
                                        </div>

                                        <div class="flex flex-wrap items-center gap-2">
                                            <button id="labelCargaDatos" class="px-4 py-2 bg-[#249444] text-white rounded-xl text-xs font-bold hover:bg-[#1e7a37] transition flex items-center gap-2 cursor-pointer shadow-xs h-[34px]" onclick="document.getElementById('uploadBiometrico').click();">
                                                <span id="textoCargaBtn">Carga de Datos</span>
                                            </button>

                                            <button id="exportBtn" disabled onclick="if(window.RhAsisCasc && typeof RhAsisCasc.exportarExcelCasc === 'function') RhAsisCasc.exportarExcelCasc()" class="px-4 py-2 bg-[#249444] text-white rounded-xl text-xs font-bold hover:bg-[#1e7a37] transition flex items-center gap-2 shadow-xs opacity-60 cursor-not-allowed h-[34px]">
                                                <span id="exportText">Exportar Información</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
                                <div class="px-6 py-4 border-b border-stone-100 flex justify-between items-center bg-white flex-wrap gap-3">
                                    <h4 class="font-bold text-stone-800 text-xs uppercase tracking-wider">
                                        LISTADO DE <span id="contadorRegistrosBio">0</span> REGISTROS DE BIOMÉTRICO${etiquetaCentroListado}
                                    </h4>

                                    <div class="flex flex-wrap items-end gap-3">
                                        <div class="flex flex-col gap-1">
                                            <label for="filtroFechaDesde" class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">De</label>
                                            <input type="date" id="filtroFechaDesde" onchange="RhAsisCasc.aplicarFiltrosCombinados()"
                                                class="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs uppercase outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 shadow-xs cursor-pointer">
                                        </div>

                                        <div class="flex flex-col gap-1">
                                            <label for="filtroFechaHasta" class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Hasta</label>
                                            <input type="date" id="filtroFechaHasta" onchange="RhAsisCasc.aplicarFiltrosCombinados()"
                                                class="px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs uppercase outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 shadow-xs cursor-pointer">
                                        </div>

                                        <div class="flex flex-col gap-1">
                                            <label for="filtroNumEmpBio" class="text-[10px] font-bold text-stone-500 uppercase tracking-wider">N° Empleado</label>
                                            <input type="text" id="filtroNumEmpBio" oninput="RhAsisCasc.aplicarFiltrosCombinados()" placeholder="Núm..."
                                                class="w-32 px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs uppercase outline-none focus:ring-2 focus:ring-[#249444] transition-all shadow-xs text-stone-700">
                                        </div>

                                        ${filtroCentroHtml}
                                    </div>
                                </div>

                                <div id="gridContentBio" class="max-h-[500px] overflow-y-auto overflow-x-auto custom-scrollbar">
                                    <table class="w-full text-[11px] text-left border-collapse min-w-[950px]">
                                        <thead class="bg-stone-50 font-bold text-stone-700 sticky top-0 z-10 border-b border-stone-200">
                                            <tr>${RhAsisCasc.rawHeaderGlobal.map(h => `<th class="p-3 border-b border-stone-200 text-center whitespace-nowrap">${h}</th>`).join('')}</tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td colspan="${RhAsisCasc.rawHeaderGlobal.length}" class="py-12 text-center text-stone-400 italic font-medium">
                                                    SINCRONIZANDO DATOS...
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            RhAsisCasc.cambiarTabAsistencia('paso1');

            const llaveCache = obtenerLlaveCacheBiometrico_(permisoUsuario, centroUsuario);
            const tieneCache = Array.isArray(_cacheBiometricoPorClave[llaveCache]) && _cacheBiometricoPorClave[llaveCache].length > 0;

            RhAsisCasc.registrosBiometrico = tieneCache ? _cacheBiometricoPorClave[llaveCache] : [];

            const promesas = [RhAsisCasc.cargarDatosDesdeSheets(!tieneCache)];
            if (puedeElegirCentro) {
                promesas.push(RhAsisCasc.cargarCamposPorRegional());
            }
            await Promise.all(promesas);
        },

        manejarCargaYGuardadoAutomatico: async function (input) {
            const file = input.files[0];
            if (!file) return;

            const labelCarga = document.getElementById('labelCargaDatos');
            const textCarga = document.getElementById('textoCargaBtn');
            const numEmpSesion = RhAsisCasc.obtenerNumEmpleadoLogueado();

            try {
                if (labelCarga) {
                    labelCarga.classList.remove('cursor-pointer', 'bg-[#249444]', 'hover:bg-[#1e7a37]');
                    labelCarga.classList.add('bg-stone-400', 'cursor-wait');
                }
                if (textCarga) textCarga.innerText = "Leyendo archivo...";

                const rows = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = (evt) => {
                        try {
                            const data = new Uint8Array(evt.target.result);
                            const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                            const sheet = workbook.Sheets[workbook.SheetNames[0]];
                            const parsedRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
                            resolve(parsedRows);
                        } catch (err) {
                            reject(err);
                        }
                    };
                    reader.onerror = (error) => reject(error);
                    reader.readAsArrayBuffer(file);
                });

                const filasValidas = [];
                let rawFechaDetectada = "";

                for (let i = 0; i < rows.length; i++) {
                    const row = rows[i];
                    if (!row || row.length === 0 || row.every(c => String(c).trim() === "")) continue;

                    const col0 = String(row[0] || "").trim();
                    const col1 = String(row[1] || "").trim();

                    let numEmpCandidato = col0;
                    if (isNaN(numEmpCandidato) || numEmpCandidato === "") {
                        numEmpCandidato = col1;
                    }

                    if (isNaN(numEmpCandidato) || numEmpCandidato === "" || parseInt(numEmpCandidato, 10) <= 0) {
                        continue;
                    }

                    while (row.length < 12) {
                        row.push("");
                    }

                    filasValidas.push(row);

                    if (!rawFechaDetectada) {
                        for (let c = 0; c < row.length; c++) {
                            const val = String(row[c] || "");
                            if (val.includes('-') || val.includes('/') || val.length >= 8) {
                                rawFechaDetectada = val;
                                break;
                            }
                        }
                    }
                }

                if (filasValidas.length === 0) {
                    mostrarAlertaSistema("El archivo se leyó pero no se encontraron filas con número de empleado válido.");
                    return;
                }

                const puedeElegirCentro = (_permisoActualCache !== null && _permisoActualCache >= 4);
                const selectCentro = document.getElementById('selectCentroCargaAdmin');

                if (puedeElegirCentro && selectCentro && selectCentro.tagName === 'SELECT' && selectCentro.selectedIndex >= 0) {
                    const textoSeleccionado = selectCentro.options[selectCentro.selectedIndex].text.toLowerCase();

                    let nombreCentroLimpio = "";
                    if (textoSeleccionado.includes("-")) {
                        nombreCentroLimpio = textoSeleccionado.split("-")[1].trim();
                    } else {
                        nombreCentroLimpio = textoSeleccionado.trim();
                    }

                    if (nombreCentroLimpio && !nombreCentroLimpio.includes("seleccione")) {
                        let coincideCentro = false;
                        for (let i = 0; i < filasValidas.length; i++) {
                            const valorColB = String(filasValidas[i][1] || "").toLowerCase().trim();
                            if (valorColB && (valorColB.includes(nombreCentroLimpio) || nombreCentroLimpio.includes(valorColB))) {
                                coincideCentro = true;
                                break;
                            }
                        }

                        if (!coincideCentro) {
                            mostrarAlertaSistema(`❌ Error de validación: El archivo que intentas subir no corresponde al centro seleccionado ("${selectCentro.options[selectCentro.selectedIndex].text}"). Verifica el centro de trabajo.`);
                            return;
                        }
                    }
                }

                const primerFilaValida = filasValidas[0];
                const primerNumEmp = String(primerFilaValida[0] || primerFilaValida[1] || "0").trim();
                const rawFechaPrimerRegistro = primerFilaValida[8] || rawFechaDetectada;
                const fechaPrimerRegistroNorm = RhAsisCasc.normalizarFechaFiltro(rawFechaPrimerRegistro);
                const claveCentroSeleccionado = RhAsisCasc.obtenerClaveCentroActual();

                if (window.API && typeof window.API.verificarBiometrico === 'function' && typeof window.API.guardarBiometrico === 'function') {
                    const verificacion = await window.API.verificarBiometrico({
                        numEmp: primerNumEmp,
                        fecha: fechaPrimerRegistroNorm,
                        ...(numEmpSesion ? { empAutor: numEmpSesion, noEmpleadoSesion: numEmpSesion, usuario: numEmpSesion } : {})
                    });

                    const yaExiste = verificacion && (verificacion.existe === true || verificacion.existe === "true");

                    if (yaExiste) {
                        mostrarAlertaSistema(`🛑 Los datos para este periodo ya fueron cargados anteriormente.`);
                        return;
                    } else {
                        if (textCarga) textCarga.innerText = "Guardando...";

                        const rowsParaSql = filasValidas.map(row => {
                            const empIdNum = parseInt(String(row[0] || row[1] || "0").trim(), 10);

                            function limpiarFechaSql(val) {
                                if (!val) return null;
                                let s = String(val).trim();
                                if (s.includes('T')) s = s.split('T')[0];
                                if (s.length >= 8 && (s.includes('-') || s.includes('/'))) {
                                    return s;
                                }
                                return null;
                            }

                            function limpiarHoraSql(val) {
                                if (!val) return null;
                                let s = String(val).trim();
                                if (s.includes('T') || s.includes('1899-12-30')) {
                                    const d = new Date(s);
                                    if (!isNaN(d.getTime())) {
                                        const h = String(d.getUTCHours()).padStart(2, '0');
                                        const m = String(d.getUTCMinutes()).padStart(2, '0');
                                        const sec = String(d.getUTCSeconds()).padStart(2, '0');
                                        return `${h}:${m}:${sec}`;
                                    }
                                }
                                if (s.match(/^\d{1,2}:\d{2}(:\d{2})?$/)) {
                                    return s.length === 5 ? s + ":00" : s;
                                }
                                return s ? s : null;
                            }

                            return [
                                claveCentroSeleccionado,
                                empIdNum,
                                limpiarHoraSql(row[4]),
                                limpiarHoraSql(row[5]),
                                limpiarHoraSql(row[6]),
                                row[7] || "",
                                limpiarFechaSql(row[8]),
                                row[9] || "",
                                row[10] || "",
                                row[11] || "",
                                row[12] || "",
                                row[13] || ""
                            ];
                        });

                        const resultado = await window.API.guardarBiometrico({
                            filas: rowsParaSql,
                            ...(numEmpSesion ? { empAutor: numEmpSesion, noEmpleadoSesion: numEmpSesion, usuario: numEmpSesion } : {})
                        });

                        if (resultado && resultado.success) {
                            _cacheBiometricoPorClave = {};
                            mostrarAlertaSistema(`✅ ¡Se guardaron ${rowsParaSql.length} registros exitosamente para el centro ${claveCentroSeleccionado}!`);
                            await RhAsisCasc.cargarDatosDesdeSheets(true);
                        } else {
                            mostrarAlertaSistema("⚠️ Aviso al guardar: " + (resultado ? resultado.message : "Desconocido"));
                        }
                    }
                }

            } catch (error) {
                console.error("❌ Error en el proceso:", error);
                mostrarAlertaSistema("❌ Ocurrió un error al procesar la carga.");
            } finally {
                if (labelCarga) {
                    labelCarga.classList.remove('bg-stone-400', 'cursor-wait');
                    labelCarga.classList.add('bg-[#249444]', 'hover:bg-[#1e7a37]', 'cursor-pointer');
                }
                if (textCarga) textCarga.innerText = "Carga de Datos";
                input.value = "";
            }
        },

        cargarDatosDesdeSheets: async function (forzarRecarga = false) {
            try {
                const numEmpSesion = RhAsisCasc.obtenerNumEmpleadoLogueado();
                const datosPermiso = _permisoActualCache !== null
                    ? { permiso: _permisoActualCache }
                    : await RhAsisCasc.obtenerPermisoUsuarioDinamico();
                const nivel = parseInt(datosPermiso.permiso, 10) || 0;
                const centroUsuario = RhAsisCasc.obtenerCentroUsuarioLogueado();
                const llaveCache = obtenerLlaveCacheBiometrico_(nivel, centroUsuario);

                if (!forzarRecarga && Array.isArray(_cacheBiometricoPorClave[llaveCache]) && _cacheBiometricoPorClave[llaveCache].length > 0) {
                    RhAsisCasc.registrosBiometrico = _cacheBiometricoPorClave[llaveCache];
                    RhAsisCasc.aplicarFiltrosCombinados();
                    return;
                }

                if (!window.API || typeof window.API.listarBiometricoPlano !== 'function') return;

                const payload = {
                    nivel: nivel,
                    ...(numEmpSesion ? { empAutor: numEmpSesion, noEmpleadoSesion: numEmpSesion, usuario: numEmpSesion } : {}),
                    ...((nivel < 4 && centroUsuario) ? { cenId: centroUsuario } : {})
                };

                const res = await window.API.listarBiometricoPlano(payload);
                let listaRegistros = [];

                if (res) {
                    if (Array.isArray(res)) {
                        listaRegistros = res;
                    } else if (res.data && Array.isArray(res.data)) {
                        listaRegistros = res.data;
                    } else if (res.registros && Array.isArray(res.registros)) {
                        listaRegistros = res.registros;
                    } else if (res.resultado && Array.isArray(res.resultado)) {
                        listaRegistros = res.resultado;
                    }
                }

                _cacheBiometricoPorClave[llaveCache] = listaRegistros;
                RhAsisCasc.registrosBiometrico = listaRegistros;
                RhAsisCasc.aplicarFiltrosCombinados();

            } catch (e) {
                console.error("❌ Error en cargarDatosDesdeSheets:", e);
                RhAsisCasc.registrosBiometrico = [];
                if (typeof RhAsisCasc.renderGrid === 'function') {
                    RhAsisCasc.renderGrid([]);
                }
            }
        },

        renderGrid: function (listaRegistros) {
            const gridContent = document.getElementById('gridContentBio');
            const exportBtn = document.getElementById('exportBtn');
            const contador = document.getElementById('contadorRegistrosBio');

            if (!gridContent) return;
            const headers = RhAsisCasc.rawHeaderGlobal;

            let registrosValidos = [];
            if (Array.isArray(listaRegistros)) {
                registrosValidos = listaRegistros;
            } else if (listaRegistros && typeof listaRegistros === 'object') {
                registrosValidos = listaRegistros.data || listaRegistros.registros || Object.values(listaRegistros);
            }

            if (!registrosValidos || registrosValidos.length === 0) {
                if (exportBtn) {
                    exportBtn.disabled = true;
                    exportBtn.className = "px-4 py-2 bg-stone-100 border border-stone-200 text-stone-400 opacity-60 cursor-not-allowed rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 h-[34px]";
                }
                if (contador) contador.innerText = "0";
                gridContent.innerHTML = `
                    <table class="w-full text-[11px] text-left border-collapse min-w-[950px]">
                        <thead class="bg-stone-100 font-bold text-stone-700 sticky top-0 z-10 border-b border-stone-200">
                            <tr>${headers.map(h => `<th class="p-3 border-b border-stone-200 text-center whitespace-nowrap">${h}</th>`).join('')}</tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td colspan="${headers.length}" class="py-12 text-center text-stone-400 italic font-medium">
                                    SIN DATOS REGISTRADOS
                                </td>
                            </tr>
                        </tbody>
                    </table>
                `;
                return;
            }

            if (exportBtn) {
                exportBtn.disabled = false;
                exportBtn.className = "px-4 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer h-[34px]";
            }

            if (contador) contador.innerText = `${registrosValidos.length}`;

            const table = document.createElement('table');
            table.className = "w-full text-[11px] text-left border-collapse min-w-[950px]";

            const thead = document.createElement('thead');
            thead.className = "bg-stone-100 font-bold text-stone-700 sticky top-0 z-10 border-b border-stone-200";
            thead.innerHTML = `<tr>${headers.map(h => `<th class="p-3 border-b border-stone-200 text-center whitespace-nowrap">${h}</th>`).join('')}</tr>`;

            const tbody = document.createElement('tbody');
            tbody.className = "divide-y divide-stone-100";
            const fragment = document.createDocumentFragment();

            for (let i = 0; i < registrosValidos.length; i++) {
                const r = registrosValidos[i];
                let celdas = [];
                if (Array.isArray(r)) {
                    celdas = r.slice(0, 12);
                } else if (r && typeof r === 'object') {
                    celdas = [
                        r.Centro || r[0] || "",
                        r.NumEmp || r[1] || "",
                        r.SRICtrlAHrE || r[2] || "",
                        r.SRICtrlAHrS || r[3] || "",
                        r.SRICtrlAHrRg || r[4] || "",
                        r.SRICtrlAReg || r[5] || "",
                        r.SRICtrlAFeRg || r[6] || "",
                        r.SRICtrlADia || r[7] || "",
                        r.SRICtrlAMen || r[8] || "",
                        r.SRICtrlAMed || r[9] || "",
                        r.SRICtrlAMay || r[10] || "",
                        r.SRICtrlAFalta || r[11] || ""
                    ];
                }

                const tr = document.createElement('tr');
                tr.className = "bg-white hover:bg-stone-50 transition text-stone-700";

                let rowHtml = '';
                for (let cIdx = 0; cIdx < celdas.length; cIdx++) {
                    let val = celdas[cIdx];
                    if (cIdx === 2 || cIdx === 3) {
                        val = RhAsisCasc.extraerHoraLegible(val, false);
                    } else if (cIdx === 4) {
                        val = RhAsisCasc.extraerHoraLegible(val, true);
                    }
                    const textoCelda = (val !== null && val !== undefined && String(val).trim() !== '') ? val : '';
                    rowHtml += `<td class="p-2.5 border-b border-stone-100 text-center whitespace-nowrap">${textoCelda}</td>`;
                }
                tr.innerHTML = rowHtml;
                fragment.appendChild(tr);
            }

            tbody.appendChild(fragment);
            table.appendChild(thead);
            table.appendChild(tbody);

            gridContent.innerHTML = '';
            gridContent.appendChild(table);
        },

        normalizarFechaFiltro: function (fechaStr) {
            if (!fechaStr) return "";
            let str = String(fechaStr).trim();
            if (str.includes('T')) str = str.split('T')[0];
            return str;
        },

        aplicarFiltrosCombinados: function () {
            const fechaDesde = document.getElementById('filtroFechaDesde')?.value || "";
            const fechaHasta = document.getElementById('filtroFechaHasta')?.value || "";
            const numEmpFiltro = document.getElementById('filtroNumEmpBio')?.value.toLowerCase().trim() || "";
            const centroFiltro = document.getElementById('filtroCentroBio')?.value.toLowerCase().trim() || "";
            const puedeElegirCentro = (_permisoActualCache !== null && _permisoActualCache >= 4);
            const centroRestringido = (!puedeElegirCentro && _centroRestringidoActual)
                ? RhAsisCasc.normalizarIdCentro(_centroRestringidoActual)
                : "";

            const filtrados = RhAsisCasc.registrosBiometrico.filter(row => {
                const esArray = Array.isArray(row);
                const centroRaw = esArray
                    ? String(row[0] || "").trim()
                    : String((row && (row.Centro ?? row.SRICenId)) || "").trim();
                const centroIdNorm = RhAsisCasc.normalizarIdCentro(centroRaw);

                const numEmp = esArray
                    ? String(row[1] || "").toLowerCase()
                    : String((row && (row.NumEmp ?? row.SRIPerNumE)) || "").toLowerCase();

                const fechaRegRaw = esArray
                    ? String(row[6] || "").trim()
                    : String((row && (row.SRICtrlAFeRg ?? row.fechaReg)) || "").trim();
                const fechaRegNorm = RhAsisCasc.normalizarFechaFiltro(fechaRegRaw);

                if (centroRestringido && centroIdNorm !== centroRestringido) return false;
                if (centroFiltro && !centroRaw.toLowerCase().includes(centroFiltro)) return false;
                if (numEmpFiltro && !numEmp.includes(numEmpFiltro)) return false;
                if (fechaDesde && fechaRegNorm < fechaDesde) return false;
                if (fechaHasta && fechaRegNorm > fechaHasta) return false;

                return true;
            });

            window.registrosFiltradosActuales = filtrados;
            RhAsisCasc.renderGrid(filtrados);
        },

        obtenerRegistrosFiltradosActuales: function () {
            return window.registrosFiltradosActuales || RhAsisCasc.registrosBiometrico;
        },

        exportarExcelCasc: async function () {
            const exportBtn = document.getElementById('exportBtn');
            const exportText = document.getElementById('exportText');

            try {
                const puedeElegirCentro = (_permisoActualCache !== null && _permisoActualCache >= 4);
                const selectCarga = document.getElementById('selectCentroCargaAdmin') || document.getElementById('selectCentroCarga') || document.getElementById('selectCentro') || document.getElementById('filtroCentroBio');
                const inputFiltroTabla = document.getElementById('filtroCentroTabla') || document.getElementById('inputFiltroCentro');

                const valSelectCarga = selectCarga ? selectCarga.value.trim() : "";
                const valFiltroTabla = inputFiltroTabla ? inputFiltroTabla.value.trim() : "";

                if (puedeElegirCentro &&
                    (!valSelectCarga || valSelectCarga === "" || valSelectCarga === "0" || valSelectCarga.toUpperCase().includes("SELECCIONA")) &&
                    (!valFiltroTabla || valFiltroTabla === "")) {
                    mostrarAlertaSistema("⚠️ Debe seleccionar obligatoriamente un Centro de trabajo para poder exportar la información.");
                    return;
                }

                const registrosAExportar = window.registrosFiltradosActuales || (typeof RhAsisCasc.obtenerRegistrosFiltradosActuales === 'function' ? RhAsisCasc.obtenerRegistrosFiltradosActuales() : RhAsisCasc.registrosBiometrico);
                const numEmpFiltro = document.getElementById('filtroNumEmpBio')?.value.trim() || "";

                if (!registrosAExportar || registrosAExportar.length === 0) {
                    mostrarAlertaSistema("⚠️ No hay información disponible en el grid para exportar.");
                    return;
                }

                const normalizarFilaExport = (r) => {
                    if (Array.isArray(r)) {
                        return [
                            r[0] ?? "", r[1] ?? "", r[2] ?? "", r[3] ?? "",
                            r[4] ?? "", r[5] ?? "", r[6] ?? "", r[7] ?? "",
                            r[8] ?? "", r[9] ?? "", r[10] ?? "", r[11] ?? "",
                            r[12] ?? ""
                        ];
                    }
                    return [
                        r.Centro ?? r.SRICenId ?? "",
                        r.NumEmp ?? r.SRIPerNumE ?? "",
                        r.SRICtrlAHrE ?? r["Hra.Entrada"] ?? "",
                        r.SRICtrlAHrS ?? r["Hra. Salida"] ?? "",
                        r.SRICtrlAHrRg ?? r["Hra.Registro"] ?? "",
                        r.SRICtrlAReg ?? r["Registro"] ?? "",
                        r.SRICtrlAFeRg ?? r["Fecha Reg."] ?? "",
                        r.SRICtrlADia ?? r["Día Reg."] ?? "",
                        r.SRICtrlAMen ?? r["Retardo Men."] ?? "",
                        r.SRICtrlAMed ?? r["Retardo Med."] ?? "",
                        r.SRICtrlAMay ?? r["Retardo May."] ?? "",
                        r.SRICtrlAFalta ?? r["Falta"] ?? "",
                        r.NomEmp ?? r.SRIEmpNom ?? ""
                    ];
                };

                const filasNormalizadas = registrosAExportar.map(normalizarFilaExport);

                const rawCentro = String(filasNormalizadas[0][0] || "");
                const centroRealDelGrid = rawCentro.split('-')[0].trim();
                const centroFinalArchivo = centroRealDelGrid || valSelectCarga || valFiltroTabla || _centroRestringidoActual || "Gen";

                if (typeof ExcelJS === 'undefined') {
                    mostrarAlertaSistema("❌ Error: La librería ExcelJS no está cargada en el HTML.");
                    return;
                }

                if (exportBtn) {
                    exportBtn.disabled = true;
                    exportBtn.classList.add('bg-stone-400', 'cursor-wait', 'opacity-80');
                    exportBtn.classList.remove('bg-[#249444]', 'hover:bg-[#1e7a37]', 'cursor-pointer');
                }
                if (exportText) {
                    exportText.innerText = "Generando archivo...";
                }

                let imageBuffer = null;
                try {
                    const response = await fetch('Logo.png');
                    if (response.ok) {
                        imageBuffer = await response.arrayBuffer();
                    }
                } catch (err) { }

                const mapearRegistros = (lista) => {
                    return lista.map(celdas => {
                        return celdas.slice(0, 12).map((c, index) => {
                            let val = c;
                            if (index === 2 || index === 3) {
                                val = RhAsisCasc.extraerHoraLegible ? RhAsisCasc.extraerHoraLegible(val, false) : val;
                            } else if (index === 4) {
                                val = RhAsisCasc.extraerHoraLegible ? RhAsisCasc.extraerHoraLegible(val, true) : val;
                            } else if (val instanceof Date) {
                                val = val.toLocaleDateString();
                            } else if (typeof val === 'string' && val.includes('T') && val.length > 18 && !val.includes('1899-12-30')) {
                                const d = new Date(val);
                                if (!isNaN(d)) val = d.toLocaleDateString();
                            }
                            return val !== null && val !== undefined ? val : "";
                        });
                    });
                };

                const gruposAProcesar = {};
                if (!numEmpFiltro) {
                    filasNormalizadas.forEach(row => {
                        const empId = String(row[1] || "S_N").trim();
                        if (!gruposAProcesar[empId]) gruposAProcesar[empId] = [];
                        gruposAProcesar[empId].push(row);
                    });
                } else {
                    gruposAProcesar[`Emp_${numEmpFiltro}`] = filasNormalizadas;
                }

                const chavesGrupos = Object.keys(gruposAProcesar);
                if (chavesGrupos.length === 0) {
                    mostrarAlertaSistema("No hay registros para exportar con los filtros actuales.");
                    return;
                }

                const wb = new ExcelJS.Workbook();
                const fondoHoja = "FFFFFF";

                for (const key of chavesGrupos) {
                    const filasGrupo = gruposAProcesar[key];
                    const rowsMapeadas = mapearRegistros(filasGrupo);
                    const etiquetaEmp = numEmpFiltro ? numEmpFiltro : key.replace(/^Emp_/, '');

                    const nombreEmpleadoEncontrado = String(filasGrupo[0]?.[12] || "").trim();

                    const textoIncidencias = nombreEmpleadoEncontrado
                        ? `INCIDENCIAS DEL EMPLEADO: ${etiquetaEmp} - ${nombreEmpleadoEncontrado.toUpperCase()}`
                        : `INCIDENCIAS DEL EMPLEADO: ${etiquetaEmp}`;

                    const nombrePestana = `${etiquetaEmp}`.replace(/[*?/\\[\]]/g, '').substring(0, 31);

                    const ws = wb.addWorksheet(nombrePestana);
                    ws.views = [{ showGridLines: false }];

                    if (imageBuffer) {
                        const imageId = wb.addImage({
                            buffer: imageBuffer,
                            extension: 'png',
                        });

                        ws.addImage(imageId, {
                            tl: { col: 0, row: 0 },
                            br: { col: 2, row: 4 }
                        });
                    }

                    ws.mergeCells('C1:J1');
                    ws.getCell('C1').value = "INSTITUTO NACIONAL DE INVESTIGACIONES FORESTALES AGRÍCOLAS Y PECUARIAS";
                    ws.getCell('C1').font = { name: 'Arial', sz: 9, bold: true, color: { argb: '000000' } };
                    ws.getCell('C1').alignment = { vertical: 'middle', horizontal: 'center' };

                    ws.mergeCells('C2:J2');
                    ws.getCell('C2').value = "COORDINACIÓN DE ADMINISTRACIÓN Y SISTEMAS";
                    ws.getCell('C2').font = { name: 'Arial', sz: 8.5, bold: true, color: { argb: '000000' } };
                    ws.getCell('C2').alignment = { vertical: 'middle', horizontal: 'center' };

                    ws.mergeCells('C3:J3');
                    ws.getCell('C3').value = "DIRECCIÓN DE DESARROLLO HUMANO Y PROFESIONALIZACIÓN";
                    ws.getCell('C3').font = { name: 'Arial', sz: 8.5, bold: true, color: { argb: '000000' } };
                    ws.getCell('C3').alignment = { vertical: 'middle', horizontal: 'center' };

                    ws.mergeCells('C4:J4');
                    ws.getCell('C4').value = textoIncidencias;
                    ws.getCell('C4').font = { name: 'Arial', sz: 8.5, bold: true, color: { argb: '000000' } };
                    ws.getCell('C4').alignment = { vertical: 'middle', horizontal: 'center' };

                    ws.mergeCells('C5:J5');
                    ws.getCell('C5').value = "Reporte: RH_CONTROL_ASISTENCIA_CASC";
                    ws.getCell('C5').font = { name: 'Arial', sz: 8.5, bold: true, color: { argb: '000000' } };
                    ws.getCell('C5').alignment = { vertical: 'middle', horizontal: 'center' };

                    const headerRowIndex = 7;
                    ws.getRow(headerRowIndex).values = RhAsisCasc.rawHeaderGlobal;

                    ws.getRow(headerRowIndex).eachCell((cell) => {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D9D9D9' } };
                        cell.font = { name: 'Arial', sz: 9, bold: true, color: { argb: '000000' } };
                        cell.alignment = { vertical: 'middle', horizontal: 'center' };
                        cell.border = { top: { style: 'thin', color: { argb: 'B0B0B0' } }, bottom: { style: 'thin', color: { argb: 'B0B0B0' } }, left: { style: 'thin', color: { argb: 'B0B0B0' } }, right: { style: 'thin', color: { argb: 'B0B0B0' } } };
                    });

                    rowsMapeadas.forEach((dRow, idx) => {
                        const rowIndex = headerRowIndex + 1 + idx;
                        const row = ws.getRow(rowIndex);
                        row.values = dRow.slice(0, 12);

                        let bgColor = fondoHoja;
                        let fontColor = "000000";
                        let isBold = false;

                        const tieneMarca = (v) => v !== null && v !== undefined && String(v).trim() !== "" && String(v).trim() !== "0";

                        if (tieneMarca(dRow[11])) {
                            bgColor = "FF0000"; fontColor = "FFFFFF"; isBold = true;
                        } else if (tieneMarca(dRow[10])) {
                            bgColor = "E46C0A"; fontColor = "FFFFFF"; isBold = true;
                        } else if (tieneMarca(dRow[9])) {
                            bgColor = "FFC000"; isBold = true;
                        } else if (tieneMarca(dRow[8])) {
                            bgColor = "FFFF00"; isBold = true;
                        }

                        row.eachCell((cell) => {
                            cell.font = { name: 'Arial', sz: 9, bold: isBold, color: { argb: fontColor } };
                            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                            cell.alignment = { vertical: 'middle', horizontal: 'center' };
                            cell.border = { top: { style: 'thin', color: { argb: 'E0E0E0' } }, bottom: { style: 'thin', color: { argb: 'E0E0E0' } }, left: { style: 'thin', color: { argb: 'E0E0E0' } }, right: { style: 'thin', color: { argb: 'E0E0E0' } } };
                        });
                    });

                    ws.columns.forEach((column, colIndex) => {
                        if (colIndex === 0 || colIndex === 1) { column.width = 16; return; }
                        let maxLength = 10;
                        column.eachCell({ includeEmpty: false }, (cell, rowNum) => {
                            if (rowNum >= 7) {
                                const columnLength = cell.value ? String(cell.value).length : 10;
                                if (columnLength > maxLength) maxLength = columnLength;
                            }
                        });
                        column.width = maxLength + 3;
                    });
                }

                const buffer = await wb.xlsx.writeBuffer();
                const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = window.URL.createObjectURL(blob);

                const numeroAleatorio = Math.floor(1000 + Math.random() * 9000);

                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = `RepBiometrico_Centro${centroFinalArchivo}_${numEmpFiltro ? numEmpFiltro : "Gen"}_${numeroAleatorio}.xlsx`;

                document.body.appendChild(anchor);
                anchor.click();
                document.body.removeChild(anchor);

                window.URL.revokeObjectURL(url);
            } catch (err) {
                mostrarAlertaSistema("Ocurrió un error al compilar el archivo .xlsx: " + err.message);
            } finally {
                if (exportBtn) {
                    exportBtn.disabled = false;
                    exportBtn.classList.remove('bg-stone-400', 'cursor-wait', 'opacity-80');
                    exportBtn.classList.add('bg-[#249444]', 'hover:bg-[#1e7a37]', 'cursor-pointer');
                }
                if (exportText) {
                    exportText.innerText = "Exportar Información";
                }
            }
        }
    };
})();