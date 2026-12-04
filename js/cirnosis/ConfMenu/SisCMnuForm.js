// js/cirnosis/ConfMenu/SisCMnuForm.js
(function () {
    window.SisCMnuForm = {
        abrirNuevo() {
            this.renderizarFormulario(null);
        },

        editar(indice) {
            const lista = window.SisCMnuCore ? window.SisCMnuCore.obtenerItemsCache() : [];
            const item = lista[indice] || null;
            this.renderizarFormulario(item);
        },

        cerrar() {
            const cont = document.getElementById('contenedor-formulario-menu');
            if (cont) {
                cont.innerHTML = '';
                cont.classList.add('hidden');
            }
        },

        renderizarFormulario(item) {
            const cont = document.getElementById('contenedor-formulario-menu');
            if (!cont) return;

            const esEdicion = Boolean(item);
            const deptoVal = String(item?.SRIModId ?? item?.ClaveDep ?? '').trim();
            const idSubVal = String(item?.SRISubMId ?? item?.SModClave ?? '').trim();
            const nombreVal = String(item?.SRISubMDes ?? item?.SModNom ?? item?.SRIModNom ?? '').trim();
            const iconoVal = String(item?.SRISubMIco ?? item?.SModIcon ?? '').trim();

            cont.className = 'bg-stone-50 p-5 rounded-xl border border-stone-200 space-y-4 animate-fade-in';
            cont.innerHTML = `
                <h4 class="font-bold text-stone-800 text-sm">${esEdicion ? 'Editar elemento del menú' : 'Nuevo elemento del menú'}</h4>
                <form id="form-conf-menu" onsubmit="window.SisCMnuForm.guardar(event)" class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Departamento</label>
                        <select id="select-menu-depto" name="SRIModId" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white"></select>
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">ID / Clave del submódulo</label>
                        <input type="text" name="SRISubMId" value="${idSubVal}" ${esEdicion ? 'readonly' : 'required'} class="w-full p-2.5 border border-stone-300 rounded-lg bg-white ${esEdicion ? 'bg-stone-100' : ''}">
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Nombre del submódulo</label>
                        <input type="text" name="SRISubMDes" value="${nombreVal}" required class="w-full p-2.5 border border-stone-300 rounded-lg bg-white">
                    </div>
                    <div>
                        <label class="block font-bold text-stone-700 mb-1">Ícono (SVG o clase/texto)</label>
                        <input type="text" name="SRISubMIco" value="${iconoVal}" class="w-full p-2.5 border border-stone-300 rounded-lg bg-white">
                    </div>
                    <div class="md:col-span-2 flex justify-end gap-2 pt-2">
                        <button type="button" onclick="window.SisCMnuForm.cerrar()" class="px-4 py-2 bg-stone-200 text-stone-700 font-bold rounded-lg cursor-pointer">Cancelar</button>
                        <button type="submit" class="px-5 py-2 bg-[#249444] hover:bg-[#1e7a37] text-white font-bold rounded-lg cursor-pointer">Guardar</button>
                    </div>
                </form>
            `;

            if (window.SisCMnuCasc && typeof window.SisCMnuCasc.poblarSelectDepartamentos === 'function') {
                window.SisCMnuCasc.poblarSelectDepartamentos('select-menu-depto', deptoVal);
            }
        },

        async guardar(event) {
            event.preventDefault();
            const form = event.target;
            if (!form) return;

            const payload = {
                SRIModId: String(form.SRIModId?.value || '').trim(),
                SRISubMId: String(form.SRISubMId?.value || '').trim(),
                SRISubMDes: String(form.SRISubMDes?.value || '').trim(),
                SRISubMIco: String(form.SRISubMIco?.value || '').trim()
            };

            if (!payload.SRIModId || !payload.SRISubMId || !payload.SRISubMDes) {
                if (typeof window.mostrarAlertaSistema === 'function') {
                    window.mostrarAlertaSistema('Completa los campos obligatorios del menú.');
                }
                return;
            }

            if (typeof window.callAppsScript === 'function') {
                const resp = await window.callAppsScript('guardarSubmoduloMenu', payload);
                if (resp && resp.success === false) {
                    if (typeof window.mostrarAlertaSistema === 'function') {
                        window.mostrarAlertaSistema(resp.message || 'No se pudo guardar el elemento del menú.');
                    }
                    return;
                }
            }

            const actual = window.SisCMnuCore ? [...window.SisCMnuCore.obtenerItemsCache()] : [];
            const idxExistente = actual.findIndex(
                (x) => String(x.SRISubMId ?? x.SModClave ?? '').trim() === payload.SRISubMId &&
                       String(x.SRIModId ?? x.ClaveDep ?? '').trim() === payload.SRIModId
            );

            if (idxExistente >= 0) {
                actual[idxExistente] = { ...actual[idxExistente], ...payload, SModNom: payload.SRISubMDes };
            } else {
                actual.push({ ...payload, SModNom: payload.SRISubMDes });
            }

            if (window.SisCMnuCore) {
                window.SisCMnuCore.setItemsCache(actual);
                window.SisCMnuCore.pintarTabla(actual);
            }
            this.cerrar();

            if (typeof window.mostrarAlertaSistema === 'function') {
                window.mostrarAlertaSistema('Elemento del menú guardado correctamente.');
            }
        }
    };
})();