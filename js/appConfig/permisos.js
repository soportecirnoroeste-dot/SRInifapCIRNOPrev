// ==========================================
// GOBERNANZA GLOBAL DE PERMISOS (appConfig)
// ==========================================
window.AppPermisos = (function () {
    const STORAGE_KEY = 'sri_permisos_usuario';
    let mapaActual = null;

    function storageNs_() {
        return window.SriAislamiento || null;
    }

    function normalizar(raw) {
        if (!raw) {
            return { ver: 0, agregar: 0, editar: 0, eliminar: 0, esAdmin: 0, poderTotal: 0, nivper: 0 };
        }
        if (typeof raw === 'object') {
            const niv = Number(raw.nivper !== undefined ? raw.nivper : (raw.nivPer || raw.nivel || 0)) || 0;
            const ver = raw.ver !== undefined ? Number(raw.ver) : (niv >= 1 ? 1 : 0);
            return {
                ver,
                agregar: raw.agregar !== undefined ? Number(raw.agregar) : (niv >= 2 ? 1 : 0),
                editar: raw.editar !== undefined ? Number(raw.editar) : (niv >= 3 ? 1 : 0),
                eliminar: raw.eliminar !== undefined ? Number(raw.eliminar) : (niv >= 4 ? 1 : 0),
                esAdmin: raw.esAdmin !== undefined ? Number(raw.esAdmin) : (niv >= 4 ? 1 : 0),
                poderTotal: raw.poderTotal !== undefined ? Number(raw.poderTotal) : (niv >= 5 ? 1 : 0),
                nivper: niv
            };
        }
        const n = Number(raw) || 0;
        return {
            ver: n >= 1 ? 1 : 0,
            agregar: n >= 2 ? 1 : 0,
            editar: n >= 3 ? 1 : 0,
            eliminar: n >= 4 ? 1 : 0,
            esAdmin: n >= 4 ? 1 : 0,
            poderTotal: n >= 5 ? 1 : 0,
            nivper: n
        };
    }

    function tieneNivelCincoEnMapa_(mapa, entrada) {
        const normEntrada = normalizar(entrada);
        if (normEntrada.poderTotal === 1 || normEntrada.nivper >= 5) return true;

        if (!mapa || typeof mapa !== 'object') return false;
        for (const kDep of Object.keys(mapa)) {
            const valDep = mapa[kDep];
            const normDep = normalizar(valDep);
            if (normDep.poderTotal === 1 || normDep.nivper >= 5) return true;

            if (valDep && typeof valDep === 'object') {
                for (const kSub of Object.keys(valDep)) {
                    const normSub = normalizar(valDep[kSub]);
                    if (normSub.poderTotal === 1 || normSub.nivper >= 5) return true;
                }
            }
        }
        return false;
    }

    function cargarDesdeStorage() {
        try {
            const A = storageNs_();
            const raw = A
                ? A.getItem(STORAGE_KEY, { allowLegacyFallback: false })
                : sessionStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    return {
        guardar(mapaPermisos) {
            mapaActual = (mapaPermisos && typeof mapaPermisos === 'object' && !Array.isArray(mapaPermisos)) ? mapaPermisos : {};
            window.permisosUsuario = mapaActual;
            try {
                const A = storageNs_();
                const json = JSON.stringify(mapaActual);
                if (A) {
                    A.setItem(STORAGE_KEY, json);
                } else {
                    sessionStorage.setItem(STORAGE_KEY, json);
                }
            } catch (e) { }
        },

        limpiar() {
            mapaActual = {};
            window.permisosUsuario = {};
            try {
                const A = storageNs_();
                if (A) {
                    A.removeItem(STORAGE_KEY, { removeLegacy: false });
                } else {
                    sessionStorage.removeItem(STORAGE_KEY);
                }
            } catch (e) { }
        },

        obtenerMapa() {
            if (mapaActual) return mapaActual;
            mapaActual = window.permisosUsuario || cargarDesdeStorage();
            return mapaActual || {};
        },

        esAdminNivelCinco() {
            const mapa = this.obtenerMapa();
            return tieneNivelCincoEnMapa_(mapa, null);
        },

        obtenerPermiso(claveDep, claveSubMod) {
            const mapa = this.obtenerMapa();
            const dep = String(claveDep || '').trim();
            const sub = String(claveSubMod || '').trim();

            const depObj =
                mapa[dep] ||
                mapa[dep.toUpperCase()] ||
                mapa[dep.toLowerCase()] ||
                null;

            const entrada =
                (depObj && (depObj[sub] ?? depObj[Number(sub)] ?? depObj[String(sub)])) ||
                mapa[sub] ||
                depObj ||
                null;

            const base = normalizar(entrada);
            if (tieneNivelCincoEnMapa_(mapa, entrada)) {
                return {
                    ...base,
                    ver: 1,
                    agregar: 1,
                    editar: 1,
                    eliminar: 1,
                    esAdmin: 1,
                    poderTotal: 1,
                    nivper: Math.max(base.nivper, 5)
                };
            }
            return base;
        },

        puedeVerSubmodulo(claveDep, claveSubMod) {
            return this.obtenerPermiso(claveDep, claveSubMod).ver === 1;
        },

        filtrarSubmodulos(submodulos, claveDep) {
            if (!Array.isArray(submodulos)) return [];
            const depObjetivo = String(claveDep || '').trim();

            return submodulos.filter(sub => {
                const depItem = String(sub.ClaveDep ?? sub.claveDep ?? sub.SRIModId ?? '').trim();
                if (depObjetivo && depItem !== depObjetivo) return false;

                if (this.esAdminNivelCinco()) return true;

                const idSub = String(sub.SModClave ?? sub.sModClave ?? sub.SRISubMId ?? sub.id ?? '').trim();
                return this.puedeVerSubmodulo(depObjetivo || depItem, idSub);
            });
        },

        puedeVerModulo(claveDep, submodulos) {
            if (this.esAdminNivelCinco()) return true;
            return this.filtrarSubmodulos(submodulos, claveDep).length > 0;
        }
    };
})();
