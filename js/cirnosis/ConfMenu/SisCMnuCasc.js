// js/cirnosis/ConfMenu/SisCMnuCasc.js
(function () {
    window.SisCMnuCasc = {
        normalizarClave(val) {
            return String(val ?? '').trim();
        },

        obtenerDepartamentos() {
            const fuentes = [
                window.allModulosData,
                window.datosSistema && window.datosSistema.departamentos,
                window.SistemaGlobal && window.SistemaGlobal.datos && window.SistemaGlobal.datos.departamentos
            ];
            for (const lista of fuentes) {
                if (Array.isArray(lista) && lista.length > 0) return lista;
            }
            return [];
        },

        obtenerSubmodulos() {
            const fuentes = [
                window.SisCMnuCore && typeof window.SisCMnuCore.obtenerItemsCache === 'function'
                    ? window.SisCMnuCore.obtenerItemsCache()
                    : null,
                window.allSubModulosData,
                window.datosSistema && window.datosSistema.submodulos
            ];
            for (const lista of fuentes) {
                if (Array.isArray(lista) && lista.length > 0) return lista;
            }
            return [];
        },

        agruparPorModulo(filtroTexto = '') {
            const q = String(filtroTexto || '').toLowerCase().trim();
            const modulos = this.obtenerDepartamentos();
            const submodulos = this.obtenerSubmodulos();

            const mapa = new Map();

            modulos.forEach((m) => {
                const modId = String(m.SRIModId ?? m.claveDep ?? m.id ?? '').trim();
                if (!modId) return;
                mapa.set(modId, {
                    SRIModId: modId,
                    SRIModNom: String(m.SRIModNom ?? m.nombre ?? `Módulo ${modId}`).trim(),
                    SRIModNomC: String(m.SRIModNomC ?? m.nomCorDep ?? '').trim(),
                    SRIModIcon: String(m.SRIModIcon ?? m.icono ?? '').trim(),
                    SRIModSts: String(m.SRIModSts ?? 'ACTIVO').trim().toUpperCase(),
                    submodulos: []
                });
            });

            submodulos.forEach((s) => {
                const modId = String(s.SRIModId ?? s.ClaveDep ?? s.claveDep ?? '').trim();
                if (!modId) return;
                if (!mapa.has(modId)) {
                    mapa.set(modId, {
                        SRIModId: modId,
                        SRIModNom: String(s.SRIModNom ?? `Módulo ${modId}`).trim(),
                        SRIModNomC: String(s.SRIModNomC ?? '').trim(),
                        SRIModIcon: '',
                        SRIModSts: 'ACTIVO',
                        submodulos: []
                    });
                }
                mapa.get(modId).submodulos.push({
                    SRIModId: modId,
                    SRISubMId: String(s.SRISubMId ?? s.SModClave ?? s.id ?? '').trim(),
                    SRISubMDes: String(s.SRISubMDes ?? s.SModNom ?? s.nombre ?? 'Submódulo').trim(),
                    SRISubMIco: String(s.SRISubMIco ?? s.SModIcon ?? s.icono ?? '').trim(),
                    SRISubMSts: String(s.SRISubMSts ?? 'ACTIVO').trim().toUpperCase()
                });
            });

            const resultado = Array.from(mapa.values()).sort((a, b) => Number(a.SRIModId) - Number(b.SRIModId));
            resultado.forEach((g) => {
                g.submodulos.sort((a, b) => Number(a.SRISubMId) - Number(b.SRISubMId));
            });

            if (!q) return resultado;

            return resultado
                .map((g) => {
                    const coincideMod =
                        g.SRIModNom.toLowerCase().includes(q) ||
                        g.SRIModNomC.toLowerCase().includes(q) ||
                        g.SRIModId.includes(q);
                    if (coincideMod) return g;

                    const subsFiltrados = g.submodulos.filter(
                        (s) => s.SRISubMDes.toLowerCase().includes(q) || s.SRISubMId.includes(q)
                    );
                    if (subsFiltrados.length > 0) {
                        return { ...g, submodulos: subsFiltrados };
                    }
                    return null;
                })
                .filter(Boolean);
        },

        sugerirSiguienteSubId(modId) {
            const subs = this.obtenerSubmodulos().filter(
                (s) => String(s.SRIModId ?? s.ClaveDep ?? '').trim() === String(modId).trim()
            );
            const maxId = subs.reduce((max, s) => {
                const n = parseInt(s.SRISubMId ?? s.SModClave ?? 0, 10) || 0;
                return n > max ? n : max;
            }, 0);
            return String(maxId + 1);
        },

        sugerirSiguienteModId() {
            const mods = this.obtenerDepartamentos();
            const maxId = mods.reduce((max, m) => {
                const n = parseInt(m.SRIModId ?? m.claveDep ?? 0, 10) || 0;
                return n > max ? n : max;
            }, 0);
            return String(maxId + 1);
        },

        poblarSelectDepartamentos(selectId = 'select-menu-depto', valorSeleccionado = '') {
            const sel = document.getElementById(selectId);
            if (!sel) return;

            const deps = this.obtenerDepartamentos();
            const opcionesHtml = deps
                .map((d) => {
                    const idDep = String(d.SRIModId ?? d.claveDep ?? d.id ?? '').trim();
                    const claveCorta = String(d.SRIModNomC ?? d.nomCorDep ?? '').trim();
                    const nombre = String(d.SRIModNom ?? d.nombre ?? claveCorta ?? idDep).trim();
                    return `<option value="${idDep}">${idDep} - ${nombre}${claveCorta ? ` (${claveCorta})` : ''}</option>`;
                })
                .join('');

            sel.innerHTML = `<option value="" disabled selected>Seleccione un módulo...</option>${opcionesHtml}`;
            if (valorSeleccionado) {
                sel.value = String(valorSeleccionado).trim();
            }
        }
    };
})();