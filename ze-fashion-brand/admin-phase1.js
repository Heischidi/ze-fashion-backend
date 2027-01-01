// =====================================================================
// ZË — Phase 1 Admin Extensions (Palettes, Curations Hotspots, Stock,
// CMS + Butterfly Publish Toggle, Quotations, Settings & Audit Log)
// =====================================================================
(function () {
    const ctx = window.ZE_ADMIN_CTX;
    if (!ctx) return;

    const { API_ROOT, token, showSection, fetchProducts, escHtml } = ctx;
    const headersJson = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };

    function clearCmsStorefrontCache() {
        try { sessionStorage.removeItem('ze_cms_cache_v1'); } catch (e) { /* ignore */ }
    }

    // -----------------------------------------------------------------
    // Navigation Hooks for Phase 1 Sections
    // -----------------------------------------------------------------
    const navPalettes = document.getElementById('navPalettes');
    const navCurations = document.getElementById('navCurations');
    const navCms = document.getElementById('navCms');
    const palettesSection = document.getElementById('palettesSection');
    const curationsSection = document.getElementById('curationsSection');
    const cmsSection = document.getElementById('cmsSection');

    if (navPalettes) {
        navPalettes.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(palettesSection, navPalettes);
            loadPalettesAdmin();
        });
    }
    if (navCurations) {
        navCurations.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(curationsSection, navCurations);
            loadCurationsAdmin();
        });
    }
    if (navCms) {
        navCms.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(cmsSection, navCms);
            loadCmsAndSettingsAdmin();
        });
    }

    // -----------------------------------------------------------------
    // Stock Adjustment Modal Handler
    // -----------------------------------------------------------------
    const stockAdjustForm = document.getElementById('stockAdjustForm');
    if (stockAdjustForm) {
        stockAdjustForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const pid = document.getElementById('stockAdjustProductId').value;
            const delta = parseInt(document.getElementById('stockAdjustDelta').value, 10);
            const reason = document.getElementById('stockAdjustReason').value.trim();
            if (!pid || !delta || Number.isNaN(delta)) {
                showToast('Enter a valid non-zero stock delta', true);
                return;
            }
            try {
                const res = await fetch(`${API_ROOT}/api/admin/products/${pid}/stock-adjust`, {
                    method: 'POST',
                    headers: headersJson,
                    body: JSON.stringify({ delta, reason })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Stock adjustment failed');
                showToast(`Stock updated (${delta > 0 ? '+' : ''}${delta})`);
                const m = document.getElementById('stockAdjustModal');
                m.classList.add('hidden');
                m.classList.remove('flex');
                fetchProducts();
            } catch (err) {
                showToast(err.message || 'Stock adjustment failed', true);
            }
        });
    }

    // -----------------------------------------------------------------
    // Palettes CRUD
    // -----------------------------------------------------------------
    let adminPalettesCache = [];

    async function loadPalettesAdmin() {
        const grid = document.getElementById('palettesAdminGrid');
        if (!grid) return;
        grid.innerHTML = '<p class="col-span-full text-center text-[#F7EDE2]/60 py-10 text-xs uppercase tracking-[0.2em]">Loading Palettes...</p>';
        try {
            const res = await fetch(`${API_ROOT}/api/admin/palettes`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            adminPalettesCache = Array.isArray(data.items) ? data.items : [];
            if (!adminPalettesCache.length) {
                grid.innerHTML = '<p class="col-span-full text-center text-[#F7EDE2]/60 py-12">No Palettes yet. Create one above.</p>';
                return;
            }
            grid.innerHTML = adminPalettesCache.map(pal => {
                const img = window.zeSafeImg ? window.zeSafeImg(pal.hero_image) : (pal.hero_image || 'images/ze-empty.svg');
                return `
                    <article class="bg-[#14090B] border border-[#F7EDE2]/14 overflow-hidden flex flex-col">
                        <div class="h-48 bg-[#0E0708] overflow-hidden relative">
                            <img src="${escHtml(img)}" alt="${escHtml(pal.name)}" class="w-full h-full object-cover">
                            <span class="absolute top-3 right-3 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] ${Number(pal.is_active) === 1 ? 'bg-[#360000] text-[#F7EDE2]' : 'bg-[#0E0708]/80 text-[#F7EDE2]/60'}">
                                ${Number(pal.is_active) === 1 ? 'Active' : 'Hidden'}
                            </span>
                        </div>
                        <div class="p-5 flex-1 flex flex-col justify-between gap-4">
                            <div>
                                <div class="text-[11px] uppercase tracking-[0.18em] text-[#B0646D]">${pal.piece_count || 0} Art Pieces · Order ${pal.display_order || 0}</div>
                                <h3 class="font-serif text-2xl text-[#F7EDE2] mt-1">${escHtml(pal.name)}</h3>
                                <p class="text-xs text-[#F7EDE2]/70 mt-1">${escHtml(pal.tagline || '')}</p>
                            </div>
                            <div class="flex gap-3 pt-3 border-t border-[#F7EDE2]/12">
                                <button type="button" onclick="zeEditPalette(${pal.id})" class="flex-1 py-2 border border-[#F7EDE2]/25 text-xs uppercase tracking-[0.16em] text-[#F7EDE2] hover:bg-[#360000]/30">Edit</button>
                                <button type="button" onclick="zeDeletePalette(${pal.id})" class="px-4 py-2 border border-[#360000]/50 text-xs uppercase tracking-[0.16em] text-[#B0646D] hover:text-[#F7EDE2]">Delete</button>
                            </div>
                        </div>
                    </article>
                `;
            }).join('');
        } catch (err) {
            console.error(err);
            grid.innerHTML = '<p class="col-span-full text-center text-red-400 py-10">Failed to load Palettes.</p>';
        }
    }

    const addPaletteBtn = document.getElementById('addPaletteBtn');
    const paletteForm = document.getElementById('paletteForm');
    if (addPaletteBtn) {
        addPaletteBtn.addEventListener('click', () => {
            paletteForm.reset();
            document.getElementById('paletteId').value = '';
            document.getElementById('paletteOrderInput').value = '1';
            document.getElementById('paletteActiveInput').checked = true;
            document.getElementById('paletteModalTitle').textContent = 'Add Palette';
            const m = document.getElementById('paletteModal');
            m.classList.remove('hidden');
            m.classList.add('flex');
        });
    }

    window.zeEditPalette = function (id) {
        const pal = adminPalettesCache.find(p => Number(p.id) === Number(id));
        if (!pal) return;
        document.getElementById('paletteId').value = pal.id;
        document.getElementById('paletteNameInput').value = pal.name || '';
        document.getElementById('paletteSlugInput').value = pal.slug || '';
        document.getElementById('paletteTaglineInput').value = pal.tagline || '';
        document.getElementById('paletteDescInput').value = pal.description || '';
        document.getElementById('paletteOrderInput').value = pal.display_order ?? 1;
        document.getElementById('paletteImageUrlInput').value = pal.hero_image || '';
        document.getElementById('paletteActiveInput').checked = Number(pal.is_active) === 1;
        document.getElementById('paletteModalTitle').textContent = `Edit Palette · ${pal.name}`;
        const m = document.getElementById('paletteModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeletePalette = async function (id) {
        if (!confirm('Delete this Palette? Linked Art Pieces will remain intact as standalone items.')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/palettes/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Delete failed');
            showToast('Palette deleted');
            loadPalettesAdmin();
        } catch (err) {
            showToast(err.message || 'Delete failed', true);
        }
    };

    if (paletteForm) {
        paletteForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('paletteId').value;
            const fd = new FormData();
            fd.append('name', document.getElementById('paletteNameInput').value.trim());
            fd.append('slug', document.getElementById('paletteSlugInput').value.trim());
            fd.append('tagline', document.getElementById('paletteTaglineInput').value.trim());
            fd.append('description', document.getElementById('paletteDescInput').value.trim());
            fd.append('display_order', document.getElementById('paletteOrderInput').value || '1');
            fd.append('is_active', document.getElementById('paletteActiveInput').checked ? '1' : '0');
            fd.append('hero_image', document.getElementById('paletteImageUrlInput').value.trim());
            const fInput = document.getElementById('paletteImageFileInput');
            if (fInput?.files?.[0]) fd.append('hero_image_file', fInput.files[0]);

            try {
                const res = await fetch(id ? `${API_ROOT}/api/admin/palettes/${id}` : `${API_ROOT}/api/admin/palettes`, {
                    method: id ? 'PUT' : 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: fd
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Failed to save Palette');
                showToast('Palette saved');
                const m = document.getElementById('paletteModal');
                m.classList.add('hidden');
                m.classList.remove('flex');
                loadPalettesAdmin();
            } catch (err) {
                showToast(err.message || 'Save failed', true);
            }
        });
    }

    // -----------------------------------------------------------------
    // Curations CRUD + Interactive Hotspot Pin Placer
    // -----------------------------------------------------------------
    let adminCurationsCache = [];
    let draftHotspots = [];

    function renderHotspotEditor() {
        const pinsEl = document.getElementById('curationPreviewPins');
        const listEl = document.getElementById('curationHotspotsList');
        const allProducts = Array.isArray(window.ZE_ADMIN_PRODUCTS) ? window.ZE_ADMIN_PRODUCTS : [];

        if (pinsEl) {
            pinsEl.innerHTML = draftHotspots.map((h, idx) => `
                <span class="ze-hotspot-pin" style="left:${Number(h.x)}%; top:${Number(h.y)}%; pointer-events:none;">
                    ${idx + 1}
                </span>
            `).join('');
        }

        if (listEl) {
            if (!draftHotspots.length) {
                listEl.innerHTML = '<p class="text-xs text-[#F7EDE2]/45 py-2">No hotspots pinned yet. Click anywhere on the look image to place pin #1.</p>';
                return;
            }
            listEl.innerHTML = draftHotspots.map((h, idx) => `
                <div class="p-2.5 border border-[#F7EDE2]/15 bg-[#0E0708] space-y-2">
                    <div class="flex items-center justify-between text-xs">
                        <span class="text-[#B0646D] uppercase tracking-[0.16em]">Pin #${idx + 1} (${h.x}%, ${h.y}%)</span>
                        <button type="button" class="text-red-300 hover:text-red-200" onclick="zeRemoveHotspot(${idx})">Remove</button>
                    </div>
                    <div class="grid sm:grid-cols-2 gap-2">
                        <select class="bg-[#14090B] border border-[#F7EDE2]/20 text-xs text-[#F7EDE2] px-2 py-1.5" onchange="zeUpdateHotspot(${idx}, 'product_id', Number(this.value))">
                            <option value="">Select Art Piece...</option>
                            ${allProducts.map(p => `<option value="${p.id}" ${Number(h.product_id) === Number(p.id) ? 'selected' : ''}>${escHtml(p.title)}</option>`).join('')}
                        </select>
                        <input type="text" value="${escHtml(h.label || '')}" placeholder="Pin Label" class="bg-[#14090B] border border-[#F7EDE2]/20 text-xs text-[#F7EDE2] px-2 py-1.5" onchange="zeUpdateHotspot(${idx}, 'label', this.value)">
                    </div>
                </div>
            `).join('');
        }
    }

    window.zeRemoveHotspot = function (idx) {
        draftHotspots = draftHotspots.filter((_, i) => i !== idx);
        renderHotspotEditor();
    };
    window.zeUpdateHotspot = function (idx, field, val) {
        if (!draftHotspots[idx]) return;
        draftHotspots[idx][field] = val;
        if (field === 'product_id' && !draftHotspots[idx].label) {
            const p = (window.ZE_ADMIN_PRODUCTS || []).find(item => Number(item.id) === Number(val));
            if (p) {
                draftHotspots[idx].label = p.title;
                renderHotspotEditor();
            }
        }
    };

    const previewStage = document.getElementById('curationPreviewStage');
    if (previewStage) {
        previewStage.addEventListener('click', (e) => {
            const rect = previewStage.getBoundingClientRect();
            const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
            const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
            const defaultProduct = (window.ZE_ADMIN_PRODUCTS || [])[0];
            draftHotspots.push({
                x: Math.max(0, Math.min(100, x)),
                y: Math.max(0, Math.min(100, y)),
                product_id: defaultProduct ? Number(defaultProduct.id) : null,
                label: defaultProduct ? defaultProduct.title : `Pin ${draftHotspots.length + 1}`
            });
            renderHotspotEditor();
        });
    }

    const curImgUrlInput = document.getElementById('curationImageUrlInput');
    const curImgFileInput = document.getElementById('curationImageFileInput');
    const curPreviewImg = document.getElementById('curationPreviewImg');
    if (curImgUrlInput && curPreviewImg) {
        curImgUrlInput.addEventListener('input', () => {
            if (curImgUrlInput.value.trim()) curPreviewImg.src = curImgUrlInput.value.trim();
        });
    }
    if (curImgFileInput && curPreviewImg) {
        curImgFileInput.addEventListener('change', (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = (ev) => { curPreviewImg.src = ev.target.result; };
            r.readAsDataURL(f);
        });
    }

    async function loadCurationsAdmin() {
        const grid = document.getElementById('curationsAdminGrid');
        if (!grid) return;
        if (!window.ZE_ADMIN_PRODUCTS || !window.ZE_ADMIN_PRODUCTS.length) await fetchProducts();
        grid.innerHTML = '<p class="col-span-full text-center text-[#F7EDE2]/60 py-10 text-xs uppercase tracking-[0.2em]">Loading Curations...</p>';
        try {
            const res = await fetch(`${API_ROOT}/api/admin/curations`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            adminCurationsCache = Array.isArray(data.items) ? data.items : [];
            if (!adminCurationsCache.length) {
                grid.innerHTML = '<p class="col-span-full text-center text-[#F7EDE2]/60 py-12">No Curations yet. Click Add Curation above.</p>';
                return;
            }
            grid.innerHTML = adminCurationsCache.map(cur => {
                const img = window.zeSafeImg ? window.zeSafeImg(cur.image_url) : cur.image_url;
                const pins = Array.isArray(cur.hotspots) ? cur.hotspots : [];
                return `
                    <article class="bg-[#14090B] border border-[#F7EDE2]/14 overflow-hidden flex flex-col">
                        <div class="h-64 bg-[#0E0708] overflow-hidden relative">
                            <img src="${escHtml(img)}" alt="${escHtml(cur.title)}" class="w-full h-full object-cover">
                            <span class="absolute top-3 left-3 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] bg-[#0E0708]/80 text-[#F7EDE2]">
                                ${pins.length} Pinned Art ${pins.length === 1 ? 'Piece' : 'Pieces'}
                            </span>
                        </div>
                        <div class="p-5 flex-1 flex flex-col justify-between gap-4">
                            <div>
                                <h3 class="font-serif text-2xl text-[#F7EDE2]">${escHtml(cur.title)}</h3>
                                <p class="text-xs text-[#F7EDE2]/70 mt-1">${escHtml(cur.description || '')}</p>
                            </div>
                            <div class="flex gap-3 pt-3 border-t border-[#F7EDE2]/12">
                                <button type="button" onclick="zeEditCuration(${cur.id})" class="flex-1 py-2 border border-[#F7EDE2]/25 text-xs uppercase tracking-[0.16em] text-[#F7EDE2] hover:bg-[#360000]/30">Edit &amp; Place Pins</button>
                                <button type="button" onclick="zeDeleteCuration(${cur.id})" class="px-4 py-2 border border-[#360000]/50 text-xs uppercase tracking-[0.16em] text-[#B0646D] hover:text-[#F7EDE2]">Delete</button>
                            </div>
                        </div>
                    </article>
                `;
            }).join('');
        } catch (err) {
            console.error(err);
            grid.innerHTML = '<p class="col-span-full text-center text-red-400 py-10">Failed to load Curations.</p>';
        }
    }

    const addCurationBtn = document.getElementById('addCurationBtn');
    const curationForm = document.getElementById('curationForm');
    if (addCurationBtn) {
        addCurationBtn.addEventListener('click', () => {
            curationForm.reset();
            document.getElementById('curationId').value = '';
            document.getElementById('curationImageUrlInput').value = '';
            curPreviewImg.src = 'images/ze-empty.svg';
            document.getElementById('curationOrderInput').value = '1';
            document.getElementById('curationActiveInput').checked = true;
            draftHotspots = [];
            renderHotspotEditor();
            document.getElementById('curationModalTitle').textContent = 'New Curation';
            const m = document.getElementById('curationModal');
            m.classList.remove('hidden');
            m.classList.add('flex');
        });
    }

    window.zeEditCuration = function (id) {
        const cur = adminCurationsCache.find(c => Number(c.id) === Number(id));
        if (!cur) return;
        document.getElementById('curationId').value = cur.id;
        document.getElementById('curationTitleInput').value = cur.title || '';
        document.getElementById('curationSlugInput').value = cur.slug || '';
        document.getElementById('curationDescInput').value = cur.description || '';
        document.getElementById('curationOrderInput').value = cur.display_order ?? 1;
        document.getElementById('curationActiveInput').checked = Number(cur.is_active) === 1;
        document.getElementById('curationImageUrlInput').value = cur.image_url || '';
        curPreviewImg.src = (window.zeSafeImg ? window.zeSafeImg(cur.image_url) : cur.image_url) || 'images/ze-empty.svg';
        draftHotspots = Array.isArray(cur.hotspots) ? cur.hotspots.map(h => ({ ...h })) : [];
        renderHotspotEditor();
        document.getElementById('curationModalTitle').textContent = `Edit Curation · ${cur.title}`;
        const m = document.getElementById('curationModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteCuration = async function (id) {
        if (!confirm('Delete this Curation look?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/curations/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Delete failed');
            showToast('Curation deleted');
            loadCurationsAdmin();
        } catch (err) {
            showToast(err.message || 'Delete failed', true);
        }
    };

    if (curationForm) {
        curationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('curationId').value;
            const fd = new FormData();
            fd.append('title', document.getElementById('curationTitleInput').value.trim());
            fd.append('slug', document.getElementById('curationSlugInput').value.trim());
            fd.append('description', document.getElementById('curationDescInput').value.trim());
            fd.append('display_order', document.getElementById('curationOrderInput').value || '1');
            fd.append('is_active', document.getElementById('curationActiveInput').checked ? '1' : '0');
            fd.append('image_url', document.getElementById('curationImageUrlInput').value.trim());
            fd.append('hotspots', JSON.stringify(draftHotspots));
            const fInput = document.getElementById('curationImageFileInput');
            if (fInput?.files?.[0]) fd.append('image', fInput.files[0]);

            try {
                const res = await fetch(id ? `${API_ROOT}/api/admin/curations/${id}` : `${API_ROOT}/api/admin/curations`, {
                    method: id ? 'PUT' : 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: fd
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Save failed');
                showToast('Curation saved');
                const m = document.getElementById('curationModal');
                m.classList.add('hidden');
                m.classList.remove('flex');
                loadCurationsAdmin();
            } catch (err) {
                showToast(err.message || 'Save failed', true);
            }
        });
    }

    // -----------------------------------------------------------------
    // CMS Blocks, Quotations & Store Settings
    // -----------------------------------------------------------------
    let adminQuotesCache = [];
    let adminCmsBlocksCache = [];
    let adminSettingsCache = {};

    async function loadCmsAndSettingsAdmin() {
        const setContainer = document.getElementById('settingsAdminContainer');
        const cmsContainer = document.getElementById('cmsBlocksAdminContainer');
        const quotesContainer = document.getElementById('quotationsAdminList');
        if (!setContainer || !cmsContainer || !quotesContainer) return;

        try {
            const [resSet, resCms, resQuotes] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/settings`, { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch(`${API_ROOT}/api/admin/cms`, { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch(`${API_ROOT}/api/admin/quotations`, { headers: { 'Authorization': `Bearer ${token}` } })
            ]);
            const setData = await resSet.json();
            const cmsData = await resCms.json();
            const quoteData = await resQuotes.json();

            adminSettingsCache = setData.settings || {};
            adminCmsBlocksCache = Array.isArray(cmsData.items) ? cmsData.items : [];
            adminQuotesCache = Array.isArray(quoteData.items) ? quoteData.items : [];

            renderSettingsAdmin(setContainer);
            renderCmsBlocksAdmin(cmsContainer);
            renderQuotationsAdmin(quotesContainer);
        } catch (err) {
            console.error(err);
            showToast('Failed to load CMS or store settings', true);
        }
    }

    function toDatetimeLocalValue(isoStr) {
        const d = isoStr ? new Date(isoStr) : new Date('2027-01-06T01:00:00+01:00');
        if (isNaN(d.getTime())) return '2027-01-06T01:00';
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    window.zeSetCsPreset = function (days) {
        const el = document.getElementById('setCsLaunchAt');
        if (!el) return;
        const target = new Date(Date.now() + (Number(days) * 86400000));
        el.value = toDatetimeLocalValue(target.toISOString());
        showToast(`Countdown set to +${days === 1 ? '24 hours' : days + ' days'} — click Save Launch Gate to apply`);
    };

    window.zeCopyPreviewLink = function () {
        const code = (document.getElementById('setCsPasscode')?.value || '').trim();
        if (!code) {
            showToast('Enter a preview passcode first', true);
            return;
        }
        const url = `https://www.houseofze.com/?preview=${encodeURIComponent(code)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => showToast('Preview link copied')).catch(() => showToast(url));
        } else {
            showToast(url);
        }
    };

    function renderSettingsAdmin(container) {
        const pre = adminSettingsCache.preorder_defaults || {};
        const consult = adminSettingsCache.consultation_config || {};
        const delivery = adminSettingsCache.delivery_config || {};
        const spa = adminSettingsCache.spa_config || {};
        const cs = adminSettingsCache.coming_soon_config || {};
        const csEnabled = cs.enabled !== false;
        const csLaunchLocal = toDatetimeLocalValue(cs.launch_at || '2027-01-06T01:00:00+01:00');
        const csHeadline = cs.headline || 'Zë will be here soon';
        const csSubtitle = cs.subtitle || 'Our new online home is being prepared. Art Pieces, Palettes, and personal styling arrive shortly.';
        const csPasscode = cs.preview_passcode || 'ZE-STUDIO-2027';
        const csAutoOpen = Boolean(cs.auto_open_on_zero);

        container.innerHTML = `
            <form class="lg:col-span-2 bg-[#14090B] border border-[#561216]/70 p-6 space-y-5" onsubmit="zeSaveSetting(event, 'coming_soon_config')">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#F7EDE2]/12 pb-4">
                    <div>
                        <h3 class="font-serif text-2xl text-[#F7EDE2]">Launch Countdown &amp; Coming Soon Gate</h3>
                        <p class="text-xs text-[#F7EDE2]/60 mt-1">Lock the public storefront behind the countdown page while you edit and preview in private.</p>
                    </div>
                    <span class="px-3 py-1 text-[10px] uppercase tracking-[0.2em] border ${csEnabled ? 'bg-[#360000]/70 border-[#A85E63] text-[#F7EDE2]' : 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'}">
                        ${csEnabled ? 'LOCKED TO PUBLIC' : 'LIVE / OPEN'}
                    </span>
                </div>

                <label class="flex items-center gap-2.5 text-sm text-[#F7EDE2] cursor-pointer">
                    <input type="checkbox" id="setCsEnabled" ${csEnabled ? 'checked' : ''} class="accent-[#360000]">
                    <span>Lock storefront behind Coming Soon page</span>
                </label>

                <div class="grid md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs uppercase tracking-[0.14em] text-[#F7EDE2]/65 mb-1.5">Launch Date &amp; Time</label>
                        <input type="datetime-local" id="setCsLaunchAt" value="${escHtml(csLaunchLocal)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                        <div class="flex flex-wrap gap-2 mt-2">
                            <button type="button" onclick="zeSetCsPreset(4)" class="px-3 py-1 text-[11px] uppercase tracking-[0.12em] border border-[#F7EDE2]/22 text-[#F7EDE2]/80 hover:border-[#F7EDE2] transition-colors">+4 Days from now</button>
                            <button type="button" onclick="zeSetCsPreset(1)" class="px-3 py-1 text-[11px] uppercase tracking-[0.12em] border border-[#F7EDE2]/22 text-[#F7EDE2]/80 hover:border-[#F7EDE2] transition-colors">+24 Hours</button>
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs uppercase tracking-[0.14em] text-[#F7EDE2]/65 mb-1.5">Private Preview Passcode</label>
                        <div class="flex items-stretch gap-2">
                            <input type="text" id="setCsPasscode" value="${escHtml(csPasscode)}" placeholder="e.g. ZE-STUDIO-2027" class="flex-1 px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                            <button type="button" onclick="zeCopyPreviewLink()" class="px-3 py-2 text-[11px] uppercase tracking-[0.12em] border border-[#F7EDE2]/25 text-[#F7EDE2] hover:bg-[#360000] hover:border-[#561216] transition-colors whitespace-nowrap">Copy Preview Link</button>
                        </div>
                        <p class="text-[11px] text-[#F7EDE2]/50 mt-1.5">Changing the passcode signs out anyone using the old preview link.</p>
                    </div>
                </div>

                <div class="grid md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs uppercase tracking-[0.14em] text-[#F7EDE2]/65 mb-1.5">Headline</label>
                        <input type="text" id="setCsHeadline" value="${escHtml(csHeadline)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <div>
                        <label class="block text-xs uppercase tracking-[0.14em] text-[#F7EDE2]/65 mb-1.5">Subtitle</label>
                        <input type="text" id="setCsSubtitle" value="${escHtml(csSubtitle)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                </div>

                <label class="flex items-center gap-2.5 text-sm text-[#F7EDE2]/80 cursor-pointer">
                    <input type="checkbox" id="setCsAutoOpen" ${csAutoOpen ? 'checked' : ''} class="accent-[#360000]">
                    <span>Automatically open store when countdown hits zero</span>
                </label>

                <div class="flex flex-wrap items-center gap-4 pt-1">
                    <button type="submit" class="btn-primary btn-sm">Save Launch Gate</button>
                    <a href="coming-soon.html" target="_blank" rel="noopener" class="text-xs uppercase tracking-[0.14em] text-[#D8A3A7] hover:text-[#F7EDE2] underline underline-offset-4">Preview Coming Soon Page &nearr;</a>
                </div>
            </form>

            <form class="bg-[#14090B] border border-[#F7EDE2]/14 p-6 space-y-4" onsubmit="zeSaveSetting(event, 'preorder_defaults')">
                <h3 class="font-serif text-2xl text-[#F7EDE2]">Launch Pre-order Defaults</h3>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Open Date</label>
                        <input type="date" id="setPreOpen" value="${escHtml(pre.open_date || pre.default_open_date || '2026-12-13')}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Close Date</label>
                        <input type="date" id="setPreClose" value="${escHtml(pre.close_date || pre.default_close_date || '2027-01-13')}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                </div>
                <div>
                    <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Default Fulfilment Note</label>
                    <input type="text" id="setPreFulfil" value="${escHtml(pre.expected_fulfilment || pre.default_fulfilment_text || 'Expected delivery begins February 2027')}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                </div>
                <div>
                    <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Banner Text</label>
                    <input type="text" id="setPreBanner" value="${escHtml(pre.banner_text || '')}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                </div>
                <button type="submit" class="btn-primary py-2! px-5! text-xs!">Save Pre-order Defaults</button>
            </form>

            <form class="bg-[#14090B] border border-[#F7EDE2]/14 p-6 space-y-4" onsubmit="zeSaveSetting(event, 'consultation_config')">
                <h3 class="font-serif text-2xl text-[#F7EDE2]">Personal Styling Consultation</h3>
                <div class="grid grid-cols-3 gap-3">
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Standard Fee (₦)</label>
                        <input type="number" id="setConFee" value="${Number(consult.fee ?? 25000)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Free Promo Start</label>
                        <input type="date" id="setConStart" value="${escHtml(consult.promo_free_start || '')}" class="w-full px-2 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-xs">
                    </div>
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Free Promo End</label>
                        <input type="date" id="setConEnd" value="${escHtml(consult.promo_free_end || '')}" class="w-full px-2 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-xs">
                    </div>
                </div>
                <label class="flex items-center gap-2 text-sm text-[#F7EDE2]/80">
                    <input type="checkbox" id="setConFeeEnabled" ${consult.fee_enabled !== false ? 'checked' : ''} class="accent-[#360000]"> Consultation Fee Active (Uncheck to make consultations free)
                </label>
                <input type="text" id="setConNote" value="${escHtml(consult.booking_note || '')}" placeholder="Booking description note" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                <button type="submit" class="btn-primary py-2! px-5! text-xs!">Save Consultation Policy</button>
            </form>

            <form class="bg-[#14090B] border border-[#F7EDE2]/14 p-6 space-y-4" onsubmit="zeSaveSetting(event, 'delivery_config')">
                <h3 class="font-serif text-2xl text-[#F7EDE2]">Delivery &amp; Abuja Free Threshold</h3>
                <div class="grid grid-cols-2 gap-3 items-center">
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Free Threshold (₦)</label>
                        <input type="number" id="setDelThresh" value="${Number(delivery.free_delivery_threshold ?? delivery.free_threshold ?? 100000)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <label class="flex items-center gap-2 text-sm text-[#F7EDE2]/80 pt-5">
                        <input type="checkbox" id="setDelEnabled" ${(delivery.free_delivery_enabled ?? delivery.free_threshold_enabled) !== false ? 'checked' : ''} class="accent-[#360000]"> Free Delivery Offer Active
                    </label>
                </div>
                <div class="grid grid-cols-3 gap-3">
                    <div>
                        <label class="block text-[11px] uppercase text-[#F7EDE2]/65 mb-1">Abuja Base (₦)</label>
                        <input type="number" id="setDelAbuja" value="${Number(delivery.base_abuja_fee ?? 3500)}" class="w-full px-2 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] uppercase text-[#F7EDE2]/65 mb-1">Interstate Base (₦)</label>
                        <input type="number" id="setDelInter" value="${Number(delivery.base_interstate_fee ?? 7500)}" class="w-full px-2 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-xs">
                    </div>
                    <div>
                        <label class="block text-[11px] uppercase text-[#F7EDE2]/65 mb-1">Per Kg (₦)</label>
                        <input type="number" id="setDelKg" value="${Number(delivery.per_kg_fee ?? 1500)}" class="w-full px-2 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-xs">
                    </div>
                </div>
                <button type="submit" class="btn-primary py-2! px-5! text-xs!">Save Delivery Policy</button>
            </form>

            <form class="bg-[#14090B] border border-[#F7EDE2]/14 p-6 space-y-4" onsubmit="zeSaveSetting(event, 'spa_config')">
                <h3 class="font-serif text-2xl text-[#F7EDE2]">Gwarinpa Spa Privilege</h3>
                <div class="grid grid-cols-3 gap-3 items-center">
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Min Spend (₦)</label>
                        <input type="number" id="setSpaMin" value="${Number(spa.threshold ?? spa.min_spend ?? 65000)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <div>
                        <label class="block text-xs uppercase text-[#F7EDE2]/65 mb-1">Valid Days</label>
                        <input type="number" id="setSpaDays" value="${Number(spa.validity_days ?? 7)}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    </div>
                    <label class="flex items-center gap-2 text-sm text-[#F7EDE2]/80 pt-5">
                        <input type="checkbox" id="setSpaEnabled" ${spa.enabled !== false ? 'checked' : ''} class="accent-[#360000]"> Enabled
                    </label>
                </div>
                <input type="text" id="setSpaPhone" value="${escHtml(spa.contact_phone || '+234 701 748 3293')}" placeholder="Booking SMS phone number" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                <button type="submit" class="btn-primary py-2! px-5! text-xs!">Save Spa Config</button>
            </form>
        `;
    }

    window.zeSaveSetting = async function (e, key) {
        e.preventDefault();
        let value = {};
        if (key === 'preorder_defaults') {
            value = {
                enabled: true,
                open_date: document.getElementById('setPreOpen').value,
                close_date: document.getElementById('setPreClose').value,
                expected_fulfilment: document.getElementById('setPreFulfil').value.trim(),
                banner_text: document.getElementById('setPreBanner').value.trim()
            };
        } else if (key === 'consultation_config') {
            value = {
                fee: Number(document.getElementById('setConFee').value || 25000),
                fee_enabled: document.getElementById('setConFeeEnabled').checked,
                promo_free_start: document.getElementById('setConStart').value || null,
                promo_free_end: document.getElementById('setConEnd').value || null,
                booking_note: document.getElementById('setConNote').value.trim()
            };
        } else if (key === 'delivery_config') {
            value = {
                free_delivery_enabled: document.getElementById('setDelEnabled').checked,
                free_delivery_threshold: Number(document.getElementById('setDelThresh').value || 100000),
                base_abuja_fee: Number(document.getElementById('setDelAbuja').value || 3500),
                base_interstate_fee: Number(document.getElementById('setDelInter').value || 7500),
                per_kg_fee: Number(document.getElementById('setDelKg').value || 1500)
            };
        } else if (key === 'spa_config') {
            value = {
                enabled: document.getElementById('setSpaEnabled').checked,
                threshold: Number(document.getElementById('setSpaMin').value || 65000),
                validity_days: Number(document.getElementById('setSpaDays').value || 7),
                location: adminSettingsCache.spa_config?.location || 'Gwarinpa, Abuja',
                contact_phone: document.getElementById('setSpaPhone').value.trim()
            };
        } else if (key === 'coming_soon_config') {
            const rawLocalDt = document.getElementById('setCsLaunchAt').value;
            const parsedDate = rawLocalDt ? new Date(rawLocalDt) : new Date('2027-01-06T01:00:00+01:00');
            if (isNaN(parsedDate.getTime())) {
                showToast('Please pick a valid launch date and time', true);
                return;
            }
            const passcodeVal = document.getElementById('setCsPasscode').value.trim();
            if (!passcodeVal) {
                showToast('Preview passcode cannot be empty', true);
                return;
            }
            value = {
                enabled: document.getElementById('setCsEnabled').checked,
                launch_at: parsedDate.toISOString(),
                headline: document.getElementById('setCsHeadline').value.trim() || 'Zë will be here soon',
                subtitle: document.getElementById('setCsSubtitle').value.trim() || 'Our new online home is being prepared. Art Pieces, Palettes, and personal styling arrive shortly.',
                preview_passcode: passcodeVal,
                auto_open_on_zero: document.getElementById('setCsAutoOpen').checked
            };
        }

        try {
            const res = await fetch(`${API_ROOT}/api/admin/settings/${encodeURIComponent(key)}`, {
                method: 'PUT',
                headers: headersJson,
                body: JSON.stringify({ value })
            });
            if (!res.ok) throw new Error('Failed to save setting');
            adminSettingsCache[key] = value;
            clearCmsStorefrontCache();
            if (key === 'coming_soon_config') {
                try { sessionStorage.removeItem('ze_launch_gate_open'); } catch (_) {}
                const setContainer = document.getElementById('settingsAdminContainer');
                if (setContainer) renderSettingsAdmin(setContainer);
            }
            showToast('Store setting updated');
        } catch (err) {
            showToast(err.message || 'Save failed', true);
        }
    };

    function renderCmsBlocksAdmin(container) {
        container.innerHTML = adminCmsBlocksCache.map(block => {
            const isOurStory = block.key === 'our_story';
            const meta = block.meta || {};
            return `
                <form class="bg-[#14090B] border border-[#F7EDE2]/14 p-6 space-y-3" onsubmit="zeSaveCmsBlock(event, '${escHtml(block.key)}')">
                    <div class="flex items-center justify-between">
                        <span class="text-xs uppercase tracking-[0.18em] text-[#B0646D]">${escHtml(block.key)}</span>
                        <span class="text-[11px] text-[#F7EDE2]/50">CMS Block</span>
                    </div>
                    <input type="text" id="cmsTitle_${escHtml(block.key)}" value="${escHtml(block.title || '')}" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">
                    <textarea id="cmsContent_${escHtml(block.key)}" rows="4" class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#0E0708] text-[#F7EDE2] text-sm">${escHtml(block.content || '')}</textarea>
                    ${isOurStory ? `
                        <div class="p-3 border border-[#360000]/50 bg-[#0E0708] space-y-2">
                            <label class="flex items-center gap-2 text-xs text-[#F7EDE2]">
                                <input type="checkbox" id="cmsButterflyPublished" ${meta.butterfly_published ? 'checked' : ''} class="accent-[#360000]">
                                Publish Founder Butterfly Story on Our Story page (Only when founder approves)
                            </label>
                            <textarea id="cmsButterflyText" rows="2" placeholder="Optional approved founder butterfly note..." class="w-full px-3 py-2 border border-[#F7EDE2]/20 bg-[#14090B] text-[#F7EDE2] text-xs">${escHtml(meta.butterfly_note || meta.butterfly_story || '')}</textarea>
                        </div>
                    ` : ''}
                    <button type="submit" class="btn-outline py-2! px-4! text-xs!">Save ${escHtml(block.key)}</button>
                </form>
            `;
        }).join('');
    }

    window.zeSaveCmsBlock = async function (e, key) {
        e.preventDefault();
        const existing = adminCmsBlocksCache.find(b => b.key === key) || {};
        const title = document.getElementById(`cmsTitle_${key}`).value.trim();
        const content = document.getElementById(`cmsContent_${key}`).value;
        const meta = { ...(existing.meta || {}) };
        if (key === 'our_story') {
            meta.butterfly_published = Boolean(document.getElementById('cmsButterflyPublished')?.checked);
            meta.butterfly_note = document.getElementById('cmsButterflyText')?.value.trim() || '';
        }
        try {
            const res = await fetch(`${API_ROOT}/api/admin/cms/${encodeURIComponent(key)}`, {
                method: 'PUT',
                headers: headersJson,
                body: JSON.stringify({ title, content, meta })
            });
            if (!res.ok) throw new Error('Save failed');
            clearCmsStorefrontCache();
            showToast(`Saved ${key}`);
        } catch (err) {
            showToast(err.message || 'Save failed', true);
        }
    };

    function renderQuotationsAdmin(container) {
        if (!adminQuotesCache.length) {
            container.innerHTML = '<p class="text-sm text-[#F7EDE2]/55">No quotations yet.</p>';
            return;
        }
        container.innerHTML = adminQuotesCache.map(q => `
            <div class="bg-[#14090B] border border-[#F7EDE2]/14 p-5 flex flex-col sm:flex-row justify-between gap-4">
                <div>
                    <p class="font-serif italic text-xl text-[#F7EDE2]">“${escHtml(q.quote_text)}”</p>
                    <p class="text-xs uppercase tracking-[0.16em] text-[#B0646D] mt-2">${escHtml(q.author)} ${q.source ? `· ${escHtml(q.source)}` : ''} · Order ${q.display_order || 0}</p>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                    <button type="button" onclick="zeEditQuotation(${q.id})" class="px-3 py-1.5 border border-[#F7EDE2]/25 text-xs uppercase text-[#F7EDE2]">Edit</button>
                    <button type="button" onclick="zeDeleteQuotation(${q.id})" class="px-3 py-1.5 border border-[#360000]/50 text-xs uppercase text-[#B0646D]">Delete</button>
                </div>
            </div>
        `).join('');
    }

    const addQuotationBtn = document.getElementById('addQuotationBtn');
    const quotationForm = document.getElementById('quotationForm');
    if (addQuotationBtn) {
        addQuotationBtn.addEventListener('click', () => {
            quotationForm.reset();
            document.getElementById('quotationId').value = '';
            document.getElementById('quotationOrderInput').value = '1';
            document.getElementById('quotationActiveInput').checked = true;
            const m = document.getElementById('quotationModal');
            m.classList.remove('hidden');
            m.classList.add('flex');
        });
    }

    window.zeEditQuotation = function (id) {
        const q = adminQuotesCache.find(item => Number(item.id) === Number(id));
        if (!q) return;
        document.getElementById('quotationId').value = q.id;
        document.getElementById('quotationTextInput').value = q.quote_text || '';
        document.getElementById('quotationAuthorInput').value = q.author || 'Zë';
        document.getElementById('quotationSourceInput').value = q.source || '';
        document.getElementById('quotationStartInput').value = q.start_date ? String(q.start_date).slice(0, 10) : '';
        document.getElementById('quotationEndInput').value = q.end_date ? String(q.end_date).slice(0, 10) : '';
        document.getElementById('quotationOrderInput').value = q.display_order ?? 1;
        document.getElementById('quotationActiveInput').checked = Number(q.is_active) === 1;
        const m = document.getElementById('quotationModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteQuotation = async function (id) {
        if (!confirm('Delete this quotation?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/quotations/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Delete failed');
            clearCmsStorefrontCache();
            showToast('Quotation deleted');
            loadCmsAndSettingsAdmin();
        } catch (err) {
            showToast(err.message || 'Delete failed', true);
        }
    };

    if (quotationForm) {
        quotationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('quotationId').value;
            const payload = {
                quote_text: document.getElementById('quotationTextInput').value.trim(),
                author: document.getElementById('quotationAuthorInput').value.trim() || 'Zë',
                source: document.getElementById('quotationSourceInput').value.trim(),
                start_date: document.getElementById('quotationStartInput').value || null,
                end_date: document.getElementById('quotationEndInput').value || null,
                display_order: Number(document.getElementById('quotationOrderInput').value || 1),
                is_active: document.getElementById('quotationActiveInput').checked ? 1 : 0
            };
            try {
                const res = await fetch(id ? `${API_ROOT}/api/admin/quotations/${id}` : `${API_ROOT}/api/admin/quotations`, {
                    method: id ? 'PUT' : 'POST',
                    headers: headersJson,
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Failed to save quotation');
                clearCmsStorefrontCache();
                showToast('Quotation saved');
                const m = document.getElementById('quotationModal');
                m.classList.add('hidden');
                m.classList.remove('flex');
                loadCmsAndSettingsAdmin();
            } catch (err) {
                showToast(err.message || 'Save failed', true);
            }
        });
    }

    // -----------------------------------------------------------------
    // Audit Logs Loader (Users & Roles Tab)
    // -----------------------------------------------------------------
    async function loadAuditLogs() {
        const tbody = document.getElementById('auditLogsTableBody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">Loading audit trail...</td></tr>';
        try {
            const res = await fetch(`${API_ROOT}/api/admin/audit-logs`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) {
                tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">Audit log visible to Operations / Finance / Super Admin roles.</td></tr>';
                return;
            }
            const data = await res.json();
            const items = Array.isArray(data.items) ? data.items : [];
            if (!items.length) {
                tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">No audit entries recorded yet.</td></tr>';
                return;
            }
            tbody.innerHTML = items.map(row => `
                <tr class="hover:bg-[#360000]/10">
                    <td class="px-5 py-3 text-xs text-[#F7EDE2]/60 whitespace-nowrap">${new Date(row.created_at).toLocaleString()}</td>
                    <td class="px-5 py-3 text-xs">${escHtml(row.actor_email || 'System')} <span class="text-[#B0646D]">(${escHtml(row.actor_role || '')})</span></td>
                    <td class="px-5 py-3 text-xs uppercase tracking-[0.14em] text-[#F7EDE2]">${escHtml(row.action)}</td>
                    <td class="px-5 py-3 text-xs text-[#F7EDE2]/75">${escHtml(row.entity_type || '')} #${escHtml(row.entity_id || '')}</td>
                    <td class="px-5 py-3 text-xs text-[#F7EDE2]/55">${escHtml(typeof row.details === 'string' ? row.details : JSON.stringify(row.details || {}))}</td>
                </tr>
            `).join('');
        } catch (err) {
            console.error(err);
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-red-400">Error loading audit logs.</td></tr>';
        }
    }
    window.ZE_LOAD_AUDIT_LOGS = loadAuditLogs;

    document.getElementById('refreshAuditLogsBtn')?.addEventListener('click', loadAuditLogs);
})();
