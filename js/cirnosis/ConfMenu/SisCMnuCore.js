// js/cirnosis/ConfMenu/SisCMnuCore.js
(function () {
    let _menuItemsCache = [];

    function obtenerClaveCacheMenu_() {
        if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerClaveCache_ === 'function') {
            return `menu_${window.SistemaGlobal.obtenerClaveCache_()}`;
        }
        const emp = String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || 'anon').trim();
        const reg = String(sessionStorage.getItem('session_regId') || localStorage.getItem('session_regId') || 'sinreg').trim();
        return `menu_${emp}_${reg}`;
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

        setItemsCache(items) {
            _menuItemsCache = Array.isArray(items) ? items : [];
            try {
                sessionStorage.setItem(obtenerClaveCacheMenu_(), JSON.stringify(_menuItemsCache));
            } catch (_) {}
        },

        async cargarDatosMenu(forzarRecarga = false) {
            if (!forzarRecarga && _menuItemsCache.length > 0) {
                return _menuItemsCache;
            }

            if (!forzarRecarga) {
                try {
                    const raw = sessionStorage.getItem(obtenerClaveCacheMenu_());
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            _menuItemsCache = parsed;
                            return _menuItemsCache;
                        }
                    }
                } catch (_) {}
            }

            const baseSubs = Array.isArray(window.allSubModulosData) ? window.allSubModulosData : [];
            if (baseSubs.length > 0 && typeof window.callAppsScript !== 'function') {
                this.setItemsCache(baseSubs);
                return _menuItemsCache;
            }

            if (typeof window.callAppsScript === 'function') {
                try {
                    const resp = await window.callAppsScript('obtenerDatosSistema', {});
                    const subs = resp?.submodulos || baseSubs || [];
                    this.setItemsCache(subs);
                    return _menuItemsCache;
                } catch (e) {
                    console.warn('Error al cargar configuración de menú:', e);
                }
            }

            this.setItemsCache(baseSubs);
            return _menuItemsCache;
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
                <section class="bg-white rounded-2xl p-6 md:p-8 soft-shadow border border-[#249444]/10 mb-8 animate-fade-in space-y-6">
                    <div class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-stone-100">
                        <div>
                            <h3 class="font-black text-stone-800 text-lg uppercase tracking-wide">CONFIGURACIÓN DE MENÚ</h3>
                            <p class="text-xs text-stone-500">Administración de módulos y submódulos del sistema</p>
                        </div>
                        <div class="flex items-center gap-2">
                            ${perm.agregar ? `<button type="button" onclick="window.SisCMnuForm && SisCMnuForm.abrirNuevo()" class="px-4 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white rounded-xl text-xs font-bold transition cursor-pointer">+ Nuevo elemento</button>` : ''}
                            <button type="button" onclick="window.SisCMnuCore && SisCMnuCore.refrescar()" class="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition cursor-pointer">Actualizar</button>
                        </div>
                    </div>

                    <div id="contenedor-formulario-menu" class="hidden"></div>

                    <div class="overflow-x-auto rounded-xl border border-stone-200">
                        <table class="w-full text-xs text-left border-collapse">
                            <thead class="bg-stone-100 text-stone-700 font-bold border-b border-stone-200">
                                <tr>
                                    <th class="p-3">DEPTO</th>
                                    <th class="p-3">ID SUBMÓDULO</th>
                                    <th class="p-3">NOMBRE</th>
                                    <th class="p-3 text-center">ACCIONES</th>
                                </tr>
                            </thead>
                            <tbody id="tabla-conf-menu-body" class="divide-y divide-stone-100">
                                <tr><td colspan="4" class="p-6 text-center text-stone-400 italic">Cargando elementos del menú...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </section>
            `;

            const items = await this.cargarDatosMenu(false);
            this.pintarTabla(items, perm);
        },

        pintarTabla(items, perm = obtenerPermisoMenu_()) {
            const tbody = document.getElementById('tabla-conf-menu-body');
            if (!tbody) return;

            if (!Array.isArray(items) || items.length === 0) {
                tbody.innerHTML = `<tr><td colspan="4" class="p-6 text-center text-stone-400 italic">No hay elementos configurados.</td></tr>`;
                return;
            }

            tbody.innerHTML = items.map((item, idx) => {
                const depto = String(item.SRIModId ?? item.ClaveDep ?? item.claveDep ?? '').trim();
                const idSub = String(item.SRISubMId ?? item.SModClave ?? item.id ?? '').trim();
                const nombre = String(item.SRISubMDes ?? item.SModNom ?? item.SRIModNom ?? item.nombre ?? 'Submódulo').trim();

                return `
                    <tr class="hover:bg-stone-50 transition">
                        <td class="p-3 font-mono text-stone-600">${depto}</td>
                        <td class="p-3 font-mono text-stone-600">${idSub}</td>
                        <td class="p-3 font-semibold text-stone-800">${nombre}</td>
                        <td class="p-3 text-center">
                            ${perm.editar ? `<button type="button" onclick="window.SisCMnuForm && SisCMnuForm.editar(${idx})" class="px-3 py-1 bg-emerald-50 text-[#249444] hover:bg-[#249444] hover:text-white rounded-lg text-[11px] font-bold transition cursor-pointer">Editar</button>` : '<span class="text-stone-400 text-[11px]">Solo lectura</span>'}
                        </td>
                    </tr>
                `;
            }).join('');
        },

        async refrescar() {
            await this.cargarDatosMenu(true);
            this.pintarTabla(_menuItemsCache);
        }
    };

    window.cargarConfMenuSis = function () {
        return window.SisCMnuCore.renderizarVista();
    };
})();