// js/cirnorh/RhPerCore.js

window._catRegsCache = null;
window._catCentrosCache = null;
window._catSitiosCache = null;
window._catPuestos = Array.isArray(window._catPuestos) ? window._catPuestos : [];
window._catDepartamentos = Array.isArray(window._catDepartamentos) ? window._catDepartamentos : [];
window._empleadosCache = [];
window._mapRegsCache = null;
window._mapCentrosCache = null;
window._mapPuestosCache = null;
window._mapDeptosCache = null;

function matchClave(a, b) {
    const strA = String(a ?? '').trim();
    const strB = String(b ?? '').trim();
    if (strA === strB) return true;
    if (!isNaN(strA) && !isNaN(strB) && strA !== '' && strB !== '') {
        return Number(strA) === Number(strB);
    }
    return false;
}

function extraerClave(val) {
    if (!val) return '';
    const str = String(val).trim();
    if (str.includes(' - ')) return str.split(' - ')[0].trim();
    return str;
}

function obtenerClaveCachePersonal_() {
    if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
        return window.SistemaGlobal.obtenerClaveCache_();
    }
    const usr = obtenerUsuarioSesion();
    const emp = String(usr.SRIEmpNum || usr.SRIPerNumE || 'anon').trim();
    const reg = String(usr.SRIRegId || 'sinreg').trim();
    return `${emp}_${reg}`;
}

function obtenerPermisoSubmoduloRhPersonal_() {
    if (!window.AppPermisos || typeof window.AppPermisos.obtenerMapa !== 'function') {
        return { ver: true, agregar: true, editar: true, eliminar: true, esAdmin: true, poderTotal: true, nivper: 5 };
    }
    const mapa = window.AppPermisos.obtenerMapa();
    if (!mapa || Object.keys(mapa).length === 0) {
        return { ver: true, agregar: true, editar: true, eliminar: true, esAdmin: true, poderTotal: true, nivper: 5 };
    }
    const modRH = mapa['5'] || mapa['cirnorh'] || {};
    const entrada = modRH['1'] || modRH['personal'] || null;
    if (entrada && typeof entrada === 'object') {
        const niv = Number(entrada.nivper ?? entrada.nivPer ?? 0) || 0;
        const esAdmin = entrada.esAdmin !== undefined ? Number(entrada.esAdmin) === 1 : niv >= 4;
        const poderTotal = entrada.poderTotal !== undefined ? Number(entrada.poderTotal) === 1 : niv >= 5;
        return {
            ver: entrada.ver !== undefined ? Number(entrada.ver) === 1 : niv >= 1,
            agregar: entrada.agregar !== undefined ? Number(entrada.agregar) === 1 : niv >= 2,
            editar: entrada.editar !== undefined ? Number(entrada.editar) === 1 : niv >= 3,
            eliminar: entrada.eliminar !== undefined ? Number(entrada.eliminar) === 1 : niv >= 4,
            esAdmin,
            poderTotal,
            nivper: niv
        };
    }
    return { ver: false, agregar: false, editar: false, eliminar: false, esAdmin: false, poderTotal: false, nivper: 0 };
}

function puedeVerTodosCentrosPersonal_(perm) {
    const p = perm || obtenerPermisoSubmoduloRhPersonal_();
    const niv = Number(p.nivper || 0);
    return Boolean(p.poderTotal || p.esAdmin || niv >= 4);
}

function extraerListaPuestos_(fuente) {
    if (!fuente || typeof fuente !== 'object') return [];
    const candidatos = [
        fuente.puestos,
        fuente.catPuestos,
        fuente.puesto,
        fuente.data?.puestos,
        fuente.data?.catPuestos
    ];
    for (const arr of candidatos) {
        if (Array.isArray(arr) && arr.length > 0) return arr;
    }
    return Array.isArray(fuente.puestos) ? fuente.puestos : [];
}

function normalizarCentrosConRegion_(catCamposGral, camResData, centrosPrevios = []) {
    const baseGral = Array.isArray(catCamposGral) && catCamposGral.length > 0
        ? catCamposGral
        : (Array.isArray(centrosPrevios) ? centrosPrevios : []);

    const mapaRegPorCentro = new Map();
    for (const item of baseGral) {
        const cenId = String(item.SRICenId ?? item.CenId ?? '').trim();
        const regId = String(item.SRIRegId ?? item.regId ?? '').trim();
        if (cenId && regId) {
            mapaRegPorCentro.set(cenId, regId);
        }
    }

    if (Array.isArray(camResData) && camResData.length > 0) {
        const enriquecidos = camResData.map(c => {
            const cenId = String(c.SRICenId ?? c.CenId ?? '').trim();
            const regId = String(c.SRIRegId ?? c.regId ?? mapaRegPorCentro.get(cenId) ?? '').trim();
            return {
                ...c,
                SRICenId: cenId || c.SRICenId,
                SRIRegId: regId || c.SRIRegId
            };
        });
        const algunoTieneReg = enriquecidos.some(c => String(c.SRIRegId ?? '').trim() !== '');
        if (algunoTieneReg) return enriquecidos;
    }

    return baseGral;
}

function obtenerLlavesCacheStorage_() {
    const claveCache = obtenerClaveCachePersonal_();
    return [
        `sistema_cache_datos_${claveCache}`,
        'sistema_cache_datos'
    ];
}

function guardarCatalogosEnCacheStorage_(datosCat) {
    if (!datosCat || typeof datosCat !== 'object') return;
    const llaves = obtenerLlavesCacheStorage_();
    for (const llave of llaves) {
        for (const st of [sessionStorage, localStorage]) {
            if (!st) continue;
            try {
                const raw = st.getItem(llave);
                const baseObj = raw ? (JSON.parse(raw) || {}) : {};
                if (typeof baseObj === 'object') {
                    if (Array.isArray(datosCat.regionales) && datosCat.regionales.length > 0) baseObj.regionales = datosCat.regionales;
                    if (Array.isArray(datosCat.campos) && datosCat.campos.length > 0) baseObj.campos = datosCat.campos;
                    if (Array.isArray(datosCat.sitios) && datosCat.sitios.length > 0) baseObj.sitios = datosCat.sitios;
                    if (Array.isArray(datosCat.departamentos) && datosCat.departamentos.length > 0) baseObj.departamentos = datosCat.departamentos;
                    if (Array.isArray(datosCat.puestos) && datosCat.puestos.length > 0) baseObj.puestos = datosCat.puestos;
                    st.setItem(llave, JSON.stringify(baseObj));
                }
            } catch (e) {}
        }
    }
}

function hidratarCatalogosDesdeStorage() {
    if (
        Array.isArray(window._catRegs) && window._catRegs.length > 0 &&
        Array.isArray(window._catCentros) && window._catCentros.length > 0 &&
        Array.isArray(window._catPuestos) && window._catPuestos.length > 0
    ) {
        return true;
    }

    try {
        let cache = null;
        for (const llave of obtenerLlavesCacheStorage_()) {
            const raw = sessionStorage.getItem(llave) || localStorage.getItem(llave);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                cache = parsed;
                break;
            }
        }
        if (!cache) return false;

        const regs = cache.regionales || cache.regiones || cache.data?.regionales || [];
        const centros = cache.campos || cache.centros || cache.data?.campos || [];
        const sitios = cache.sitios || cache.data?.sitios || [];
        const deptos = cache.departamentos || cache.deptos || cache.data?.departamentos || [];
        const puestosStorage = extraerListaPuestos_(cache);

        if (Array.isArray(regs) && regs.length > 0) window._catRegs = regs;
        if (Array.isArray(centros) && centros.length > 0) window._catCentros = centros;
        if (Array.isArray(sitios) && sitios.length > 0) window._catSitios = sitios;
        if (Array.isArray(deptos) && deptos.length > 0) window._catDepartamentos = deptos;
        if (Array.isArray(puestosStorage) && puestosStorage.length > 0) window._catPuestos = puestosStorage;

        return (
            Array.isArray(window._catRegs) && window._catRegs.length > 0 &&
            Array.isArray(window._catCentros) && window._catCentros.length > 0 &&
            Array.isArray(window._catPuestos) && window._catPuestos.length > 0
        );
    } catch (e) {
        return false;
    }
}

function obtenerUsuarioSesion() {
    const posibleSesionGlobal = window.usuarioLogueado || window.usuarioActivo || window.sesion || window.currentUser || window.user;
    if (posibleSesionGlobal && typeof posibleSesionGlobal === 'object') {
        const numE = posibleSesionGlobal.SRIEmpNum || posibleSesionGlobal.noEmpleado || posibleSesionGlobal.SRIPerNumE || posibleSesionGlobal.numEmp || posibleSesionGlobal.usuario || posibleSesionGlobal.id || '';
        const regId = posibleSesionGlobal.SRIRegId || posibleSesionGlobal.regId || posibleSesionGlobal.reg || '';
        const cenId = posibleSesionGlobal.SRICenId || posibleSesionGlobal.cenId || posibleSesionGlobal.centro || '';

        if (numE || regId || cenId) {
            return { SRIEmpNum: numE, SRIPerNumE: numE, SRIRegId: regId, SRICenId: cenId, ...posibleSesionGlobal };
        }
    }

    try {
        const storages = [sessionStorage, localStorage];
        const keysPossibles = ['usuarioActivo', 'usuario', 'usuarioLogueado', 'user', 'sesion', 'datosUsuario', 'currentUser'];

        for (let st of storages) {
            if (!st) continue;

            const directNoEmp = st.getItem('session_noEmp');
            if (directNoEmp && /^\d+$/.test(String(directNoEmp).trim())) {
                const rawActivo = st.getItem('usuarioActivo');
                let parsedActivo = {};
                if (rawActivo) {
                    try { parsedActivo = JSON.parse(rawActivo); } catch (e) {}
                }
                const regGuardada = parsedActivo.SRIRegId || st.getItem('session_regId') || '';
                const cenGuardada = parsedActivo.SRICenId || st.getItem('session_cenId') || '';
                return {
                    SRIEmpNum: String(directNoEmp).trim(),
                    SRIPerNumE: String(directNoEmp).trim(),
                    SRIRegId: regGuardada,
                    SRICenId: cenGuardada,
                    ...parsedActivo
                };
            }

            for (let key of keysPossibles) {
                const dataStr = st.getItem(key);
                if (dataStr) {
                    let parsed;
                    try { parsed = JSON.parse(dataStr); } catch (e) { parsed = dataStr; }

                    if (parsed && typeof parsed === 'object') {
                        const numE = parsed.SRIEmpNum || parsed.noEmpleado || parsed.SRIPerNumE || parsed.numEmp || parsed.usuario || parsed.id || '';
                        const regId = parsed.SRIRegId || parsed.regId || parsed.reg || st.getItem('session_regId') || '';
                        const cenId = parsed.SRICenId || parsed.cenId || parsed.centro || st.getItem('session_cenId') || '';

                        if (numE || regId || cenId) {
                            window.usuarioLogueado = parsed;
                            return { SRIEmpNum: numE, SRIPerNumE: numE, SRIRegId: regId, SRICenId: cenId, ...parsed };
                        }
                    }
                }
            }
        }
    } catch (e) { }

    return {
        SRIEmpNum: window.SRIEmpNum || window.SRIPerNumE || '',
        SRIPerNumE: window.SRIPerNumE || window.SRIEmpNum || '',
        SRIRegId: window.SRIRegId || '',
        SRICenId: window.SRICenId || ''
    };
}

function cargarPersonalRh(cargarLista = true) {
    if (typeof renderizarVistaModuloRh === 'function') {
        renderizarVistaModuloRh('Personal', "Personal");
    }

    const contenedorDinamico = document.getElementById('contenido-submodulo-dinamico');
    if (!contenedorDinamico) return;

    const perm = obtenerPermisoSubmoduloRhPersonal_();
    if (!perm.ver) {
        contenedorDinamico.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para consultar el submódulo de Personal.</div>`;
        return;
    }

    contenedorDinamico.className = "w-full space-y-6";

    const btnNuevoHtml = perm.agregar
        ? `<button type="button" onclick="mostrarFormularioNuevoPersonal()" class="px-4 py-2 bg-[#249444] text-white rounded-xl text-xs font-bold hover:bg-[#1e7a37] transition flex items-center gap-2 cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                Nuevo Registro
           </button>`
        : '';

    contenedorDinamico.innerHTML = `
        <div id="contenedor-gestion-personal" class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
            <div>
                <h4 class="font-bold text-stone-800 text-sm">Gestión de Personal</h4>
            </div>
            <div class="flex gap-2">
                ${btnNuevoHtml}
                <button type="button" onclick="cargarDatosGenerales(true)" class="px-4 py-2 bg-stone-200 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-300 transition flex items-center gap-2 cursor-pointer">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
                    Actualizar Datos
                </button>
            </div>
        </div>

        <div id="contenedor-formulario-personal" class="hidden bg-white p-6 rounded-xl border border-stone-200 shadow-sm animate-fade-in">
            <h5 id="titulo-formulario" class="font-bold text-stone-800 text-sm mb-4 pb-2 border-b border-stone-100 flex items-center gap-2">
                Capturar Nuevo Empleado
            </h5>
            <form id="form-nuevo-personal" onsubmit="guardarOActualizarPersonal(event)" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                <div>
                    <label class="block font-bold text-stone-700 mb-1">Región:</label>
                    <select name="SRIRegId" id="select-SRIRegId" onchange="filtrarCentrosPorRegion()" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#249444]">
                        <option value="" disabled selected>Seleccione una región...</option>
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-stone-700 mb-1">Centro:</label>
                    <select name="SRICenId" id="select-SRICenId" onchange="filtrarSitiosPorCentro(this.value)" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#249444]">
                        <option value="" disabled selected>Seleccione un centro...</option>
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-stone-700 mb-1">Sitio:</label>
                    <select name="SRISitId" id="select-SRISitId" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#249444]">
                        <option value="" disabled selected>Seleccione un sitio...</option>
                    </select>
                </div>
                
                <div><label class="block font-bold text-stone-700 mb-1">Núm. Empleado:</label><input type="text" name="SRIPerNumE" id="input-SRIPerNumE" required class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Nombre Completo:</label><input type="text" name="SRIPerNomE" required class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                
                <div><label class="block font-bold text-stone-700 mb-1">Extensión:</label><input type="text" name="SRIPerNExt" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Núm. Personal / Celular:</label><input type="text" name="SRIPerNCel" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Escolaridad:</label><input type="text" name="SRIPerEsco" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Dirección:</label><input type="text" name="SRIPerDir" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">C.P.:</label><input type="text" name="SRIPerCP" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Email:</label><input type="email" name="SRIPerEml" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">RFC:</label><input type="text" name="SRIPerRFC" required class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                
                <div>
                    <label class="block font-bold text-stone-700 mb-1">Puesto:</label>
                    <select name="SRIPtoId" id="select-SRIPtoId" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#249444]">
                        <option value="" disabled selected>Seleccione un puesto...</option>
                    </select>
                </div>
                <div>
                    <label class="block font-bold text-stone-700 mb-1">Departamento:</label>
                    <select name="SRIModNomC" id="select-SRIModNomC" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-[#249444]">
                        <option value="" disabled selected>Seleccione un departamento...</option>
                    </select>
                </div>

                <div><label class="block font-bold text-stone-700 mb-1">Ciudad:</label><input type="text" name="SRIPerCd" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                <div><label class="block font-bold text-stone-700 mb-1">Estado:</label><input type="text" name="SRIPerEdo" class="w-full p-2.5 border border-stone-300 rounded-lg focus:outline-none focus:border-[#249444]"></div>
                
                <div id="acciones-formulario-personal" class="sm:col-span-2 md:col-span-3 flex items-end gap-2 pt-2">
                    <button type="submit" id="btn-guardar-personal" class="py-2.5 px-6 bg-[#249444] text-white font-bold rounded-lg hover:bg-[#047857] transition flex items-center justify-center gap-1.5 cursor-pointer">
                        Guardar
                    </button>
                    <button type="button" onclick="cancelarEdicionPersonal()" class="px-4 py-2.5 bg-stone-100 text-stone-600 font-bold rounded-lg hover:bg-stone-200 transition cursor-pointer">Cancelar</button>
                </div>
            </form>
        </div>

        <div id="contenedor-listado-personal" class="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-sm">
            <div class="p-4 border-b border-stone-100 flex flex-wrap justify-between items-center gap-4 bg-white">
                <div class="font-bold text-xs text-stone-700 uppercase tracking-wider">Listado General de Empleados</div>
                
                <div class="relative">
                    <span class="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-stone-400">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    </span>
                    <input type="text" id="buscador-personal-input" oninput="filtrarTablaPersonal(this.value)" placeholder="Buscar por nombre, puesto, centro..." 
                        class="w-64 sm:w-72 pl-9 pr-4 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 transition-all shadow-xs">
                </div>
            </div>
            
            <div class="rounded-xl bg-white">
                <div class="max-h-[500px] overflow-y-auto overflow-x-auto custom-scrollbar">
                    <table class="w-full border-collapse text-xs min-w-[1000px] table-fixed">
                        <thead class="bg-stone-100 font-bold text-stone-700 sticky top-0 z-10 border-b border-stone-200">
                            <tr>
                                <th class="p-3 w-[18%] text-left border-b border-stone-200">REGIÓN</th>
                                <th class="p-3 w-[25%] text-left border-b border-stone-200">CENTRO</th>
                                <th class="p-3 w-[10%] text-center border-b border-stone-200">NO. EMP</th>
                                <th class="p-3 w-[20%] text-left border-b border-stone-200">NOMBRE</th>
                                <th class="p-3 w-[15%] text-left border-b border-stone-200">PUESTO</th>
                                <th class="p-3 w-[12%] text-left border-b border-stone-200">DEPARTAMENTO</th>
                            </tr>
                        </thead>
                        <tbody id="tabla-personal-body" class="divide-y divide-stone-100">
                            <tr><td colspan="6" class="p-6 text-center text-stone-400 italic">Cargando registros...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;

    if (cargarLista) {
        cargarDatosGenerales(false);
    }
}

async function cargarDatosGenerales(forzarRecarga = false) {
    if (forzarRecarga) {
        window._catRegsCache = null;
        window._catCentrosCache = null;
        window._catSitiosCache = null;
        window._mapRegsCache = null;
        window._mapCentrosCache = null;
        window._mapPuestosCache = null;
        window._mapDeptosCache = null;
    }

    const tbody = document.getElementById('tabla-personal-body');
    if (tbody && (!window._empleadosCache || window._empleadosCache.length === 0)) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-stone-400 italic">Sincronizando datos...</td></tr>`;
    }

    await cargarCatalogosSheets(forzarRecarga);
    await cargarDatosPersonalSheets(forzarRecarga);
}

async function cargarCatalogosSheets(forzar = false) {
    if (!forzar && hidratarCatalogosDesdeStorage()) {
        pintarSelectsCatalogos();
        return;
    }

    const faltanPuestos = !Array.isArray(window._catPuestos) || window._catPuestos.length === 0;
    const faltanRegs = !Array.isArray(window._catRegs) || window._catRegs.length === 0;
    const faltanCentros = !Array.isArray(window._catCentros) || window._catCentros.length === 0;

    if (forzar || faltanRegs || faltanCentros || faltanPuestos) {
        try {
            if (!window.API) {
                throw new Error("El objeto global window.API no está disponible.");
            }
            const [catRes, camRes] = await Promise.all([
                window.API.obtenerCatalogoGral({ estatus: 'TODOS' }),
                window.API.obtenerCamposPorRegional({ estatus: 'ACTIVO' })
            ]);

            if (catRes || camRes) {
                const regsNuevos = catRes?.regionales || catRes?.data?.regionales || [];
                const centrosGral = catRes?.campos || catRes?.data?.campos || [];
                const centrosCombinados = normalizarCentrosConRegion_(centrosGral, camRes?.data, window._catCentros);
                const sitiosNuevos = catRes?.sitios || catRes?.data?.sitios || [];
                const deptosNuevos = catRes?.departamentos || catRes?.data?.departamentos || [];
                const puestosNuevos = extraerListaPuestos_(catRes);

                if (Array.isArray(regsNuevos) && regsNuevos.length > 0) window._catRegs = regsNuevos;
                if (Array.isArray(centrosCombinados) && centrosCombinados.length > 0) window._catCentros = centrosCombinados;
                if (Array.isArray(sitiosNuevos) && sitiosNuevos.length > 0) window._catSitios = sitiosNuevos;
                if (Array.isArray(deptosNuevos) && deptosNuevos.length > 0) window._catDepartamentos = deptosNuevos;
                if (Array.isArray(puestosNuevos) && puestosNuevos.length > 0) window._catPuestos = puestosNuevos;

                guardarCatalogosEnCacheStorage_({
                    regionales: window._catRegs,
                    campos: window._catCentros,
                    sitios: window._catSitios,
                    departamentos: window._catDepartamentos,
                    puestos: window._catPuestos
                });

                window._mapRegsCache = null;
                window._mapCentrosCache = null;
                window._mapPuestosCache = null;
                window._mapDeptosCache = null;
            }
        } catch (e) {
            console.error("Error al cargar catálogos:", e);
            hidratarCatalogosDesdeStorage();
        }
    }
    pintarSelectsCatalogos();
}

async function cargarDatosPersonalSheets(forzar = false) {
    const tbody = document.getElementById('tabla-personal-body');
    if (!tbody) return;

    if (!forzar && window._empleadosCache && window._empleadosCache.length > 0) {
        aplicarFiltroYRenderizar(window._empleadosCache);
        return;
    }

    try {
        if (!window.API || typeof window.API.obtenerPersonal !== 'function') {
            throw new Error("window.API.obtenerPersonal no está disponible.");
        }

        const usuarioActivo = obtenerUsuarioSesion();
        const empSesion = String(usuarioActivo.SRIEmpNum || usuarioActivo.SRIPerNumE || '').trim();
        const params = {
            estatus: 'TODOS',
            ...(empSesion ? { usuario: empSesion, empAutor: empSesion, noEmpleadoSesion: empSesion } : {})
        };

        const lista = await window.API.obtenerPersonal(params);
        if (Array.isArray(lista) && lista.length > 0) {
            window._empleadosCache = lista;
        } else if (!Array.isArray(window._empleadosCache) || forzar) {
            window._empleadosCache = Array.isArray(lista) ? lista : [];
        }
        aplicarFiltroYRenderizar(window._empleadosCache);
    } catch (error) {
        console.error("Error en cargarDatosPersonalSheets:", error);
        if (Array.isArray(window._empleadosCache) && window._empleadosCache.length > 0) {
            aplicarFiltroYRenderizar(window._empleadosCache);
        } else {
            tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-red-500 italic">Error al conectar con la Base de Datos.</td></tr>`;
        }
    }
}

function pintarSelectsCatalogos() {
    const selPuesto = document.getElementById('select-SRIPtoId');
    if (selPuesto) {
        const valorPrevio = selPuesto.value;
        const puestosArr = Array.isArray(window._catPuestos) && window._catPuestos.length > 0
            ? window._catPuestos
            : extraerListaPuestos_(window.datosSistema);

        selPuesto.innerHTML = '<option value="" disabled selected>Seleccione un puesto...</option>' +
            puestosArr
                .filter(p => !p.SRIPtoSts || String(p.SRIPtoSts).trim().toUpperCase() === 'ACTIVO')
                .map(p => {
                    const numPto = String(p.SRIPtoId || p.SRIPrtoId || p.SRIPuestoId || p.clave || '').trim();
                    const nomPto = String(p.SRIPtoDesc || p.SRIPuestoDesc || p.NomPto || p.nombre || p.descripcion || '').trim();
                    if (!numPto) return '';
                    return `<option value="${numPto}">${nomPto ? `${numPto} - ${nomPto}` : numPto}</option>`;
                })
                .join('');

        if (valorPrevio) {
            selPuesto.value = valorPrevio;
        }
    }

    const selDepto = document.getElementById('select-SRIModNomC');
    if (selDepto && Array.isArray(window._catDepartamentos)) {
        const valorPrevioDep = selDepto.value;
        selDepto.innerHTML = '<option value="" disabled selected>Seleccione un departamento...</option>' +
            window._catDepartamentos.map(d => {
                const claveCorta = String(d.SRIModNomC || d.claveDep || d.id || '').trim();
                const nombreLargo = String(d.SRIModNom || d.SRIDepDesc || d.nombre || claveCorta).trim();
                return `<option value="${claveCorta}">${nombreLargo}</option>`;
            }).join('');
        if (valorPrevioDep) {
            selDepto.value = valorPrevioDep;
        }
    }

    const selRegiones = document.getElementById('select-SRIRegId');
    if (selRegiones && Array.isArray(window._catRegs)) {
        const valorPrevioReg = selRegiones.value;
        selRegiones.innerHTML = '<option value="" disabled selected>Seleccione una región...</option>' +
            window._catRegs.map(r => {
                const claveReg = String(r.SRIRegId || '').trim();
                const nomReg = String(r.SRIRegNom || '').trim();
                return `<option value="${claveReg}">${claveReg} - ${nomReg}</option>`;
            }).join('');
        if (valorPrevioReg) {
            selRegiones.value = valorPrevioReg;
        }
    }
}

window.filtrarCentrosPorRegion = function (centroActual = '', sitActual = '') {
    const selReg = document.getElementById('select-SRIRegId');
    const selCentro = document.getElementById('select-SRICenId');
    const selSit = document.getElementById('select-SRISitId');
    if (!selReg || !selCentro || !selSit) return;

    const regionSeleccionada = String(selReg.value || '').trim();
    const centroPrevio = String(centroActual || selCentro.value || '').trim();
    const sitioPrevio = String(sitActual || selSit.value || '').trim();

    selCentro.innerHTML = `<option value="" disabled selected>Seleccione un centro...</option>`;
    selSit.innerHTML = `<option value="" disabled selected>Seleccione un sitio...</option>`;

    const centrosArray = Array.isArray(window._catCentros) ? window._catCentros : [];
    const conRegion = regionSeleccionada
        ? centrosArray.filter(c => matchClave(c.SRIRegId ?? c.regId, regionSeleccionada))
        : centrosArray;
    const centrosFiltrados = conRegion.length > 0 ? conRegion : centrosArray;

    if (centrosFiltrados.length > 0) {
        selCentro.innerHTML += centrosFiltrados.map(c => {
            const claveC = String(c.SRICenId ?? c.CenId ?? '').trim();
            const nombreC = String(c.SRICenNom ?? c.CenNom ?? '').trim();
            return `<option value="${claveC}">${claveC} - ${nombreC}</option>`;
        }).join('');
    }

    if (centroPrevio) {
        const optMatch = Array.from(selCentro.options).find(o => matchClave(o.value, centroPrevio));
        if (optMatch) selCentro.value = optMatch.value;
    }

    if (selCentro.value) {
        filtrarSitiosPorCentro(selCentro.value, sitioPrevio);
    } else if (sitioPrevio) {
        filtrarSitiosPorCentro('', sitioPrevio);
    }
};

function filtrarSitiosPorCentro(claveCentro = '', sitActual = '') {
    const selSit = document.getElementById('select-SRISitId');
    if (!selSit) return;

    const centroId = String(claveCentro || document.getElementById('select-SRICenId')?.value || '').trim();
    const sitioPrevio = String(sitActual || selSit.value || '').trim();

    selSit.innerHTML = `<option value="" disabled selected>Seleccione un sitio...</option>`;

    if (!centroId) {
        selSit.innerHTML = `<option value="N/A">N/A - No aplica</option>`;
        selSit.value = 'N/A';
        return;
    }

    const sitiosArray = Array.isArray(window._catSitios) ? window._catSitios : [];
    const sitiosFiltrados = sitiosArray.filter(s => matchClave(s.SRICenId ?? s.CenId, centroId));

    let opcionesHTML = `<option value="N/A">N/A</option>`;
    if (sitiosFiltrados.length > 0) {
        opcionesHTML += sitiosFiltrados.map(s => {
            const claveS = String(s.SRISitId ?? s.SitId ?? '').trim();
            const nombreS = String(s.SRISitNom ?? s.SitNom ?? '').trim();
            if (!claveS || claveS === '0') return '';
            return `<option value="${claveS}">${claveS} - ${nombreS}</option>`;
        }).join('');
    }
    selSit.innerHTML = opcionesHTML;
    if (sitioPrevio && sitioPrevio !== '0') {
        const optSit = Array.from(selSit.options).find(o => matchClave(o.value, sitioPrevio));
        selSit.value = optSit ? optSit.value : 'N/A';
    } else {
        selSit.value = 'N/A';
    }
}

function filtrarPorAlcanceOperador_(empleados) {
    const lista = Array.isArray(empleados) ? empleados : [];
    const perm = obtenerPermisoSubmoduloRhPersonal_();
    const verTodosCentros = puedeVerTodosCentrosPersonal_(perm);

    const usuarioActivo = obtenerUsuarioSesion();
    const regOperador = extraerClave(usuarioActivo.SRIRegId || '');
    let cenOperador = extraerClave(usuarioActivo.SRICenId || '');

    if (!cenOperador && usuarioActivo.SRIEmpNum && Array.isArray(window._empleadosCache)) {
        const filaPropia = window._empleadosCache.find(e =>
            matchClave(e.SRIEmpNum || e.SRIPerNumE, usuarioActivo.SRIEmpNum)
        );
        if (filaPropia) {
            cenOperador = extraerClave(filaPropia.SRICenId || '');
        }
    }

    return lista.filter(emp => {
        const regEmp = extraerClave(emp.SRIRegId || '');
        if (regOperador && regEmp && !matchClave(regEmp, regOperador)) {
            return false;
        }
        if (!verTodosCentros && cenOperador) {
            const cenEmp = extraerClave(emp.SRICenId || '');
            return Boolean(cenEmp) && matchClave(cenEmp, cenOperador);
        }
        return true;
    });
}

function aplicarFiltroYRenderizar(empleados) {
    renderizarTablaPersonal(filtrarPorAlcanceOperador_(empleados));
}

function filtrarTablaPersonal(textoBusqueda) {
    const query = String(textoBusqueda || '').toLowerCase().trim();
    let baseEmpleados = filtrarPorAlcanceOperador_(window._empleadosCache || []);

    if (!query) {
        renderizarTablaPersonal(baseEmpleados);
        return;
    }

    const filtrados = baseEmpleados.filter(row => {
        return Object.values(row).some(val => String(val || '').toLowerCase().includes(query));
    });
    renderizarTablaPersonal(filtrados);
}

function renderizarTablaPersonal(registros) {
    const tbody = document.getElementById('tabla-personal-body');
    if (!tbody) return;

    if (!registros || !registros.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-stone-400 italic">No hay registros.</td></tr>`;
        return;
    }

    const perm = obtenerPermisoSubmoduloRhPersonal_();
    const puedeAbrirFicha = Boolean(perm.ver || perm.editar || perm.esAdmin || perm.poderTotal);

    if (!window._mapRegsCache && Array.isArray(window._catRegs) && window._catRegs.length > 0) {
        window._mapRegsCache = {};
        window._catRegs.forEach(r => { window._mapRegsCache[String(r.SRIRegId).trim()] = r.SRIRegNom || ''; });
    }
    if (!window._mapCentrosCache && Array.isArray(window._catCentros) && window._catCentros.length > 0) {
        window._mapCentrosCache = {};
        window._catCentros.forEach(c => { window._mapCentrosCache[String(c.SRICenId).trim()] = c.SRICenNom || ''; });
    }
    if (!window._mapDeptosCache && Array.isArray(window._catDepartamentos) && window._catDepartamentos.length > 0) {
        window._mapDeptosCache = {};
        window._catDepartamentos.forEach(d => { window._mapDeptosCache[String(d.SRIModNomC).trim()] = d.SRIModNom || ''; });
    }
    if (!window._mapPuestosCache && Array.isArray(window._catPuestos) && window._catPuestos.length > 0) {
        window._mapPuestosCache = {};
        window._catPuestos.forEach(p => {
            const k = String(p.SRIPtoId || p.SRIPrtoId || p.SRIPuestoId || p.clave || '').trim();
            const v = String(p.SRIPtoDesc || p.SRIPuestoDesc || p.NomPto || p.nombre || p.descripcion || '').trim();
            if (k) window._mapPuestosCache[k] = v;
        });
    }

    tbody.innerHTML = registros.map(row => {
        const cReg = String(row.SRIRegId || '').trim();
        const cCentro = String(row.SRICenId || '').trim();
        const cNumPto = String(row.SRIPtoId || '').trim();
        const cDepto = String(row.SRIModNomC || '').trim();

        const reg = window._mapRegsCache?.[cReg] ? `${cReg} - ${window._mapRegsCache[cReg]}` : cReg;
        const centro = window._mapCentrosCache?.[cCentro] ? `${cCentro} - ${window._mapCentrosCache[cCentro]}` : cCentro;

        const descPuesto = window._mapPuestosCache?.[cNumPto];
        const puesto = (descPuesto && descPuesto !== '' && descPuesto !== 'undefined') ? descPuesto : cNumPto;

        const depto = window._mapDeptosCache?.[cDepto] || cDepto;
        const noEmp = String(row.SRIEmpNum || row.SRIPerNumE || '').trim();
        const nombre = row.SRIEmpNom || row.SRIPerNomE || '';
        const valNa = (v) => (!v || v === '0' || String(v).trim() === '') ? 'N/A' : v;

        const nombreHtml = puedeAbrirFicha
            ? `<button type="button" onclick="seleccionarEmpleadoParaEditar('${noEmp}')" class="font-semibold text-[#249444] hover:underline text-left truncate w-full cursor-pointer" title="${valNa(nombre)}">
                    ${valNa(nombre)}
               </button>`
            : `<span class="text-stone-700 font-medium truncate block" title="${valNa(nombre)}">${valNa(nombre)}</span>`;

        return `
            <tr class="border-b border-stone-100 hover:bg-stone-50 transition">
                <td class="p-3 text-left font-mono text-stone-600 truncate max-w-0" title="${valNa(reg)}">${valNa(reg)}</td>
                <td class="p-3 text-left font-mono text-stone-600 truncate max-w-0" title="${valNa(centro)}">${valNa(centro)}</td>
                <td class="p-3 text-center font-mono text-stone-600">${valNa(noEmp)}</td>
                <td class="p-3 text-left truncate max-w-0">${nombreHtml}</td>
                <td class="p-3 text-left text-stone-600 truncate max-w-0" title="${valNa(puesto)}">${valNa(puesto)}</td>
                <td class="p-3 text-left text-stone-600 truncate max-w-0" title="${valNa(depto)}">${valNa(depto)}</td>
            </tr>
        `;
    }).join('');
}

function cancelarEdicionPersonal() {
    const formContainer = document.getElementById('contenedor-formulario-personal');
    const gestionContainer = document.getElementById('contenedor-gestion-personal');
    const listadoContainer = document.getElementById('contenedor-listado-personal');
    const form = document.getElementById('form-nuevo-personal');

    if (form) {
        form.reset();
        delete form.dataset.modoEdicion;
        delete form.dataset.soloLectura;
        form.querySelectorAll('input, select, textarea').forEach(el => {
            el.disabled = false;
        });
    }
    const btnGuardar = document.getElementById('btn-guardar-personal');
    if (btnGuardar) btnGuardar.classList.remove('hidden');

    if (formContainer) formContainer.classList.add('hidden');
    if (gestionContainer) gestionContainer.classList.remove('hidden');
    if (listadoContainer) listadoContainer.classList.remove('hidden');

    const buscador = document.getElementById('buscador-personal-input');
    if (buscador && buscador.value.trim() !== '') {
        filtrarTablaPersonal(buscador.value);
    } else if (window._empleadosCache?.length > 0) {
        aplicarFiltroYRenderizar(window._empleadosCache);
    }
}