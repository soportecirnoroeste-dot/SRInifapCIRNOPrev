// js/cirnosis/ConfMenu/SisCMnuForm.js
(function () {
    const SVG_POR_DEFECTO = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`;

    function obtenerEmpAutor_() {
        if (window.SistemaGlobal && typeof window.SistemaGlobal.obtenerNumeroEmpleadoActual === 'function') {
            return window.SistemaGlobal.obtenerNumeroEmpleadoActual();
        }
        return String(sessionStorage.getItem('session_noEmp') || localStorage.getItem('session_noEmp') || '').trim();
    }

    function escapeAttr_(valor) {
        return String(valor ?? '')
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function notificar_(mensaje) {
        if (typeof window.mostrarAlertaSistema === 'function') {
            window.mostrarAlertaSistema(mensaje);
        }
    }

    window.SisCMnuForm = {
        abrirNuevoModulo() {
            const sugerido = window.SisCMnuCasc && typeof window.SisCMnuCasc.sugerirSiguienteModId === 'function'
                ? window.SisCMnuCasc.sugerirSiguienteModId()
                : '';

            this.renderizarFormularioModulo({
                SRIModId: sugerido,
                SRIModNom: '',
                SRIModNomC: '',
                SRIModIcon: '',
                SRIModSts: 'ACTIVO'
            }, false);
        },

        editarModulo(modId) {
            const mods = window.SisCMnuCasc && typeof window.SisCMnuCasc.obtenerDepartamentos === 'function'
                ? window.SisCMnuCasc.obtenerDepartamentos()
                : [];
            const encontrado = mods.find(
                (m) => String(m.SRIModId ?? m.claveDep ?? m.id ?? '').trim() === String(modId).trim()
            );
            if (!encontrado) return;

            this.renderizarFormularioModulo({
                SRIModId: String(encontrado.SRIModId ?? encontrado.claveDep ?? encontrado.id ?? '').trim(),
                SRIModNom: String(encontrado.SRIModNom ?? encontrado.nombre ?? '').trim(),
                SRIModNomC: String(encontrado.SRIModNomC ?? encontrado.nomCorDep ?? '').trim(),
                SRIModIcon: String(encontrado.SRIModIcon ?? encontrado.icono ?? '').trim(),
                SRIModSts: String(encontrado.SRIModSts ?? 'ACTIVO').trim().toUpperCase()
            }, true);
        },

        abrirNuevoSubmodulo(modId = '') {
            const modLimpio = String(modId || '').trim();
            const subSugerido = (modLimpio && window.SisCMnuCasc && typeof window.SisCMnuCasc.sugerirSiguienteSubId === 'function')
                ? window.SisCMnuCasc.sugerirSiguienteSubId(modLimpio)
                : '';

            this.renderizarFormularioSubmodulo({
                SRIModId: modLimpio,
                SRISubMId: subSugerido,
                SRISubMDes: '',
                SRISubMIco: '',
                SRISubMSts: 'ACTIVO'
            }, false);
        },

        editarSubmodulo(modId, subId) {
            const subs = window.SisCMnuCasc && typeof window.SisCMnuCasc.obtenerSubmodulos === 'function'
                ? window.SisCMnuCasc.obtenerSubmodulos()
                : [];
            const encontrado = subs.find(
                (s) => String(s.SRIModId ?? s.ClaveDep ?? s.claveDep ?? '').trim() === String(modId).trim() &&
                    String(s.SRISubMId ?? s.SModClave ?? s.id ?? '').trim() === String(subId).trim()
            );
            if (!encontrado) return;

            this.renderizarFormularioSubmodulo({
                SRIModId: String(encontrado.SRIModId ?? encontrado.ClaveDep ?? encontrado.claveDep ?? '').trim(),
                SRISubMId: String(encontrado.SRISubMId ?? encontrado.SModClave ?? encontrado.id ?? '').trim(),
                SRISubMDes: String(encontrado.SRISubMDes ?? encontrado.SModNom ?? encontrado.nombre ?? '').trim(),
                SRISubMIco: String(encontrado.SRISubMIco ?? encontrado.SModIcon ?? encontrado.icono ?? '').trim(),
                SRISubMSts: String(encontrado.SRISubMSts ?? 'ACTIVO').trim().toUpperCase()
            }, true);
        },

        cerrar() {
            const cont = document.getElementById('contenedor-formulario-menu');
            if (cont) {
                cont.innerHTML = '';
                cont.classList.add('hidden');
            }
        },

        actualizarPreviewIcono(valorSvg) {
            const box = document.getElementById('preview-icono-menu');
            if (!box) return;
            const limpio = String(valorSvg || '').trim();
            box.innerHTML = limpio || SVG_POR_DEFECTO;
        },

        alCambiarModuloEnForm(modId) {
            const inputSubId = document.getElementById('input-SRISubMId');
            if (!inputSubId || inputSubId.readOnly) return;
            if (window.SisCMnuCasc && typeof window.SisCMnuCasc.sugerirSiguienteSubId === 'function') {
                inputSubId.value = window.SisCMnuCasc.sugerirSiguienteSubId(modId);
            }
        },

        renderizarFormularioModulo(item, esEdicion) {
            const cont = document.getElementById('contenedor-formulario-menu');
            if (!cont) return;

            cont.className = 'bg-stone-50 p-5 rounded-2xl border border-stone-200 space-y-4 animate-fade-in';
            cont.innerHTML = `
                <div class="flex items-center justify-between pb-2 border-b border-stone-200/80">
                    <h4 class="font-extrabold text-stone-800 text-xs uppercase tracking-wider">
                        ${esEdicion ? `Editar Módulo #${escapeAttr_(item.SRIModId)}` : 'Nuevo Módulo (Departamento)'}
                    </h4>
                    <button type="button" onclick="window.SisCMnuForm.cerrar()" class="text-stone-400 hover:text-stone-700 font-bold text-base cursor-pointer">&times;</button>
                </div>

                <form onsubmit="window.SisCMnuForm.guardarModulo(event)" class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">ID Módulo (SRIModId)</label>
                        <input type="number" name="SRIModId" value="${escapeAttr_(item.SRIModId)}" ${esEdicion ? 'readonly' : 'required'}
                            class="w-full p-2.5 border border-stone-300 rounded-xl ${esEdicion ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : 'bg-white'}">
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Nombre del Módulo</label>
                        <input type="text" name="SRIModNom" value="${escapeAttr_(item.SRIModNom)}" required
                            class="w-full p-2.5 border border-stone-300 rounded-xl bg-white">
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Clave Corta (SRIModNomC)</label>
                        <input type="text" name="SRIModNomC" value="${escapeAttr_(item.SRIModNomC)}" placeholder="ej. CIRNOSIS" required
                            class="w-full p-2.5 border border-stone-300 rounded-xl bg-white uppercase">
                    </div>
                    <div class="md:col-span-2">
                        <label class="block font-bold text-stone-700 mb-1">Ícono SVG (SRIModIcon)</label>
                        <div class="flex items-center gap-2">
                            <input type="text" name="SRIModIcon" value="${escapeAttr_(item.SRIModIcon)}"
                                oninput="window.SisCMnuForm.actualizarPreviewIcono(this.value)"
                                placeholder="<svg ...>...</svg>"
                                class="w-full p-2.5 border border-stone-300 rounded-xl bg-white font-mono text-[11px]">
                            <div id="preview-icono-menu" class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5">
                                ${item.SRIModIcon || SVG_POR_DEFECTO}
                            </div>
                        </div>
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Estatus</label>
                        <select name="SRIModSts" class="w-full p-2.5 border border-stone-300 rounded-xl bg-white">
                            <option value="ACTIVO" ${item.SRIModSts !== 'BAJA' ? 'selected' : ''}>ACTIVO</option>
                            <option value="BAJA" ${item.SRIModSts === 'BAJA' ? 'selected' : ''}>BAJA</option>
                        </select>
                    </div>

                    <div class="md:col-span-3 flex justify-end gap-2 pt-2">
                        <button type="button" onclick="window.SisCMnuForm.cerrar()" class="px-4 py-2 bg-stone-200 text-stone-700 font-bold rounded-xl cursor-pointer">Cancelar</button>
                        <button type="submit" class="px-5 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white font-bold rounded-xl cursor-pointer">Guardar Módulo</button>
                    </div>
                </form>
            `;
            cont.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        },

        renderizarFormularioSubmodulo(item, esEdicion) {
            const cont = document.getElementById('contenedor-formulario-menu');
            if (!cont) return;

            const bloquearModulo = esEdicion || Boolean(item.SRIModId);
            const bloquearIdSub = true;
            const bloquearEstatus = !esEdicion;

            cont.className = 'bg-stone-50 p-5 rounded-2xl border border-stone-200 space-y-4 animate-fade-in';
            cont.innerHTML = `
                <div class="flex items-center justify-between pb-2 border-b border-stone-200/80">
                    <h4 class="font-extrabold text-stone-800 text-xs uppercase tracking-wider">
                        ${esEdicion ? `Editar Submódulo #${escapeAttr_(item.SRISubMId)}` : 'Nuevo Submódulo'}
                    </h4>
                    <button type="button" onclick="window.SisCMnuForm.cerrar()" class="text-stone-400 hover:text-stone-700 font-bold text-base cursor-pointer">&times;</button>
                </div>

                <form onsubmit="window.SisCMnuForm.guardarSubmodulo(event)" class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Módulo Padre</label>
                        <select id="select-menu-depto" name="SRIModId" ${bloquearModulo ? 'disabled' : 'required'}
                            onchange="window.SisCMnuForm.alCambiarModuloEnForm(this.value)"
                            class="w-full p-2.5 border border-stone-300 rounded-xl ${bloquearModulo ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : 'bg-white'}"></select>
                        ${bloquearModulo ? `<input type="hidden" name="SRIModIdHidden" value="${escapeAttr_(item.SRIModId)}">` : ''}
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">ID Submódulo (SRISubMId)</label>
                        <input type="number" id="input-SRISubMId" name="SRISubMId" value="${escapeAttr_(item.SRISubMId)}" ${bloquearIdSub ? 'readonly' : 'required'}
                            class="w-full p-2.5 border border-stone-300 rounded-xl ${bloquearIdSub ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : 'bg-white'}">
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Estatus</label>
                        <select name="SRISubMSts" ${bloquearEstatus ? 'disabled' : ''}
                            class="w-full p-2.5 border border-stone-300 rounded-xl ${bloquearEstatus ? 'bg-stone-100 text-stone-500 cursor-not-allowed' : 'bg-white'}">
                            <option value="ACTIVO" ${item.SRISubMSts !== 'BAJA' ? 'selected' : ''}>ACTIVO</option>
                            <option value="BAJA" ${item.SRISubMSts === 'BAJA' ? 'selected' : ''}>BAJA</option>
                        </select>
                        ${bloquearEstatus ? `<input type="hidden" name="SRISubMStsHidden" value="${escapeAttr_(item.SRISubMSts || 'ACTIVO')}">` : ''}
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Nombre del Submódulo</label>
                        <input type="text" name="SRISubMDes" value="${escapeAttr_(item.SRISubMDes)}" required
                            class="w-full p-2.5 border border-stone-300 rounded-xl bg-white">
                    </div>
                    <div class="md:col-span-2">
                        <label class="block font-bold text-stone-700 mb-1">Ícono SVG (SRISubMIco)</label>
                        <div class="flex items-center gap-2">
                            <input type="text" name="SRISubMIco" value="${escapeAttr_(item.SRISubMIco)}"
                                oninput="window.SisCMnuForm.actualizarPreviewIcono(this.value)"
                                placeholder="<svg ...>...</svg>"
                                class="w-full p-2.5 border border-stone-300 rounded-xl bg-white font-mono text-[11px]">
                            <div id="preview-icono-menu" class="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-[#249444] flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5">
                                ${item.SRISubMIco || SVG_POR_DEFECTO}
                            </div>
                        </div>
                    </div>

                    <div class="md:col-span-3 flex justify-end gap-2 pt-2">
                        <button type="button" onclick="window.SisCMnuForm.cerrar()" class="px-4 py-2 bg-stone-200 text-stone-700 font-bold rounded-xl cursor-pointer">Cancelar</button>
                        <button type="submit" class="px-5 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white font-bold rounded-xl cursor-pointer">Guardar Submódulo</button>
                    </div>
                </form>
            `;

            if (window.SisCMnuCasc && typeof window.SisCMnuCasc.poblarSelectDepartamentos === 'function') {
                window.SisCMnuCasc.poblarSelectDepartamentos('select-menu-depto', item.SRIModId);
            }
            cont.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        },

        async guardarModulo(event) {
            event.preventDefault();
            const form = event.target;
            if (!form) return;

            const empAutor = obtenerEmpAutor_();
            const payload = {
                SRIModId: String(form.SRIModId?.value || '').trim(),
                SRIModNom: String(form.SRIModNom?.value || '').trim(),
                SRIModNomC: String(form.SRIModNomC?.value || '').trim().toUpperCase(),
                SRIModIcon: String(form.SRIModIcon?.value || '').trim(),
                SRIModSts: String(form.SRIModSts?.value || 'ACTIVO').trim().toUpperCase(),
                ...(empAutor ? { empAutor, noEmpleadoSesion: empAutor, usuario: empAutor } : {})
            };

            if (!payload.SRIModId || !payload.SRIModNom || !payload.SRIModNomC) {
                notificar_('Completa el ID, nombre y clave corta del módulo.');
                return;
            }

            if (window.API && typeof window.API.guardarModuloMenu === 'function') {
                const resp = await window.API.guardarModuloMenu(payload);
                if (resp && resp.success === false) {
                    notificar_(resp.message || 'No se pudo guardar el módulo.');
                    return;
                }
            }

            const modsActuales = window.SisCMnuCore && typeof window.SisCMnuCore.obtenerModulosCache === 'function'
                ? [...window.SisCMnuCore.obtenerModulosCache()]
                : (Array.isArray(window.allModulosData) ? [...window.allModulosData] : []);

            const idx = modsActuales.findIndex(
                (m) => String(m.SRIModId ?? m.claveDep ?? m.id ?? '').trim() === payload.SRIModId
            );
            if (idx >= 0) {
                modsActuales[idx] = { ...modsActuales[idx], ...payload };
            } else {
                modsActuales.push(payload);
            }

            if (window.SisCMnuCore) {
                if (typeof window.SisCMnuCore.guardarModulosCache === 'function') {
                    window.SisCMnuCore.guardarModulosCache(modsActuales);
                } else {
                    window.allModulosData = modsActuales;
                }
                window.SisCMnuCore.expandirModulo(payload.SRIModId);
                await window.SisCMnuCore.refrescar();
            }

            this.cerrar();
            notificar_('Módulo guardado correctamente.');
        },

        async guardarSubmodulo(event) {
            event.preventDefault();
            const form = event.target;
            if (!form) return;

            const empAutor = obtenerEmpAutor_();
            const modId = String(
                form.SRIModIdHidden?.value ||
                document.getElementById('select-menu-depto')?.value ||
                form.SRIModId?.value ||
                ''
            ).trim();
            const subMId = String(
                document.getElementById('input-SRISubMId')?.value ||
                form.SRISubMId?.value ||
                ''
            ).trim();
            const stsVal = String(form.SRISubMStsHidden?.value || form.SRISubMSts?.value || 'ACTIVO').trim().toUpperCase();

            const payload = {
                SRIModId: modId,
                SRISubMId: subMId,
                SRISubMDes: String(form.SRISubMDes?.value || '').trim(),
                SRISubMIco: String(form.SRISubMIco?.value || '').trim(),
                SRISubMSts: stsVal,
                ...(empAutor ? { empAutor, noEmpleadoSesion: empAutor, usuario: empAutor } : {})
            };

            if (!payload.SRIModId || !payload.SRISubMId || !payload.SRISubMDes) {
                notificar_('Completa el módulo, ID y nombre del submódulo.');
                return;
            }

            if (window.API && typeof window.API.guardarSubmoduloMenu === 'function') {
                const resp = await window.API.guardarSubmoduloMenu(payload);
                if (resp && resp.success === false) {
                    notificar_(resp.message || 'No se pudo guardar el submódulo.');
                    return;
                }
            }

            const actual = window.SisCMnuCore ? [...window.SisCMnuCore.obtenerItemsCache()] : [];
            const idxExistente = actual.findIndex(
                (x) => String(x.SRISubMId ?? x.SModClave ?? x.id ?? '').trim() === payload.SRISubMId &&
                    String(x.SRIModId ?? x.ClaveDep ?? x.claveDep ?? '').trim() === payload.SRIModId
            );

            if (idxExistente >= 0) {
                actual[idxExistente] = { ...actual[idxExistente], ...payload, SModNom: payload.SRISubMDes };
            } else {
                actual.push({ ...payload, SModNom: payload.SRISubMDes });
            }

            if (window.SisCMnuCore) {
                window.SisCMnuCore.setItemsCache(actual);
                window.SisCMnuCore.expandirModulo(payload.SRIModId);
                window.SisCMnuCore.pintarListado();
            }

            this.cerrar();
            notificar_('Submódulo guardado correctamente.');
        }
    };
})();