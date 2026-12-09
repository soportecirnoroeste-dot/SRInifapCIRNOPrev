// js/cirnosis/ConfMenu/SisCMnuCore.js
(function () {
    let _menuItemsCache = [];
    let _modulosExpandidos = new Set();
    let _filtroActual = '';

    function obtenerEmpSesion_() {
        if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
            return window.SistemaGlobal.obtenerNumeroEmpleadoActual();
        }
        return String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || '').trim();
    }

    function obtenerClaveCacheMenu_() {
        if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
            return `menu_${window.SistemaGlobal.obtenerClaveCache_()}`;
        }
        const emp = obtenerEmpSesion_() || 'anon';
        const reg = String(sessionStorage.getItem('session_regId') || localStorage.getItem('session_regId') || 'sinreg').trim();
        return `menu_${emp}_${reg}`;
    }

    function obtenerClaveCacheModulosMenu_() {
        return `${obtenerClaveCacheMenu_()}_mods`;
    }

    function guardarCacheModulosMenu_(mods) {
        if (!Array.isArray(mods)) return;
        window.allModulosData = mods;
        if (window.datosSistema && typeof window.datosSistema === 'object') {
            window.datosSistema.departamentos = mods;
        }
        try {
            sessionStorage.setItem(obtenerClaveCacheModulosMenu_(), JSON.stringify(mods));
        } catch (_) { }
    }

    function leerCacheModulosMenu_() {
        if (Array.isArray(window.allModulosData) && window.allModulosData.length > 0) {
            return window.allModulosData;
        }
        try {
            const raw = sessionStorage.getItem(obtenerClaveCacheModulosMenu_());
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    window.allModulosData = parsed;
                    return parsed;
                }
            }
        } catch (_) { }
        return [];
    }

    function normalizarObjetoPermiso_(entrada) {
        if (!entrada || typeof entrada !== 'object') return null;
        const niv = Number(entrada.nivper ?? entrada.nivPer ?? 0) || 0;
        const ver = entrada.ver !== undefined ? Number(entrada.ver) === 1 : niv >= 1;
        return {
            ver,
            agregar: entrada.agregar !== undefined ? Number(entrada.agregar) === 1 : niv >= 2,
            editar: entrada.editar !== undefined ? Number(entrada.editar) === 1 : niv >= 3,
            eliminar: entrada.eliminar !== undefined ? Number(entrada.eliminar) === 1 : niv >= 4,
            esAdmin: entrada.esAdmin !== undefined ? Number(entrada.esAdmin) === 1 : niv >= 4,
            poderTotal: entrada.poderTotal !== undefined ? Number(entrada.poderTotal) === 1 : niv >= 5,
            nivper: niv
        };
    }

    function obtenerPermisoMenu_() {
        if (!window.AppPermisos || typeof window.AppPermisos.obtenerMapa !== 'function') {
            return { ver: 1, agregar: 1, editar: 1, eliminar: 1, esAdmin: 1, poderTotal: 1, nivper: 5 };
        }

        const mapa = window.AppPermisos.obtenerMapa();
        if (!mapa || typeof mapa !== 'object' || Object.keys(mapa).length === 0) {
            return { ver: 0, agregar: 0, editar: 0, eliminar: 0, esAdmin: 0, poderTotal: 0, nivper: 0 };
        }

        if (typeof window.AppPermisos.obtenerPermiso === 'function') {
            const directo = normalizarObjetoPermiso_(window.AppPermisos.obtenerPermiso('7', 'menu'));
            if (directo && directo.ver) return directo;

            const confDirecto = normalizarObjetoPermiso_(window.AppPermisos.obtenerPermiso('7', 'confmenu'));
            if (confDirecto && confDirecto.ver) return confDirecto;
        }

        const modSis = mapa['7'] || mapa['cirnosis'] || {};
        for (const [claveSub, valSub] of Object.entries(modSis)) {
            const c = String(claveSub || '').toLowerCase();
            if (c.includes('menu') || c.includes('mnu') || c.includes('conf')) {
                const permObj = normalizarObjetoPermiso_(valSub);
                if (permObj && permObj.ver) return permObj;
            }
        }

        const subs = Array.isArray(window.allSubModulosData) ? window.allSubModulosData : [];
        for (const sub of subs) {
            const idDep = String(sub.SRIModId ?? sub.ClaveDep ?? sub.claveDep ?? '').trim();
            if (idDep && idDep !== '7') continue;
            const nombreSub = String(sub.SRISubMDes ?? sub.SModNom ?? sub.nombre ?? '').toLowerCase();
            if (nombreSub.includes('menú') || nombreSub.includes('menu')) {
                const idSub = String(sub.SRISubMId ?? sub.SModClave ?? sub.id ?? '').trim();
                if (idSub && modSis[idSub]) {
                    const permObj = normalizarObjetoPermiso_(modSis[idSub]);
                    if (permObj) return permObj;
                }
            }
        }

        return { ver: 0, agregar: 0, editar: 0, eliminar: 0, esAdmin: 0, poderTotal: 0, nivper: 0 };
    }

    window.SisCMnuCore = {
        obtenerItemsCache() {
            return _menuItemsCache;
        },

        obtenerModulosCache() {
            return leerCacheModulosMenu_();
        },

        guardarModulosCache(mods) {
            guardarCacheModulosMenu_(mods);
        },

        setItemsCache(items) {
            _menuItemsCache = Array.isArray(items) ? items : [];
            window.allSubModulosData = _menuItemsCache;
            if (window.datosSistema && typeof window.datosSistema === 'object') {
                window.datosSistema.submodulos = _menuItemsCache;
            }
            try {
                sessionStorage.setItem(obtenerClaveCacheMenu_(), JSON.stringify(_menuItemsCache));
            } catch (_) { }
        },

        async cargarDatosMenu(forzarRecarga = false) {
            const modsActuales = leerCacheModulosMenu_();

            if (!forzarRecarga && Array.isArray(_menuItemsCache) && _menuItemsCache.length > 0 && modsActuales.length > 0) {
                return _menuItemsCache;
            }

            if (!forzarRecarga) {
                try {
                    const raw = sessionStorage.getItem(obtenerClaveCacheMenu_());
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        if (Array.isArray(parsed) && parsed.length > 0 && modsActuales.length > 0) {
                            _menuItemsCache = parsed;
                            window.allSubModulosData = _menuItemsCache;
                            return _menuItemsCache;
                        }
                    }
                } catch (_) { }
            }

            const baseSubs = Array.isArray(window.allSubModulosData) ? window.allSubModulosData : [];
            if (!forzarRecarga && baseSubs.length > 0 && modsActuales.length > 0) {
                this.setItemsCache(baseSubs);
                return _menuItemsCache;
            }

            if (window.API && typeof window.API.obtenerCatalogoGral === 'function') {
                try {
                    const noEmp = obtenerEmpSesion_();
                    const payload = {
                        estatus: 'TODOS',
                        ...(noEmp ? { empAutor: noEmp, noEmpleadoSesion: noEmp, usuario: noEmp } : {})
                    };
                    const resp = await window.API.obtenerCatalogoGral(payload);

                    if (resp && resp.success) {
                        if (Array.isArray(resp.departamentos) && resp.departamentos.length > 0) {
                            guardarCacheModulosMenu_(resp.departamentos);
                        } else if (modsActuales.length > 0) {
                            guardarCacheModulosMenu_(modsActuales);
                        }

                        const subs = Array.isArray(resp.submodulos) ? resp.submodulos : baseSubs;
                        this.setItemsCache(subs);
                        return _menuItemsCache;
                    }
                } catch (e) {
                    console.warn('Error al cargar configuración de menú:', e);
                }
            }

            this.setItemsCache(baseSubs);
            return _menuItemsCache;
        },

        toggleModulo(modId) {
            const id = String(modId || '').trim();
            if (!id) return;
            if (_modulosExpandidos.has(id)) {
                _modulosExpandidos.delete(id);
            } else {
                _modulosExpandidos.add(id);
            }
            this.pintarListado();
        },

        expandirModulo(modId) {
            const id = String(modId || '').trim();
            if (id) _modulosExpandidos.add(id);
        },

        filtrar(texto) {
            _filtroActual = String(texto || '');
            this.pintarListado();
        },

        async renderizarVista() {
            const contenedor = document.getElementById('app-container') || document.querySelector('main');
            if (!contenedor) return;

            const perm = obtenerPermisoMenu_();
            if (!perm.ver) {
                contenedor.innerHTML = `<div class="p-6 text-center text-stone-500 text-xs font-bold">No tienes permisos para acceder a la configuración del menú.</div>`;
                return;
            }

            contenedor.innerHTML = `
                <section class="w-full space-y-6 bg-white p-6 md:p-8 rounded-2xl soft-shadow border border-[#249444]/10 mb-8 animate-fade-in">
                    <div class="flex items-center gap-3 pb-4 border-b border-stone-100">
                        <div class="p-2.5 bg-[#f0fdf4] border border-[#c6f6d5] text-[#059669] rounded-xl flex items-center justify-center shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
                        </div>
                        <div>
                            <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">Configuración de Menú</h3>
                        </div>
                    </div>

                    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
                        <div>
                            <h4 class="font-bold text-stone-800 text-sm">Gestión de Menú</h4>
                        </div>
                        <div class="flex flex-wrap gap-2">
                            ${perm.agregar ? `
                                <button type="button" onclick="window.SisCMnuForm && SisCMnuForm.abrirNuevoModulo()"
                                    class="px-4 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer">
                                    <span>+ Nuevo Módulo</span>
                                </button>
                            ` : ''}
                            <button type="button" onclick="window.SisCMnuCore && SisCMnuCore.refrescar()"
                                class="px-4 py-2 bg-stone-200 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-300 transition flex items-center gap-2 cursor-pointer">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
                                Actualizar Datos
                            </button>
                        </div>
                    </div>

                    <div id="contenedor-formulario-menu" class="hidden"></div>

                    <div class="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-sm">
                        <div class="p-4 border-b border-stone-100 flex flex-wrap justify-between items-center gap-4 bg-white">
                            <div class="font-bold text-xs text-stone-700 uppercase tracking-wider">Estructura de Módulos y Submódulos</div>
                            <div class="relative">
                                <input type="text" id="buscador-conf-menu" oninput="window.SisCMnuCore && SisCMnuCore.filtrar(this.value)"
                                    placeholder="Buscar departamento o submódulo..."
                                    class="w-64 sm:w-72 px-3.5 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs outline-none focus:ring-2 focus:ring-[#249444] text-stone-700 transition-all shadow-xs">
                            </div>
                        </div>

                        <div class="overflow-x-auto">
                            <table class="w-full text-xs text-left border-collapse">
                                <thead class="bg-stone-100 text-stone-700 text-[11px] font-bold uppercase border-b border-stone-200">
                                    <tr>
                                        <th class="py-3 px-4">DEPARTAMENTO / SUBMÓDULO</th>
                                        <th class="py-3 px-3 text-center w-24">CLAVE</th>
                                        <th class="py-3 px-3 text-center w-28">ESTATUS</th>
                                        <th class="py-3 px-4 text-right w-40">ACCIONES</th>
                                    </tr>
                                </thead>
                                <tbody id="tabla-conf-menu-body" class="divide-y divide-stone-100">
                                    <tr><td colspan="4" class="p-6 text-center text-stone-400 italic">SINCRONIZANDO DATOS...</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>
            `;

            await this.cargarDatosMenu(false);
            this.pintarListado(perm);
        },

        pintarListado(perm = obtenerPermisoMenu_()) {
            const tbody = document.getElementById('tabla-conf-menu-body');
            if (!tbody) return;

            const grupos = window.SisCMnuCasc
                ? window.SisCMnuCasc.agruparPorModulo(_filtroActual)
                : [];

            if (grupos.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-stone-400 italic">No hay módulos configurados.</td></tr>`;
                return;
            }

            const iconoFallback = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`;
            let filasHtml = '';

            grupos.forEach((mod) => {
                const expandido = _modulosExpandidos.has(mod.SRIModId) || _filtroActual.trim() !== '';
                const esBajaMod = mod.SRIModSts === 'BAJA';

                filasHtml += `
                    <tr class="bg-amber-50/40 hover:bg-amber-50/80 transition">
                        <td class="py-3 px-4">
                            <button type="button" onclick="window.SisCMnuCore && SisCMnuCore.toggleModulo('${mod.SRIModId}')"
                                class="flex items-center gap-2.5 text-left font-extrabold text-amber-800 uppercase text-[11px] tracking-wide cursor-pointer w-full">
                                <span class="text-amber-700 font-mono text-xs">${expandido ? '▾' : '▸'}</span>
                                <span class="w-6 h-6 rounded-md bg-white border border-amber-200/80 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-3.5 [&>svg]:h-3.5">
                                    ${mod.SRIModIcon || iconoFallback}
                                </span>
                                <span>DEPARTAMENTO: ${mod.SRIModNom}</span>
                                <span class="text-[10px] font-semibold text-stone-400 normal-case">(${mod.submodulos.length})</span>
                            </button>
                        </td>
                        <td class="py-3 px-3 text-center font-mono text-[11px] text-stone-500">${mod.SRIModId}</td>
                        <td class="py-3 px-3 text-center">
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${esBajaMod ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                ${mod.SRIModSts}
                            </span>
                        </td>
                        <td class="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            ${perm.editar ? `
                                <button type="button" onclick="window.SisCMnuForm && SisCMnuForm.editarModulo('${mod.SRIModId}')"
                                    class="px-2.5 py-1 bg-white border border-stone-200 hover:border-[#249444] text-stone-700 hover:text-[#249444] rounded-lg text-[11px] font-bold transition cursor-pointer">
                                    Editar
                                </button>
                            ` : ''}
                            ${perm.agregar ? `
                                <button type="button" onclick="window.SisCMnuForm && SisCMnuForm.abrirNuevoSubmodulo('${mod.SRIModId}')"
                                    class="px-2.5 py-1 bg-emerald-50 text-[#249444] hover:bg-[#249444] hover:text-white rounded-lg text-[11px] font-bold transition cursor-pointer">
                                    + Sub
                                </button>
                            ` : ''}
                        </td>
                    </tr>
                `;

                if (expandido) {
                    if (mod.submodulos.length === 0) {
                        filasHtml += `
                            <tr class="bg-white">
                                <td colspan="4" class="py-3 pl-10 pr-4 text-[11px] italic text-stone-400">
                                    └ Sin submódulos registrados para este departamento.
                                </td>
                            </tr>
                        `;
                    } else {
                        mod.submodulos.forEach((sub) => {
                            const esBajaSub = sub.SRISubMSts === 'BAJA';
                            filasHtml += `
                                <tr class="bg-white hover:bg-stone-50 transition">
                                    <td class="py-2.5 pl-10 pr-4">
                                        <div class="flex items-center gap-2 text-stone-700 font-semibold uppercase text-[11px]">
                                            <span class="text-stone-400 font-mono">└</span>
                                            <span class="w-5 h-5 rounded bg-emerald-50 border border-emerald-200/70 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-3 [&>svg]:h-3">
                                                ${sub.SRISubMIco || iconoFallback}
                                            </span>
                                            <span>${sub.SRISubMDes}</span>
                                        </div>
                                    </td>
                                    <td class="py-2.5 px-3 text-center font-mono text-[11px] text-stone-500">${sub.SRISubMId}</td>
                                    <td class="py-2.5 px-3 text-center">
                                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${esBajaSub ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">
                                            ${sub.SRISubMSts}
                                        </span>
                                    </td>
                                    <td class="py-2.5 px-4 text-right whitespace-nowrap">
                                        ${perm.editar ? `
                                            <button type="button" onclick="window.SisCMnuForm && SisCMnuForm.editarSubmodulo('${mod.SRIModId}', '${sub.SRISubMId}')"
                                                class="px-2.5 py-1 bg-emerald-50 text-[#249444] hover:bg-[#249444] hover:text-white rounded-lg text-[11px] font-bold transition cursor-pointer">
                                                Editar
                                            </button>
                                        ` : '<span class="text-stone-400 text-[11px]">—</span>'}
                                    </td>
                                </tr>
                            `;
                        });
                    }
                }
            });

            tbody.innerHTML = filasHtml;
        },

        async refrescar() {
            await this.cargarDatosMenu(true);
            this.pintarListado();
        }
    };

    window.cargarConfMenuSis = function () {
        return window.SisCMnuCore.renderizarVista();
    };
})();