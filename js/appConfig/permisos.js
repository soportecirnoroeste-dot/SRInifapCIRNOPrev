// ==========================================
// GOBERNANZA GLOBAL DE PERMISOS (appConfig)
// ==========================================
window.AppPermisos = (function () {
    const STORAGE_KEY = 'sri_permisos_usuario';
    let mapaActual = null;

    function normalizar(raw) {
        if (!raw) {
            return { ver: 0, agregar: 0, editar: 0, eliminar: 0, esAdmin: 0, poderTotal: 0, nivper: 0 };
        }
        if (typeof raw === 'object') {
            const niv = Number(raw.nivper !== undefined ? raw.nivper : (raw.nivPer || 0)) || 0;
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

    function cargarDesdeStorage() {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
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
                sessionStorage.setItem(STORAGE_KEY, JSON.stringify(mapaActual));
                localStorage.setItem(STORAGE_KEY, JSON.stringify(mapaActual));
            } catch (e) { }
        },

        limpiar() {
            mapaActual = {};
            window.permisosUsuario = {};
            try {
                sessionStorage.removeItem(STORAGE_KEY);
                localStorage.removeItem(STORAGE_KEY);
            } catch (e) { }
        },

        obtenerMapa() {
            if (mapaActual) return mapaActual;
            mapaActual = window.permisosUsuario || cargarDesdeStorage();
            return mapaActual || {};
        },

        obtenerPermiso(claveDep, claveSubMod) {
            const mapa = this.obtenerMapa();
            const dep = String(claveDep || '').trim();
            const sub = String(claveSubMod || '').trim();
            const entrada = (mapa[dep] && mapa[dep][sub]) || mapa[sub] || null;
            return normalizar(entrada);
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

                const idSub = String(sub.SModClave ?? sub.sModClave ?? sub.SRISubMId ?? sub.id ?? '').trim();
                return this.puedeVerSubmodulo(depObjetivo || depItem, idSub);
            });
        },

        puedeVerModulo(claveDep, submodulos) {
            return this.filtrarSubmodulos(submodulos, claveDep).length > 0;
        }
    };
})();