// js/router.js
(function () {
    const A = window.SriAislamiento || null;

    function leerNs(clave, fallbackSession = null) {
        if (A) return A.getItem(clave, { allowLegacyFallback: false });
        try { return fallbackSession ? sessionStorage.getItem(clave) : null; } catch (_) { return null; }
    }

    function escribirNs(clave, valor) {
        if (A) {
            A.setItem(clave, valor);
            return;
        }
        try { sessionStorage.setItem(clave, valor); } catch (_) { }
    }

    function borrarNs(clave) {
        if (A) {
            A.removeItem(clave, { removeLegacy: false });
            return;
        }
        try { sessionStorage.removeItem(clave); } catch (_) { }
    }

    function normalizarTexto(txt) {
        return String(txt || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
    }

    const MAPA_CLAVES_A_SLUG = {
        '1': 'cirnodirad',
        '2': 'cirnoof',
        '5': 'cirnorh',
        '7': 'cirnosis'
    };

    const MAPA_SLUG_A_CLAVE = {
        cirnodirad: '1',
        cirnoof: '2',
        cirnorh: '5',
        cirnosis: '7'
    };

    function resolverSlugDepto_(valor) {
        const limp = String(valor || '').toLowerCase().trim();
        if (!limp) return '';
        if (MAPA_CLAVES_A_SLUG[limp]) return MAPA_CLAVES_A_SLUG[limp];
        return limp;
    }

    function obtenerDatosCacheSistema_() {
        try {
            if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
                const clave = window.SistemaGlobal.obtenerClaveCache_();
                const rawConClave = leerNs(`sistema_cache_datos_${clave}`, true);
                if (rawConClave) return JSON.parse(rawConClave);
            }
            const rawBase = leerNs('sistema_cache_datos', false);
            if (rawBase) return JSON.parse(rawBase);
        } catch (e) { }
        return null;
    }

    function pintarRegionalEnHeaderMain() {
        const labelRegional = document.getElementById('user-regional-display');
        if (!labelRegional) return;

        let usuarioActivoObjTemp = {};
        try { usuarioActivoObjTemp = JSON.parse(leerNs('usuarioActivo', true) || '{}'); } catch (e) { }

        let claveRegUser = String(
            usuarioActivoObjTemp.SRIRegId ||
            usuarioActivoObjTemp.sriregid ||
            usuarioActivoObjTemp.claveReg ||
            usuarioActivoObjTemp.regId ||
            leerNs('session_regId', true) ||
            ''
        ).trim();

        const cacheObj = obtenerDatosCacheSistema_();
        const regionales = Array.isArray(cacheObj?.regionales) ? cacheObj.regionales : [];

        if (!claveRegUser && regionales.length > 0) {
            claveRegUser = String(
                regionales[0].SRIRegId ||
                regionales[0].sriregid ||
                regionales[0].claveReg ||
                regionales[0].regId || ''
            ).trim();
        }

        const infoRegional = regionales.find(r => {
            const rId = String(r.SRIRegId ?? r.sriregid ?? r.claveReg ?? r.regId ?? '').trim();
            return claveRegUser && rId.toLowerCase() === claveRegUser.toLowerCase();
        }) || regionales[0] || null;

        const nombreRegionalOficial = infoRegional
            ? String(infoRegional.SRIRegNom || infoRegional.sriregnom || infoRegional.regional || infoRegional.nombre || infoRegional.NomReg || '').trim()
            : '';

        if (claveRegUser && nombreRegionalOficial) {
            labelRegional.textContent = `${claveRegUser} - ${nombreRegionalOficial}`;
        } else if (claveRegUser || nombreRegionalOficial) {
            labelRegional.textContent = claveRegUser || nombreRegionalOficial;
        }
    }

    pintarRegionalEnHeaderMain();

    const params = new URLSearchParams(window.location.search);
    const tieneSeccionEnUrl = params.has('seccion') && String(params.get('seccion') || '').trim() !== '';
    let nombreCortoUrl = resolverSlugDepto_(params.get('depto'));
    let seccionUrl = tieneSeccionEnUrl ? normalizarTexto(params.get('seccion')) : '';

    // 1. Descifrar ruta en hash (#sri_...) si viene cifrada
    if (window.location.hash && window.SriRutaSegura && typeof window.SriRutaSegura.descifrar === 'function') {
        const rutaHash = window.SriRutaSegura.descifrar(window.location.hash);
        if (rutaHash) {
            if (!nombreCortoUrl && rutaHash.claveDep) {
                nombreCortoUrl = resolverSlugDepto_(rutaHash.claveDep);
            }
            if (!seccionUrl && rutaHash.seccion) {
                seccionUrl = normalizarTexto(rutaHash.seccion);
            }
        }
    }

    // 2. Consumir foco de reunión si aplica
    const focoReu = (window.SriSoReuPanel && typeof window.SriSoReuPanel.consumirFocoSolicitud === 'function')
        ? window.SriSoReuPanel.consumirFocoSolicitud()
        : { abrir: false, folio: '' };

    const abrirReunionesPorFoco = Boolean(focoReu && focoReu.abrir);
    if (abrirReunionesPorFoco) {
        if (!nombreCortoUrl) {
            nombreCortoUrl = 'cirnosis';
        }
        window.__sriReuFocoFolio = focoReu.folio ? String(focoReu.folio).trim() : '';
        if (!seccionUrl) {
            seccionUrl = '3';
        }
    } else {
        window.__sriReuFocoFolio = '';
    }

    if (!nombreCortoUrl) {
        nombreCortoUrl = resolverSlugDepto_(leerNs('depto_activo_actual', true));
    }

    if (!nombreCortoUrl) {
        console.warn("No se especificó ningún departamento en la URL.");
        mostrarErrorDepto("No se especificó ningún departamento.");
        return;
    }

    escribirNs('depto_activo_actual', nombreCortoUrl);

    if (seccionUrl) {
        escribirNs('seccion_activa_actual', seccionUrl);
    } else {
        borrarNs('seccion_activa_actual');
    }

    let nombreOficialDep = nombreCortoUrl;
    let claveDepResuelta = MAPA_SLUG_A_CLAVE[nombreCortoUrl] || '';

    const cacheObj = obtenerDatosCacheSistema_();
    if (cacheObj) {
        const departamentos = cacheObj.departamentos || cacheObj.submodulos || [];
        const deptoEncontrado = departamentos.find(row => {
            const cor = (row.nomCorDep || row.SRIModNomC || '').toLowerCase().trim();
            if (cor) return cor === nombreCortoUrl;

            const modId = String(row.SRIModId ?? row.srimodid ?? '').trim();
            if (modId && modId === claveDepResuelta) return true;

            const nom = (row.nomDep || row.SRIModNom || '').toLowerCase().trim();
            return nom.includes(nombreCortoUrl);
        });

        if (deptoEncontrado) {
            nombreOficialDep = deptoEncontrado.nomDep || deptoEncontrado.SRIModNom || nombreCortoUrl;
            const cDep = deptoEncontrado.SRIModId ?? deptoEncontrado.ClaveDep ?? deptoEncontrado.claveDep;
            if (cDep !== undefined && cDep !== null && String(cDep).trim() !== '') {
                claveDepResuelta = String(cDep).trim();
            }
        }
    }

    const headerDeptoTitleInicial = document.getElementById('header-depto-title');
    if (headerDeptoTitleInicial) {
        headerDeptoTitleInicial.textContent = `SISTEMA REGIONAL INTERNO / ${nombreOficialDep.toUpperCase()}`;
    }

    async function asegurarPermisosListosEnRouter() {
        const mapaActual = (window.AppPermisos && typeof window.AppPermisos.obtenerMapa === 'function')
            ? window.AppPermisos.obtenerMapa()
            : (window.userPermisosCache || {});

        if (mapaActual && typeof mapaActual === 'object' && Object.keys(mapaActual).length > 0) {
            return mapaActual;
        }

        if (window.SistemaGlobal && typeof window.SistemaGlobal.inicializarMain === 'function') {
            await window.SistemaGlobal.inicializarMain();
        }

        const mapaPost = (window.AppPermisos && typeof window.AppPermisos.obtenerMapa === 'function')
            ? window.AppPermisos.obtenerMapa()
            : (window.userPermisosCache || {});

        return mapaPost || {};
    }

    function validarPermisoSeccionRouter(deptoCfg, seccionId, mapaResuelto) {
        if (!window.AppPermisos || typeof window.AppPermisos.puedeVerSubmodulo !== 'function') {
            return true;
        }
        const depClave = String(deptoCfg?.claveDep || claveDepResuelta || '').trim();
        if (!depClave) return true;

        const mapa = mapaResuelto || (typeof window.AppPermisos.obtenerMapa === 'function' ? window.AppPermisos.obtenerMapa() : {});
        if (!mapa || Object.keys(mapa).length === 0) {
            return false;
        }

        return window.AppPermisos.puedeVerSubmodulo(depClave, seccionId);
    }

    function buscarOpcionReuniones_(options) {
        if (!Array.isArray(options)) return null;
        return options.find(opt => {
            const idNorm = normalizarTexto(opt?.id);
            const titleNorm = normalizarTexto(opt?.title);
            const actionNorm = normalizarTexto(opt?.action);
            return (
                idNorm === '3' ||
                idNorm.includes('reu') ||
                titleNorm.includes('reunion') ||
                actionNorm.includes('reu') ||
                actionNorm.includes('reunion')
            );
        }) || null;
    }

    function aplicarFocoFolioReunionSiExiste_() {
        const folio = String(window.__sriReuFocoFolio || '').trim();
        if (!folio) return;
        try {
            if (window.cirnosisReuniones && typeof window.cirnosisReuniones.enfocar === 'function') {
                window.cirnosisReuniones.enfocar(folio);
            } else if (typeof window.enfocarSolicitudReunion === 'function') {
                window.enfocarSolicitudReunion(folio);
            }
        } catch (err) {
            console.warn("No se pudo aplicar foco de folio de reunión:", err);
        }
    }

    const script = document.createElement('script');
    script.src = `js/${nombreCortoUrl}/${nombreCortoUrl}.js`;
    script.onload = async () => {
        const mapaResuelto = await asegurarPermisosListosEnRouter();
        pintarRegionalEnHeaderMain();
        let deptoData = null;

        const posiblesNombres = [
            nombreCortoUrl + 'Config',
            nombreCortoUrl.toUpperCase() + 'Config',
            Object.keys(window).find(k => k.toLowerCase() === nombreCortoUrl + 'config')
        ];

        for (let nombreVar of posiblesNombres) {
            if (nombreVar && window[nombreVar]) {
                deptoData = window[nombreVar];
                break;
            }
        }

        if (deptoData && deptoData.options) {
            const headerDeptoTitle = document.getElementById('header-depto-title');
            if (headerDeptoTitle) {
                headerDeptoTitle.textContent = `SISTEMA REGIONAL INTERNO / ${nombreOficialDep.toUpperCase()}`;
            }

            const contenedorApp = document.getElementById('app-container');
            if (!contenedorApp) return;

            if (seccionUrl) {
                let opcionEncontrada = deptoData.options.find(opt => {
                    const idNorm = normalizarTexto(opt.id);
                    const titleNorm = normalizarTexto(opt.title);
                    return idNorm === seccionUrl ||
                        titleNorm === seccionUrl ||
                        (idNorm && seccionUrl.includes(idNorm)) ||
                        (titleNorm && titleNorm.includes(seccionUrl));
                });

                if (!opcionEncontrada && abrirReunionesPorFoco) {
                    opcionEncontrada = buscarOpcionReuniones_(deptoData.options);
                }

                const idParaValidar = opcionEncontrada ? normalizarTexto(opcionEncontrada.id) : seccionUrl;

                if (!validarPermisoSeccionRouter(deptoData, idParaValidar, mapaResuelto)) {
                    borrarNs('seccion_activa_actual');
                    contenedorApp.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a este submódulo.</div>`;
                    if (typeof window.actualizarBotonRegresar === 'function') {
                        window.actualizarBotonRegresar('principal', nombreCortoUrl);
                    }
                    return;
                }

                let ejecutado = false;

                if (opcionEncontrada && opcionEncontrada.action && typeof opcionEncontrada.action === 'string') {
                    try {
                        new Function(opcionEncontrada.action)();
                        ejecutado = true;
                    } catch (err) {
                        console.error("Error al ejecutar la acción dinámica del submódulo:", err);
                    }
                }

                if (!ejecutado) {
                    const nombrePascalCase = seccionUrl.charAt(0).toUpperCase() + seccionUrl.slice(1);

                    if (window.RhAsisCasc && typeof window.RhAsisCasc[seccionUrl] === 'function') {
                        window.RhAsisCasc[seccionUrl]();
                        ejecutado = true;
                    } else if (window.RhAsisCasc && typeof window.RhAsisCasc[`mostrarVista${nombrePascalCase}`] === 'function') {
                        window.RhAsisCasc[`mostrarVista${nombrePascalCase}`]();
                        ejecutado = true;
                    } else if (typeof window[`cargar${nombrePascalCase}Sis`] === 'function') {
                        window[`cargar${nombrePascalCase}Sis`]();
                        ejecutado = true;
                    } else if (typeof window[`renderizarListado${nombrePascalCase}Sis`] === 'function') {
                        window[`renderizarListado${nombrePascalCase}Sis`]();
                        ejecutado = true;
                    } else if (abrirReunionesPorFoco && typeof window.mostrarVistaReunionesSis === 'function') {
                        window.mostrarVistaReunionesSis();
                        ejecutado = true;
                    }
                }

                if (ejecutado) {
                    setTimeout(() => {
                        aplicarFocoFolioReunionSiExiste_();
                        if (typeof window.actualizarBotonRegresar === 'function') {
                            window.actualizarBotonRegresar('submodulo', nombreCortoUrl);
                        }
                    }, 50);
                } else {
                    window.restaurarMenuDepto(nombreCortoUrl);
                }
            } else {
                window.restaurarMenuDepto(nombreCortoUrl);
            }
        } else {
            console.error("No se encontró una estructura de opciones válida para el depto: " + nombreCortoUrl);
            mostrarErrorConfig(nombreCortoUrl, "El script cargó pero falta el objeto de configuración de opciones.");
        }
    };

    script.onerror = () => {
        console.error("No se pudo cargar el archivo de script: js/" + nombreCortoUrl + "/" + nombreCortoUrl + ".js");
        mostrarErrorConfig(nombreCortoUrl, "Archivo js/" + nombreCortoUrl + "/" + nombreCortoUrl + ".js no encontrado");
    };

    document.head.appendChild(script);
})();

window.restaurarMenuDepto = function (nombreCortoUrl) {
    const A = window.SriAislamiento || null;
    if (!nombreCortoUrl) {
        nombreCortoUrl = resolverSlugDepto_(A ? A.getItem('depto_activo_actual', { allowLegacyFallback: false }) : '');
    }

    if (A) A.removeItem('seccion_activa_actual', { removeLegacy: false });

    const urlClean = new URL(window.location);
    urlClean.searchParams.delete('seccion');
    window.history.replaceState({}, '', urlClean);

    const nombreVarEncontrada = Object.keys(window).find(k => k.toLowerCase() === nombreCortoUrl.toLowerCase() + 'config');
    const deptoData = nombreVarEncontrada ? window[nombreVarEncontrada] : null;
    const contenedorApp = document.getElementById('app-container');

    if (!contenedorApp || !deptoData || !deptoData.options) return;

    contenedorApp.innerHTML = '';

    const wrapper = document.createElement('section');
    wrapper.className = "bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 mb-8 w-full box-border animate-fade-in";

    const headerDiv = document.createElement('div');
    headerDiv.style.cssText = "display: flex; align-items: center; gap: 16px; margin-bottom: 24px; padding-bottom: 24px; border-bottom: 2px solid #f3f4f6;";

    headerDiv.innerHTML = `
        <div style="font-size: 24px; background: #f0fdf4; color: #059669; padding: 12px; border-radius: 12px; border: 1px solid #c6f6d5; display: flex; align-items: center; justify-content: center;">
            ${deptoData.icon || ''}
        </div>
        <div>
            <h2 style="font-size: 20px; font-weight: 900; color: #249444; margin: 0 0 4px 0;">MENÚ DEL DEPARTAMENTO</h2>
            <p style="font-size: 14px; color: #4b5563; margin: 0;">${deptoData.subtitle || 'Selecciona una opción para comenzar.'}</p>
        </div>
    `;
    wrapper.appendChild(headerDiv);

    if (!deptoData.options.length) {
        const emptyDiv = document.createElement('div');
        emptyDiv.style.cssText = "padding: 24px; text-align: center; color: #6b7280; font-size: 13px; font-weight: 600;";
        emptyDiv.textContent = "No tienes submódulos asignados con permiso de visualización en este departamento.";
        wrapper.appendChild(emptyDiv);
        contenedorApp.appendChild(wrapper);

        if (typeof window.actualizarBotonRegresar === 'function') {
            window.actualizarBotonRegresar('principal', nombreCortoUrl);
        }
        return;
    }

    const gridDiv = document.createElement('div');
    gridDiv.style.cssText = "display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; align-items: stretch;";

    deptoData.options.forEach((opt) => {
        const card = document.createElement('div');
        card.style.cssText = "background: #f9fafb; border: 1px solid #e5e7eb; padding: 20px; border-radius: 12px; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; height: 100%; box-sizing: border-box;";

        if (opt.action) {
            card.onclick = new Function(opt.action);
        }

        card.innerHTML = `
            <div>
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                    <span style="font-size: 20px; background: #d1fae5; color: #065f46; padding: 8px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">${opt.icon}</span>
                    <h4 style="font-size: 14px; font-weight: 700; color: #1f2937; margin: 0;">${opt.title}</h4>
                </div>
                <p style="font-size: 12px; color: #4b5563; margin: 0;">Módulo de gestión para ${opt.title.toLowerCase()}.</p>
            </div>
            <div style="margin-top: 16px; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #059669;">
                Abrir módulo &rarr;
            </div>
        `;
        gridDiv.appendChild(card);
    });

    wrapper.appendChild(gridDiv);
    contenedorApp.appendChild(wrapper);

    if (typeof window.actualizarBotonRegresar === 'function') {
        window.actualizarBotonRegresar('principal', nombreCortoUrl);
    }
};

window.actualizarBotonRegresar = function (modo, deptoKey = '', extraData = null) {
    const btnRegresar = document.getElementById('btn-regresar');
    if (!btnRegresar) return;

    const pathSegments = window.location.pathname.split('/').filter(Boolean);
    let basePath = '';
    if (window.location.hostname.includes('github.io') && pathSegments.length > 0) {
        basePath = `/${pathSegments[0]}`;
    }

    const nuevoBtn = btnRegresar.cloneNode(true);
    btnRegresar.parentNode.replaceChild(nuevoBtn, btnRegresar);

    if (modo === 'submodulo') {
        nuevoBtn.href = "#";
        nuevoBtn.title = "Regresar al menú del departamento";
        nuevoBtn.onclick = (e) => {
            e.preventDefault();
            if (typeof window.restaurarMenuDepto === 'function') {
                window.restaurarMenuDepto(deptoKey);
            } else {
                window.location.href = `main.html?depto=${deptoKey}`;
            }
        };
    } else if (modo === 'vista-interna') {
        nuevoBtn.href = "#";
        nuevoBtn.title = "Regresar al submódulo de asistencia";
        nuevoBtn.onclick = (e) => {
            e.preventDefault();
            if (typeof extraData === 'function') {
                extraData();
            } else if (window.RhAsisCasc && typeof window.RhAsisCasc.mostrarVistaAsistencia === 'function') {
                window.RhAsisCasc.mostrarVistaAsistencia();
            } else {
                window.location.href = `main.html?depto=${deptoKey}&seccion=asistencia`;
            }
        };
    } else {
        nuevoBtn.href = `${basePath}/index.html`;
        nuevoBtn.title = "Regresar al panel principal";
        nuevoBtn.onclick = null;
    }
};

function mostrarErrorDepto(mensaje) {
    const appElem = document.getElementById('app-container');
    if (appElem) appElem.innerHTML = `<div class="text-center py-20 font-bold text-red-500">${mensaje}</div>`;
}

function mostrarErrorConfig(nombreCorto, detalle) {
    const appElem = document.getElementById('app-container');
    if (appElem) {
        appElem.innerHTML = `
        <div class="text-center py-20 bg-white rounded-2xl border border-stone-200 shadow-sm">
            <h2 class="text-2xl font-bold text-red-500">Departamento no configurado</h2>
            <p class="text-xs text-stone-500 mt-2">No se pudo cargar correctamente para: <strong class="text-stone-800">"${nombreCorto}"</strong> (<code class="bg-stone-100 px-2 py-1 rounded text-stone-700">${detalle}</code>)</p>
            <a href="index.html" class="inline-block mt-6 px-6 py-2 bg-[#249444] text-white rounded-xl text-xs font-bold">Regresar al inicio</a>
        </div>
    `;
    }
}