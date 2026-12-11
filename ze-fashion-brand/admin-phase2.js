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

    async function loadPromoOpsAdmin() {
        try {
            const [resD, resS, resSpa] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/discount-codes`, { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch(`${API_ROOT}/api/admin/shipping-rates`, { headers: { 'Authorization': `Bearer ${token}` } }),
                fetch(`${API_ROOT}/api/admin/spa-entitlements`, { headers: { 'Authorization': `Bearer ${token}` } })
            ]);
            const dData = await resD.json();
            const sData = await resS.json();
            const spaData = await resSpa.json();
            adminDiscounts = Array.isArray(dData.items) ? dData.items : [];
            adminShipping = Array.isArray(sData.items) ? sData.items : [];
            adminSpa = Array.isArray(spaData.items) ? spaData.items : [];
            renderDiscounts();
            renderShipping();
            renderSpa();
        } catch (err) {
            console.error(err);
            showToast('Failed to load operational promo settings', true);
        }
    }

    function renderDiscounts() {
        const tbody = document.getElementById('discountsTableBody');
        if (!tbody) return;
        if (!adminDiscounts.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-6 text-center text-[#F7EDE2]/55">No discount codes yet.</td></tr>';
            return;
        }
        tbody.innerHTML = adminDiscounts.map(d => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 font-medium text-[#F7EDE2]">${escHtml(d.code)}</td>
                <td class="px-5 py-3">${d.type === 'percent' ? `${Number(d.value)}%` : `₦${Number(d.value).toLocaleString()}`}</td>
                <td class="px-5 py-3">₦${Number(d.min_order || 0).toLocaleString()}</td>
                <td class="px-5 py-3">${d.used_count || 0} / ${d.max_uses || '∞'}</td>
                <td class="px-5 py-3">${Number(d.is_active) === 1 ? 'Active' : 'Paused'}</td>
                <td class="px-5 py-3 space-x-2">
                    <button type="button" onclick="zeEditDiscount(${d.id})" class="text-xs underline">Edit</button>
                    <button type="button" onclick="zeDeleteDiscount(${d.id})" class="text-xs text-[#B0646D]">Delete</button>
                </td>
            </tr>
        `).join('');
    }

    function renderShipping() {
        const tbody = document.getElementById('shippingTableBody');
        if (!tbody) return;
        tbody.innerHTML = adminShipping.map(s => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 text-[#F7EDE2]">${escHtml(s.state_or_zone)}</td>
                <td class="px-5 py-3">₦${Number(s.base_fee || 0).toLocaleString()}</td>
                <td class="px-5 py-3">₦${Number(s.per_kg_fee || 0).toLocaleString()}</td>
                <td class="px-5 py-3">${escHtml(s.estimated_days || '')}</td>
                <td class="px-5 py-3 space-x-2">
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
            tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-6 text-center text-[#F7EDE2]/55">No spa entitlements issued yet.</td></tr>';
            return;
        }
        tbody.innerHTML = adminSpa.map(row => `
            <tr class="hover:bg-[#360000]/10">
                <td class="px-5 py-3 font-medium text-[#F7EDE2]">${escHtml(row.code)}</td>
                <td class="px-5 py-3">#${row.order_id}</td>
                <td class="px-5 py-3">${escHtml(row.customer_email || '—')}</td>
                <td class="px-5 py-3 text-xs">${new Date(row.expires_at).toLocaleDateString()}</td>
                <td class="px-5 py-3 text-xs uppercase text-[#B0646D]">${Number(row.redeemed) === 1 ? 'Redeemed' : 'Available'}</td>
                <td class="px-5 py-3">
                    <button type="button" onclick="zeToggleSpaRedeem(${row.id}, ${Number(row.redeemed) === 1 ? 0 : 1})" class="px-2.5 py-1 border border-[#F7EDE2]/25 text-xs uppercase">
                        ${Number(row.redeemed) === 1 ? 'Undo' : 'Mark Redeemed'}
                    </button>
                </td>
            </tr>
        `).join('');
    }

    document.getElementById('addDiscountBtn')?.addEventListener('click', () => {
        document.getElementById('discountForm').reset();
        document.getElementById('dcId').value = '';
        document.getElementById('dcActive').checked = true;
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
        document.getElementById('dcStart').value = d.starts_at || '';
        document.getElementById('dcEnd').value = d.ends_at || '';
        document.getElementById('dcActive').checked = Number(d.is_active) === 1;
        const m = document.getElementById('discountModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.zeDeleteDiscount = async function (id) {
        if (!confirm('Delete this discount code?')) return;
        await fetch(`${API_ROOT}/api/admin/discount-codes/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        loadPromoOpsAdmin();
    };

    document.getElementById('discountForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('dcId').value;
        const payload = {
            code: document.getElementById('dcCode').value.trim().toUpperCase(),
            type: document.getElementById('dcType').value,
            value: Number(document.getElementById('dcValue').value),
            min_order: Number(document.getElementById('dcMinOrder').value || 0),
            max_uses: document.getElementById('dcMaxUses').value ? Number(document.getElementById('dcMaxUses').value) : null,
            starts_at: document.getElementById('dcStart').value || null,
            ends_at: document.getElementById('dcEnd').value || null,
            is_active: document.getElementById('dcActive').checked ? 1 : 0
        };
        const res = await fetch(id ? `${API_ROOT}/api/admin/discount-codes/${id}` : `${API_ROOT}/api/admin/discount-codes`, {
            method: id ? 'PUT' : 'POST',
            headers: headersJson,
            body: JSON.stringify(payload)
        });
        if (!res.ok) return showToast('Could not save discount code', true);
        showToast('Discount code saved');
        document.getElementById('discountModal').classList.add('hidden');
        document.getElementById('discountModal').classList.remove('flex');
        loadPromoOpsAdmin();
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
        await fetch(`${API_ROOT}/api/admin/shipping-rates/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        loadPromoOpsAdmin();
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
        const res = await fetch(id ? `${API_ROOT}/api/admin/shipping-rates/${id}` : `${API_ROOT}/api/admin/shipping-rates`, {
            method: id ? 'PUT' : 'POST',
            headers: headersJson,
            body: JSON.stringify(payload)
        });
        if (!res.ok) return showToast('Could not save shipping zone', true);
        showToast('Shipping rate saved');
        document.getElementById('shippingModal').classList.add('hidden');
        document.getElementById('shippingModal').classList.remove('flex');
        loadPromoOpsAdmin();
    });

    window.zeToggleSpaRedeem = async function (id, nextVal) {
        const res = await fetch(`${API_ROOT}/api/admin/spa-entitlements/${id}/redeem`, {
            method: 'PUT',
            headers: headersJson,
            body: JSON.stringify({ redeemed: nextVal })
        });
        if (res.ok) {
            showToast('Spa entitlement updated');
            loadPromoOpsAdmin();
        }
    };
})();
