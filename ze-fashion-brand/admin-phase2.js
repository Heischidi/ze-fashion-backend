// =====================================================================
// ZË — Phase 2 Admin Extensions (Consultations, Curated Selections,
// Discount Codes, Shipping Rates & Gwarinpa Spa Entitlements)
// =====================================================================
(function () {
    const ctx = window.ZE_ADMIN_CTX;
    if (!ctx) return;

    const { API_ROOT, token, showSection, fetchProducts, escHtml } = ctx;
    const headersJson = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };

    const navConsultations = document.getElementById('navConsultations');
    const navPromoOps = document.getElementById('navPromoOps');
    const consultationsSection = document.getElementById('consultationsSection');
    const promoOpsSection = document.getElementById('promoOpsSection');

    if (navConsultations) {
        navConsultations.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(consultationsSection, navConsultations);
            loadConsultationsAdmin();
        });
    }
    if (navPromoOps) {
        navPromoOps.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(promoOpsSection, navPromoOps);
            loadPromoOpsAdmin();
        });
    }

    // -----------------------------------------------------------------
    // Consultations & Curated Selections
    // -----------------------------------------------------------------
    let adminConsultations = [];
    let adminSelections = [];

    async function loadConsultationsAdmin() {
        if (!window.ZE_ADMIN_PRODUCTS || !window.ZE_ADMIN_PRODUCTS.length) await fetchProducts();
        try {
            const [resCon, resSel] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/consultations`, { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch(`${API_ROOT}/api/admin/curated-selections`, { headers: { 'Authorization': `Bearer ${token}` } })
            ]);
            const conData = await resCon.json();
            const selData = await resSel.json();
            adminConsultations = Array.isArray(conData.items) ? conData.items : [];
            adminSelections = Array.isArray(selData.items) ? selData.items : [];
            renderConsultationsTable();
            renderCuratedSelectionsList();
        } catch (err) {
            console.error(err);
            showToast('Failed to load consultations', true);
        }
    }

    function renderConsultationsTable() {
        const tbody = document.getElementById('consultationsTableBody');
        if (!tbody) return;
        if (!adminConsultations.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-8 text-center text-[#F7EDE2]/55">No consultation bookings yet.</td></tr>';
            return;
        }
        tbody.innerHTML = adminConsultations.map(c => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-4 text-xs text-[#F7EDE2]">#CON-${c.id}</td>
                <td class="px-5 py-4">
                    <div class="text-sm text-[#F7EDE2]">${escHtml(c.customer_name || '')}</div>
                    <div class="text-xs text-[#F7EDE2]/60">${escHtml(c.customer_email || '')} · ${escHtml(c.customer_phone || '')}</div>
                </td>
                <td class="px-5 py-4 text-xs">${escHtml(c.preferred_date || '—')}</td>
                <td class="px-5 py-4 text-xs">
                    <div>${Number(c.fee_amount || 0) > 0 ? `₦${Number(c.fee_amount).toLocaleString()}` : 'Free Promo'} (${escHtml(c.payment_status || '')})</div>
                    <div class="text-[#B0646D] uppercase mt-0.5">${escHtml(c.status || 'requested')}</div>
                </td>
                <td class="px-5 py-4 space-x-2 whitespace-nowrap">
                    <button type="button" onclick="zeOpenConsultationModal(${c.id})" class="px-3 py-1 border border-[#F7EDE2]/25 text-xs uppercase text-[#F7EDE2] hover:bg-[#360000]/30">Notes</button>
                    <button type="button" onclick="zeOpenSelectionFromConsult(${c.id})" class="px-3 py-1 border border-[#360000] text-xs uppercase text-[#B0646D] hover:text-[#F7EDE2]">Curate Pieces</button>
                </td>
            </tr>
        `).join('');
    }

    function renderCuratedSelectionsList() {
        const list = document.getElementById('curatedSelectionsAdminList');
        if (!list) return;
        if (!adminSelections.length) {
            list.innerHTML = '<p class="col-span-full text-sm text-[#F7EDE2]/55">No Curated Selections created yet.</p>';
            return;
        }
        list.innerHTML = adminSelections.map(s => `
            <article class="bg-[#14090B] border border-[#F7EDE2]/14 p-5 space-y-3">
                <div class="flex justify-between gap-2">
                    <div>
                        <span class="text-[11px] uppercase tracking-[0.16em] text-[#B0646D]">${escHtml(s.customer_email || '')}</span>
                        <h3 class="font-serif text-2xl text-[#F7EDE2] mt-0.5">${escHtml(s.title)}</h3>
                    </div>
                    <button type="button" onclick="zeDeleteCuratedSelection(${s.id})" class="text-xs text-[#B0646D] hover:text-red-300 self-start">Delete</button>
                </div>
                ${s.notes ? `<p class="text-xs text-[#F7EDE2]/75">${escHtml(s.notes)}</p>` : ''}
                <p class="text-xs text-[#F7EDE2]/55">${Array.isArray(s.items) ? s.items.length : 0} Art Pieces included</p>
            </article>
        `).join('');
    }

    window.zeOpenConsultationModal = function (id) {
        const c = adminConsultations.find(x => Number(x.id) === Number(id));
        if (!c) return;
        document.getElementById('conEditId').value = c.id;
        document.getElementById('conModalTitle').textContent = `Consultation #CON-${c.id} · ${c.customer_name}`;
        document.getElementById('conStatusSelect').value = c.status || 'requested';
        document.getElementById('conFitInput').value = c.fit_preferences || '';
        document.getElementById('conUndertoneInput').value = c.undertone_notes || '';
        document.getElementById('conColourPaletteInput').value = c.colour_palette_notes || '';
        document.getElementById('conMeasInput').value = c.measurements_snapshot ? JSON.stringify(c.measurements_snapshot) : '';
        document.getElementById('conRepNotesInput').value = c.rep_notes || '';
        const m = document.getElementById('consultationModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    document.getElementById('consultationForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('conEditId').value;
        let measObj = undefined;
        const rawM = document.getElementById('conMeasInput').value.trim();
        if (rawM) {
            try { measObj = JSON.parse(rawM); } catch (_) { measObj = rawM; }
        }
        try {
            const res = await fetch(`${API_ROOT}/api/admin/consultations/${id}`, {
                method: 'PUT',
                headers: headersJson,
                body: JSON.stringify({
                    status: document.getElementById('conStatusSelect').value,
                    fit_preferences: document.getElementById('conFitInput').value.trim(),
                    undertone_notes: document.getElementById('conUndertoneInput').value.trim(),
                    colour_palette_notes: document.getElementById('conColourPaletteInput').value.trim(),
                    measurements_snapshot: measObj,
                    rep_notes: document.getElementById('conRepNotesInput').value.trim()
                })
            });
            if (!res.ok) throw new Error('Update failed');
            showToast('Consultation notes saved');
            const m = document.getElementById('consultationModal');
            m.classList.add('hidden');
            m.classList.remove('flex');
            loadConsultationsAdmin();
        } catch (err) {
            showToast(err.message || 'Save failed', true);
        }
    });

    let csDraftRows = [];
    function renderCsRows() {
        const wrap = document.getElementById('csItemsRows');
        const prods = Array.isArray(window.ZE_ADMIN_PRODUCTS) ? window.ZE_ADMIN_PRODUCTS : [];
        if (!wrap) return;
        wrap.innerHTML = csDraftRows.map((row, idx) => `
            <div class="grid sm:grid-cols-12 gap-2 items-center bg-[#0E0708] p-2 border border-[#F7EDE2]/15">
                <select class="sm:col-span-5 bg-[#14090B] border border-[#F7EDE2]/20 text-xs text-[#F7EDE2] px-2 py-1.5" onchange="zeCsRowChange(${idx}, 'product_id', Number(this.value))">
                    ${prods.map(p => `<option value="${p.id}" ${Number(row.product_id) === Number(p.id) ? 'selected' : ''}>${escHtml(p.title)}</option>`).join('')}
                </select>
                <input type="text" value="${escHtml(row.recommended_size || 'M')}" placeholder="Size" class="sm:col-span-2 bg-[#14090B] border border-[#F7EDE2]/20 text-xs text-[#F7EDE2] px-2 py-1.5" onchange="zeCsRowChange(${idx}, 'recommended_size', this.value)">
                <input type="text" value="${escHtml(row.note || '')}" placeholder="Why it suits them..." class="sm:col-span-4 bg-[#14090B] border border-[#F7EDE2]/20 text-xs text-[#F7EDE2] px-2 py-1.5" onchange="zeCsRowChange(${idx}, 'note', this.value)">
                <button type="button" class="sm:col-span-1 text-red-300 text-xs" onclick="zeCsRemoveRow(${idx})">×</button>
            </div>
        `).join('');
    }
    window.zeCsRowChange = function (idx, field, val) {
        if (csDraftRows[idx]) csDraftRows[idx][field] = val;
    };
    window.zeCsRemoveRow = function (idx) {
        csDraftRows = csDraftRows.filter((_, i) => i !== idx);
        renderCsRows();
    };

    function addEmptyCsRow() {
        const firstP = (window.ZE_ADMIN_PRODUCTS || [])[0];
        csDraftRows.push({ product_id: firstP ? firstP.id : null, recommended_size: 'M', note: '' });
        renderCsRows();
    }

    document.getElementById('csAddPieceRowBtn')?.addEventListener('click', addEmptyCsRow);

    function openSelectionBuilder(email = '', consultId = '') {
        document.getElementById('curatedSelectionForm').reset();
        document.getElementById('csConsultationId').value = consultId || '';
        document.getElementById('csEmailInput').value = email || '';
        csDraftRows = [];
        addEmptyCsRow();
        const m = document.getElementById('curatedSelectionModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    }

    document.getElementById('addCuratedSelectionBtn')?.addEventListener('click', () => openSelectionBuilder());
    window.zeOpenSelectionFromConsult = function (id) {
        const c = adminConsultations.find(x => Number(x.id) === Number(id));
        if (!c) return;
        openSelectionBuilder(c.customer_email, c.id);
    };

    window.zeDeleteCuratedSelection = async function (id) {
        if (!confirm('Delete this Curated Selection?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/curated-selections/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Delete failed');
            showToast('Curated Selection deleted');
            loadConsultationsAdmin();
        } catch (err) {
            showToast(err.message || 'Delete failed', true);
        }
    };

    document.getElementById('curatedSelectionForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            consultation_id: document.getElementById('csConsultationId').value || null,
            customer_email: document.getElementById('csEmailInput').value.trim(),
            title: document.getElementById('csTitleInput').value.trim(),
            notes: document.getElementById('csNotesInput').value.trim(),
            items: csDraftRows.filter(r => r.product_id)
        };
        try {
            const res = await fetch(`${API_ROOT}/api/admin/curated-selections`, {
                method: 'POST',
                headers: headersJson,
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Save failed');
            showToast('Curated Selection saved & emailed to customer');
            const m = document.getElementById('curatedSelectionModal');
            m.classList.add('hidden');
            m.classList.remove('flex');
            loadConsultationsAdmin();
        } catch (err) {
            showToast(err.message || 'Save failed', true);
        }
    });

    // -----------------------------------------------------------------
    // Discounts, Shipping Rates & Spa Entitlements
    // -----------------------------------------------------------------
    let adminDiscounts = [];
    let adminShipping = [];
    let adminSpa = [];
    let adminSpaConfig = {
        enabled: true,
        threshold: 50000,
        location: 'Gwarinpa, Abuja',
        contact_phone: '+234 701 748 3293',
        validity_days: 7
    };

    function renderSpaRulesSummary() {
        const el = document.getElementById('spaRulesSummary');
        if (!el) return;
        const status = adminSpaConfig.enabled ? 'Active' : 'Paused';
        el.textContent = `${status} · Orders ≥ ₦${Number(adminSpaConfig.threshold || 50000).toLocaleString()} · ${adminSpaConfig.location || 'Gwarinpa, Abuja'} · Valid ${Number(adminSpaConfig.validity_days || 7)} days · ${adminSpaConfig.contact_phone || '+234 701 748 3293'}`;
    }

    async function loadPromoOpsAdmin() {
        try {
            const bust = `_t=${Date.now()}`;
            const fetchOpts = { cache: 'no-store', headers: { 'Authorization': `Bearer ${token}` } };
            const [resD, resS, resSpa, resSet] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/discount-codes?${bust}`, fetchOpts),
                fetch(`${API_ROOT}/api/admin/shipping-rates?${bust}`, fetchOpts),
                fetch(`${API_ROOT}/api/admin/spa-entitlements?${bust}`, fetchOpts),
                fetch(`${API_ROOT}/api/admin/settings?${bust}`, fetchOpts)
            ]);
            const dData = resD.ok ? await resD.json() : { items: [] };
            const sData = resS.ok ? await resS.json() : { items: [] };
            const spaData = resSpa.ok ? await resSpa.json() : { items: [] };
            if (resSet.ok) {
                const setData = await resSet.json();
                if (setData?.settings?.spa_config) {
                    adminSpaConfig = { ...adminSpaConfig, ...setData.settings.spa_config };
                }
            }
            adminDiscounts = Array.isArray(dData.items) ? dData.items : [];
            adminShipping = Array.isArray(sData.items) ? sData.items : [];
            adminSpa = Array.isArray(spaData.items) ? spaData.items : [];
            renderDiscounts();
            renderShipping();
            renderSpaRulesSummary();
            renderSpa();
        } catch (err) {
            console.error(err);
            showToast('Failed to load operational promo settings', true);
        }
    }

    function syncDiscountTypeUI() {
        const typeEl = document.getElementById('dcType');
        const labelEl = document.getElementById('dcValueLabel');
        const valEl = document.getElementById('dcValue');
        if (!typeEl || !valEl) return;
        if (typeEl.value === 'percent') {
            if (labelEl) labelEl.textContent = 'Percentage Off (%)';
            valEl.setAttribute('max', '100');
            valEl.setAttribute('min', '1');
            valEl.placeholder = 'e.g. 15';
        } else {
            if (labelEl) labelEl.textContent = 'Fixed Amount Off (₦)';
            valEl.removeAttribute('max');
            valEl.setAttribute('min', '1');
            valEl.placeholder = 'e.g. 5000';
        }
    }

    document.getElementById('dcType')?.addEventListener('change', syncDiscountTypeUI);

    function renderDiscounts() {
        const tbody = document.getElementById('discountsTableBody');
        if (!tbody) return;
        if (!adminDiscounts.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-6 text-center text-[#F7EDE2]/55">No promo codes yet. Click “+ Create Promo Code” to add one.</td></tr>';
            return;
        }
        tbody.innerHTML = adminDiscounts.map(d => {
            const isActive = Number(d.is_active) === 1;
            const codeSafe = escHtml(d.code);
            const valueLabel = d.type === 'percent' ? `${Number(d.value)}% OFF` : `₦${Number(d.value).toLocaleString()} OFF`;
            return `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 font-medium text-[#F7EDE2] whitespace-nowrap">
                    <span class="font-mono tracking-wider">${codeSafe}</span>
                    <button type="button" onclick="zeCopyPromoCode('${codeSafe}')" class="ml-2 text-[10px] uppercase tracking-[0.12em] text-[#B0646D] hover:text-[#F7EDE2] underline">Copy</button>
                </td>
                <td class="px-5 py-3 font-medium text-[#F7EDE2]">${valueLabel}</td>
                <td class="px-5 py-3">₦${Number(d.min_order || 0).toLocaleString()}</td>
                <td class="px-5 py-3">${d.used_count || 0} / ${d.max_uses || '∞'}</td>
                <td class="px-5 py-3">
                    <span class="text-[11px] uppercase tracking-[0.12em] ${isActive ? 'text-green-400' : 'text-[#F7EDE2]/45'}">${isActive ? 'Active' : 'Paused'}</span>
                </td>
                <td class="px-5 py-3 space-x-2 whitespace-nowrap">
                    <button type="button" onclick="zeToggleDiscountActive(${d.id}, ${isActive ? 0 : 1})" class="px-2 py-0.5 border border-[#F7EDE2]/25 text-[11px] uppercase">${isActive ? 'Pause' : 'Activate'}</button>
                    <button type="button" onclick="zeEditDiscount(${d.id})" class="text-xs underline">Edit</button>
                    <button type="button" onclick="zeDeleteDiscount(${d.id})" class="text-xs text-[#B0646D]">Delete</button>
                </td>
            </tr>`;
        }).join('');
    }

    window.zeCopyPromoCode = function (code) {
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(code).then(() => showToast(`Copied promo code ${code}`)).catch(() => showToast(code));
        } else {
            showToast(code);
        }
    };

    window.zeToggleDiscountActive = async function (id, nextActive) {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/discount-codes/${id}`, {
                method: 'PUT',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify({ is_active: nextActive ? 1 : 0 })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not update promo code status', true);
            showToast(nextActive ? 'Promo code activated' : 'Promo code paused');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error updating promo code', true);
        }
    };

    function renderShipping() {
        const tbody = document.getElementById('shippingTableBody');
        if (!tbody) return;
        if (!adminShipping.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">No shipping zones configured yet.</td></tr>';
            return;
        }
        tbody.innerHTML = adminShipping.map(s => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 text-[#F7EDE2]">${escHtml(s.state_or_zone)}</td>
                <td class="px-5 py-3">₦${Number(s.base_fee || 0).toLocaleString()}</td>
                <td class="px-5 py-3">₦${Number(s.per_kg_fee || 0).toLocaleString()}</td>
                <td class="px-5 py-3">${escHtml(s.estimated_days || '')}</td>
                <td class="px-5 py-3 space-x-2 whitespace-nowrap">
                    <button type="button" onclick="zeEditShipping(${s.id})" class="text-xs underline">Edit</button>
                    <button type="button" onclick="zeDeleteShipping(${s.id})" class="text-xs text-[#B0646D]">Delete</button>
                </td>
            </tr>
        `).join('');
    }

    function renderSpa() {
        const tbody = document.getElementById('spaTableBody');
        if (!tbody) return;
        if (!adminSpa.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-6 text-center text-[#F7EDE2]/55">No spa vouchers issued yet. Click “+ Issue Voucher” to add one manually, or “Edit Rules” to adjust the offer.</td></tr>';
            return;
        }
        tbody.innerHTML = adminSpa.map(row => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 font-medium text-[#F7EDE2]">${escHtml(row.code)}</td>
                <td class="px-5 py-3">${row.order_id ? `#${row.order_id}` : 'Manual'}</td>
                <td class="px-5 py-3">${escHtml(row.customer_email || '—')}</td>
                <td class="px-5 py-3 text-xs">${row.expires_at ? new Date(row.expires_at).toLocaleDateString() : '—'}</td>
                <td class="px-5 py-3 text-xs uppercase text-[#B0646D]">${Number(row.redeemed) === 1 ? 'Redeemed' : 'Available'}</td>
                <td class="px-5 py-3 space-x-2 whitespace-nowrap">
                    <button type="button" onclick="zeEditSpa(${row.id})" class="text-xs underline">Edit</button>
                    <button type="button" onclick="zeToggleSpaRedeem(${row.id}, ${Number(row.redeemed) === 1 ? 0 : 1})" class="px-2 py-0.5 border border-[#F7EDE2]/25 text-xs uppercase">
                        ${Number(row.redeemed) === 1 ? 'Undo' : 'Redeem'}
                    </button>
                    <button type="button" onclick="zeDeleteSpa(${row.id})" class="text-xs text-[#B0646D]">Delete</button>
                </td>
            </tr>
        `).join('');
    }

    document.getElementById('addDiscountBtn')?.addEventListener('click', () => {
        document.getElementById('discountForm').reset();
        document.getElementById('dcId').value = '';
        document.getElementById('dcType').value = 'percent';
        document.getElementById('dcActive').checked = true;
        const t = document.getElementById('discountModalTitle');
        if (t) t.textContent = 'Create Promo Code';
        syncDiscountTypeUI();
        const m = document.getElementById('discountModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    });

    window.zeEditDiscount = function (id) {
        const d = adminDiscounts.find(x => Number(x.id) === Number(id));
        if (!d) return;
        document.getElementById('dcId').value = d.id;
        document.getElementById('dcCode').value = d.code;
        document.getElementById('dcType').value = d.type;
        document.getElementById('dcValue').value = d.value;
        document.getElementById('dcMinOrder').value = d.min_order || '';
        document.getElementById('dcMaxUses').value = d.max_uses || '';
        document.getElementById('dcStart').value = d.starts_at ? String(d.starts_at).slice(0, 10) : '';
        document.getElementById('dcEnd').value = d.ends_at ? String(d.ends_at).slice(0, 10) : '';
        document.getElementById('dcActive').checked = Number(d.is_active) === 1;
        const t = document.getElementById('discountModalTitle');
        if (t) t.textContent = 'Edit Promo Code';
        syncDiscountTypeUI();
        const m = document.getElementById('discountModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteDiscount = async function (id) {
        if (!confirm('Delete this promo code?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/discount-codes/${id}`, {
                method: 'DELETE',
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not delete promo code', true);
            showToast('Promo code deleted');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error deleting promo code', true);
        }
    };

    document.getElementById('discountForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('dcId').value;
        const type = document.getElementById('dcType').value;
        const val = Number(document.getElementById('dcValue').value);
        if (!Number.isFinite(val) || val <= 0) {
            return showToast('Enter a discount value greater than 0', true);
        }
        if (type === 'percent' && val > 100) {
            return showToast('Percentage must be between 1 and 100', true);
        }
        const payload = {
            code: document.getElementById('dcCode').value.trim().toUpperCase().replace(/\s+/g, ''),
            type,
            value: val,
            min_order: Number(document.getElementById('dcMinOrder').value || 0),
            max_uses: document.getElementById('dcMaxUses').value ? Number(document.getElementById('dcMaxUses').value) : null,
            starts_at: document.getElementById('dcStart').value || null,
            ends_at: document.getElementById('dcEnd').value || null,
            is_active: document.getElementById('dcActive').checked ? 1 : 0
        };
        try {
            const res = await fetch(id ? `${API_ROOT}/api/admin/discount-codes/${id}` : `${API_ROOT}/api/admin/discount-codes`, {
                method: id ? 'PUT' : 'POST',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not save promo code', true);
            showToast(id ? 'Promo code updated' : `Promo code ${payload.code} created`);
            document.getElementById('discountModal').classList.add('hidden');
            document.getElementById('discountModal').classList.remove('flex');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error saving promo code', true);
        }
    });

    document.getElementById('addShippingBtn')?.addEventListener('click', () => {
        document.getElementById('shippingForm').reset();
        document.getElementById('srId').value = '';
        document.getElementById('srActive').checked = true;
        const m = document.getElementById('shippingModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    });

    window.zeEditShipping = function (id) {
        const s = adminShipping.find(x => Number(x.id) === Number(id));
        if (!s) return;
        document.getElementById('srId').value = s.id;
        document.getElementById('srZone').value = s.state_or_zone;
        document.getElementById('srBase').value = s.base_fee;
        document.getElementById('srPerKg').value = s.per_kg_fee;
        document.getElementById('srEta').value = s.estimated_days || '';
        document.getElementById('srActive').checked = Number(s.is_active) === 1;
        const m = document.getElementById('shippingModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteShipping = async function (id) {
        if (!confirm('Delete this shipping zone?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/shipping-rates/${id}`, {
                method: 'DELETE',
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not delete shipping zone', true);
            showToast('Shipping zone deleted');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error deleting shipping zone', true);
        }
    };

    document.getElementById('shippingForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('srId').value;
        const payload = {
            state_or_zone: document.getElementById('srZone').value.trim(),
            base_fee: Number(document.getElementById('srBase').value),
            per_kg_fee: Number(document.getElementById('srPerKg').value),
            estimated_days: document.getElementById('srEta').value.trim(),
            is_active: document.getElementById('srActive').checked ? 1 : 0
        };
        try {
            const res = await fetch(id ? `${API_ROOT}/api/admin/shipping-rates/${id}` : `${API_ROOT}/api/admin/shipping-rates`, {
                method: id ? 'PUT' : 'POST',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not save shipping zone', true);
            showToast('Shipping rate saved');
            document.getElementById('shippingModal').classList.add('hidden');
            document.getElementById('shippingModal').classList.remove('flex');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error saving shipping rate', true);
        }
    });

    document.getElementById('addSpaBtn')?.addEventListener('click', () => {
        document.getElementById('spaForm').reset();
        document.getElementById('spaId').value = '';
        document.getElementById('spaModalTitle').textContent = 'Issue Spa Voucher';
        document.getElementById('spaLocation').value = adminSpaConfig.location || 'Gwarinpa, Abuja';
        document.getElementById('spaPhone').value = adminSpaConfig.contact_phone || '+234 701 748 3293';
        const days = Number(adminSpaConfig.validity_days || 7);
        document.getElementById('spaExpires').value = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        document.getElementById('spaRedeemed').checked = false;
        const m = document.getElementById('spaModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    });

    window.zeEditSpa = function (id) {
        const row = adminSpa.find(x => Number(x.id) === Number(id));
        if (!row) return;
        document.getElementById('spaId').value = row.id;
        document.getElementById('spaModalTitle').textContent = 'Edit Spa Voucher';
        document.getElementById('spaCode').value = row.code || '';
        document.getElementById('spaOrderId').value = row.order_id || '';
        document.getElementById('spaEmail').value = row.customer_email || '';
        document.getElementById('spaLocation').value = row.location || 'Gwarinpa, Abuja';
        document.getElementById('spaPhone').value = row.contact_phone || '+234 701 748 3293';
        document.getElementById('spaExpires').value = row.expires_at ? new Date(row.expires_at).toISOString().slice(0, 10) : '';
        document.getElementById('spaRedeemed').checked = Number(row.redeemed) === 1;
        const m = document.getElementById('spaModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteSpa = async function (id) {
        if (!confirm('Delete this spa voucher?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/spa-entitlements/${id}`, {
                method: 'DELETE',
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not delete spa voucher', true);
            showToast('Spa voucher deleted');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error deleting spa voucher', true);
        }
    };

    document.getElementById('spaForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('spaId').value;
        const orderIdVal = document.getElementById('spaOrderId').value.trim();
        const payload = {
            code: document.getElementById('spaCode').value.trim().toUpperCase(),
            order_id: orderIdVal ? Number(orderIdVal) : null,
            customer_email: document.getElementById('spaEmail').value.trim(),
            location: document.getElementById('spaLocation').value.trim() || 'Gwarinpa, Abuja',
            contact_phone: document.getElementById('spaPhone').value.trim() || '+234 701 748 3293',
            expires_at: document.getElementById('spaExpires').value,
            redeemed: document.getElementById('spaRedeemed').checked ? 1 : 0
        };
        try {
            const res = await fetch(id ? `${API_ROOT}/api/admin/spa-entitlements/${id}` : `${API_ROOT}/api/admin/spa-entitlements`, {
                method: id ? 'PUT' : 'POST',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not save spa voucher', true);
            showToast(id ? 'Spa voucher updated' : `Spa voucher ${data.code || ''} issued`);
            document.getElementById('spaModal').classList.add('hidden');
            document.getElementById('spaModal').classList.remove('flex');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error saving spa voucher', true);
        }
    });

    document.getElementById('editSpaRulesBtn')?.addEventListener('click', () => {
        document.getElementById('spaRuleEnabled').checked = Boolean(adminSpaConfig.enabled);
        document.getElementById('spaRuleThreshold').value = Number(adminSpaConfig.threshold || 50000);
        document.getElementById('spaRuleValidityDays').value = Number(adminSpaConfig.validity_days || 7);
        document.getElementById('spaRuleLocation').value = adminSpaConfig.location || 'Gwarinpa, Abuja';
        document.getElementById('spaRulePhone').value = adminSpaConfig.contact_phone || '+234 701 748 3293';
        const m = document.getElementById('spaRulesModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    });

    document.getElementById('spaRulesForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nextConfig = {
            enabled: document.getElementById('spaRuleEnabled').checked,
            threshold: Number(document.getElementById('spaRuleThreshold').value || 50000),
            validity_days: Number(document.getElementById('spaRuleValidityDays').value || 7),
            location: document.getElementById('spaRuleLocation').value.trim() || 'Gwarinpa, Abuja',
            contact_phone: document.getElementById('spaRulePhone').value.trim() || '+234 701 748 3293'
        };
        try {
            const res = await fetch(`${API_ROOT}/api/admin/settings/spa_config`, {
                method: 'PUT',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify({ value: nextConfig })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not save spa rules', true);
            adminSpaConfig = nextConfig;
            renderSpaRulesSummary();
            showToast('Spa offer rules saved');
            document.getElementById('spaRulesModal').classList.add('hidden');
            document.getElementById('spaRulesModal').classList.remove('flex');
        } catch (err) {
            console.error(err);
            showToast('Network error saving spa rules', true);
        }
    });

    window.zeToggleSpaRedeem = async function (id, nextVal) {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/spa-entitlements/${id}/redeem`, {
                method: 'PUT',
                cache: 'no-store',
                headers: headersJson,
                body: JSON.stringify({ redeemed: nextVal })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(data.error || 'Could not update spa voucher', true);
            showToast('Spa entitlement updated');
            await loadPromoOpsAdmin();
        } catch (err) {
            console.error(err);
            showToast('Network error updating spa voucher', true);
        }
    };
})();
