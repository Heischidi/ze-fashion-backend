// =====================================================================
// ZË — Phase 3 Admin Extensions (Internal Packing Records,
// Delivery Riders Directory & Post-Delivery Complaints Queue)
// =====================================================================
(function () {
    const ctx = window.ZE_ADMIN_CTX;
    if (!ctx) return;

    const { API_ROOT, token, showSection, fetchOrders, escHtml } = ctx;
    const authHeaders = { 'Authorization': `Bearer ${token}` };
    const jsonHeaders = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };

    function notify(msg) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg);
            return;
        }
        const t = document.getElementById('toast');
        const m = document.getElementById('toastMessage');
        if (t && m) {
            m.textContent = msg;
            t.classList.remove('translate-y-20', 'opacity-0');
            setTimeout(() => t.classList.add('translate-y-20', 'opacity-0'), 3000);
        }
    }

    const navFulfilmentOps = document.getElementById('navFulfilmentOps');
    const fulfilmentOpsSection = document.getElementById('fulfilmentOpsSection');

    if (navFulfilmentOps) {
        navFulfilmentOps.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(fulfilmentOpsSection, navFulfilmentOps);
            loadFulfilmentOpsAdmin();
        });
    }

    let ridersList = [];
    let complaintsList = [];
    let activePackingMedia = [];

    const DEFAULT_CHECKLIST_ITEMS = [
        { key: 'garment_checked', label: 'Garment pressed & threads checked' },
        { key: 'care_card_enclosed', label: 'Piece Notes & Care card enclosed' },
        { key: 'gift_verified', label: 'Gift packaging / price-free slip verified' },
        { key: 'sealed_verified', label: 'Tamper seal & outer label verified' }
    ];
    let checklistTemplate = [...DEFAULT_CHECKLIST_ITEMS];
    let activeChecklistState = {};
    let draftChecklistItems = [];

    async function loadChecklistTemplate() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/settings?_t=${Date.now()}`, {
                cache: 'no-store',
                headers: authHeaders
            });
            if (res.ok) {
                const data = await res.json();
                const saved = data?.settings?.packing_checklist;
                if (Array.isArray(saved) && saved.length > 0) {
                    const cleaned = saved
                        .filter((item) => item && typeof item.key === 'string' && typeof item.label === 'string' && item.label.trim())
                        .map((item) => ({ key: item.key.trim(), label: item.label.trim() }));
                    if (cleaned.length > 0) {
                        checklistTemplate = cleaned;
                        return checklistTemplate;
                    }
                }
            }
        } catch (err) {
            console.error('Failed to load checklist template:', err);
        }
        checklistTemplate = [...DEFAULT_CHECKLIST_ITEMS];
        return checklistTemplate;
    }

    function renderChecklistView() {
        const viewEl = document.getElementById('fulChecklistView');
        if (!viewEl) return;
        viewEl.innerHTML = checklistTemplate.map((item) => `
            <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" data-chk-key="${escHtml(item.key)}" class="accent-[#360000]" ${activeChecklistState[item.key] ? 'checked' : ''}>
                <span>${escHtml(item.label)}</span>
            </label>
        `).join('');
        viewEl.querySelectorAll('input[data-chk-key]').forEach((cb) => {
            cb.addEventListener('change', () => {
                activeChecklistState[cb.getAttribute('data-chk-key')] = cb.checked;
            });
        });
    }

    function renderChecklistEditor(items) {
        const rowsEl = document.getElementById('fulChecklistEditRows');
        if (!rowsEl) return;
        rowsEl.innerHTML = items.map((item, idx) => `
            <div class="flex items-center gap-2" data-edit-chk-row="${idx}">
                <input type="text" data-edit-chk-input="${idx}" data-edit-chk-key="${escHtml(item.key)}" value="${escHtml(item.label)}"
                    placeholder="Checklist step..." class="flex-1 px-3 py-1.5 border border-[#F7EDE2]/20 bg-[#14090B] text-[#F7EDE2] text-xs">
                <button type="button" data-remove-chk-idx="${idx}" title="Remove item"
                    class="w-7 h-7 flex items-center justify-center border border-[#F7EDE2]/20 text-[#B0646D] hover:bg-[#360000] hover:text-[#F7EDE2] text-sm">&times;</button>
            </div>
        `).join('');

        rowsEl.querySelectorAll('input[data-edit-chk-input]').forEach((inp) => {
            inp.addEventListener('input', () => {
                const i = Number(inp.getAttribute('data-edit-chk-input'));
                if (draftChecklistItems[i]) draftChecklistItems[i].label = inp.value;
            });
        });

        rowsEl.querySelectorAll('button[data-remove-chk-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.getAttribute('data-remove-chk-idx'));
                draftChecklistItems.splice(i, 1);
                renderChecklistEditor(draftChecklistItems);
            });
        });
    }

    function setChecklistEditorOpen(isOpen) {
        const viewEl = document.getElementById('fulChecklistView');
        const editorEl = document.getElementById('fulChecklistEditor');
        const toggleBtn = document.getElementById('fulToggleEditChecklistBtn');
        if (viewEl) viewEl.classList.toggle('hidden', isOpen);
        if (editorEl) editorEl.classList.toggle('hidden', !isOpen);
        if (toggleBtn) toggleBtn.textContent = isOpen ? 'Done' : 'Edit Checklist';
    }

    document.getElementById('fulToggleEditChecklistBtn')?.addEventListener('click', () => {
        const editorEl = document.getElementById('fulChecklistEditor');
        const opening = editorEl ? editorEl.classList.contains('hidden') : false;
        if (opening) {
            draftChecklistItems = checklistTemplate.map((item) => ({ key: item.key, label: item.label }));
            renderChecklistEditor(draftChecklistItems);
        }
        setChecklistEditorOpen(opening);
    });

    document.getElementById('fulAddChecklistItemBtn')?.addEventListener('click', () => {
        const nextKey = `item_${Date.now().toString(36)}_${draftChecklistItems.length}`;
        draftChecklistItems.push({ key: nextKey, label: '' });
        renderChecklistEditor(draftChecklistItems);
        const inputs = document.querySelectorAll('#fulChecklistEditRows input[data-edit-chk-input]');
        const last = inputs[inputs.length - 1];
        if (last) last.focus();
    });

    document.getElementById('fulCancelChecklistBtn')?.addEventListener('click', () => {
        setChecklistEditorOpen(false);
    });

    document.getElementById('fulSaveChecklistBtn')?.addEventListener('click', async () => {
        const cleaned = draftChecklistItems
            .map((item) => ({ key: String(item.key || '').trim(), label: String(item.label || '').trim() }))
            .filter((item) => item.key && item.label);
        if (!cleaned.length) {
            notify('Keep at least one checklist item');
            return;
        }
        try {
            const res = await fetch(`${API_ROOT}/api/admin/settings/packing_checklist`, {
                method: 'PUT',
                cache: 'no-store',
                headers: jsonHeaders,
                body: JSON.stringify({ value: cleaned })
            });
            if (!res.ok) throw new Error('Could not save checklist');
            checklistTemplate = cleaned;
            setChecklistEditorOpen(false);
            renderChecklistView();
            notify('Packing checklist updated');
        } catch (err) {
            console.error(err);
            notify(err.message || 'Failed to save checklist');
        }
    });

    // -----------------------------------------------------------------
    // Packing, Internal Checklist & Rider Modal (from Orders table)
    // -----------------------------------------------------------------
    async function ensureRidersLoaded() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/riders`, { headers: authHeaders });
            if (res.ok) {
                const data = await res.json();
                ridersList = Array.isArray(data) ? data : (data.items || []);
            }
        } catch (err) {
            console.error('Failed to fetch riders:', err);
        }
        return ridersList;
    }

    function populateRiderDropdown(selectedRiderId) {
        const select = document.getElementById('fulRiderSelect');
        if (!select) return;
        const activeRiders = ridersList.filter((r) => r.is_active !== false || String(r.id) === String(selectedRiderId));
        select.innerHTML = `<option value="">— No Rider Assigned Yet —</option>` + activeRiders.map((r) => `
            <option value="${r.id}" ${String(r.id) === String(selectedRiderId || '') ? 'selected' : ''}>
                ${escHtml(r.name)} (${escHtml(r.phone)})${r.vehicle_note ? ' — ' + escHtml(r.vehicle_note) : ''}
            </option>
        `).join('');
    }

    function renderPackingMediaGallery() {
        const gallery = document.getElementById('fulPackingMediaGallery');
        if (!gallery) return;
        if (!activePackingMedia.length) {
            gallery.innerHTML = '<p class="text-xs text-[#F7EDE2]/45">No packing photos or videos uploaded yet.</p>';
            return;
        }
        gallery.innerHTML = activePackingMedia.map((url, idx) => {
            const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(url) || url.includes('/video/');
            return `
                <div class="relative w-20 h-20 border border-[#F7EDE2]/20 bg-[#0E0708] overflow-hidden group">
                    ${isVideo
                        ? `<a href="${escHtml(url)}" target="_blank" rel="noopener" class="w-full h-full flex items-center justify-center text-[10px] uppercase tracking-[0.15em] text-[#B0646D] underline">Video ${idx + 1}</a>`
                        : `<a href="${escHtml(url)}" target="_blank" rel="noopener"><img src="${escHtml(url)}" alt="Packing media" class="w-full h-full object-cover"></a>`}
                    <button type="button" data-remove-media-idx="${idx}" title="Remove media"
                        class="absolute top-0.5 right-0.5 w-5 h-5 bg-[#0E0708]/90 text-[#F7EDE2] text-xs flex items-center justify-center hover:bg-[#360000]">&times;</button>
                </div>
            `;
        }).join('');

        gallery.querySelectorAll('[data-remove-media-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.getAttribute('data-remove-media-idx'));
                activePackingMedia.splice(i, 1);
                renderPackingMediaGallery();
            });
        });
    }

    function renderStatusHistory(history) {
        const listEl = document.getElementById('fulStatusHistoryList');
        if (!listEl) return;
        const rows = Array.isArray(history) ? history : [];
        if (!rows.length) {
            listEl.innerHTML = '<p class="text-[#F7EDE2]/45">No status transitions logged yet.</p>';
            return;
        }
        listEl.innerHTML = rows.slice().reverse().map((entry) => {
            const when = entry.at ? new Date(entry.at).toLocaleString() : '';
            return `<div class="flex justify-between gap-2 border-b border-[#F7EDE2]/10 pb-1">
                <span class="uppercase tracking-[0.14em] text-[#F7EDE2]/90">${escHtml((entry.status || '').replace(/_/g, ' '))}</span>
                <span class="text-[#F7EDE2]/55">${escHtml(entry.by || 'staff')} &middot; ${escHtml(when)}</span>
            </div>`;
        }).join('');
    }

    window.zeOpenFulfilmentModal = async function (orderId) {
        const modal = document.getElementById('fulfilmentModal');
        if (!modal) return;
        document.getElementById('fulOrderId').value = orderId;
        document.getElementById('fulOrderIdText').textContent = orderId;
        document.getElementById('fulPackingFiles').value = '';

        await Promise.all([ensureRidersLoaded(), loadChecklistTemplate()]);

        try {
            const res = await fetch(`${API_ROOT}/api/admin/orders/${orderId}/fulfilment`, {
                cache: 'no-store',
                headers: authHeaders
            });
            if (!res.ok) throw new Error('Failed to load fulfilment record');
            const data = await res.json();
            const ful = data.fulfilment || {};
            const chk = (ful.checklist && typeof ful.checklist === 'object') ? ful.checklist : {};

            document.getElementById('fulPickerName').value = ful.picker_name || '';
            document.getElementById('fulCheckerName').value = ful.checker_name || '';
            document.getElementById('fulPackerName').value = ful.packer_name || '';
            activeChecklistState = { ...chk };
            setChecklistEditorOpen(false);
            renderChecklistView();
            document.getElementById('fulTrackingRef').value = ful.tracking_reference || '';

            activePackingMedia = Array.isArray(ful.packing_media) ? [...ful.packing_media] : [];
            renderPackingMediaGallery();
            populateRiderDropdown(ful.rider_id);
            renderStatusHistory(ful.status_history);

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        } catch (err) {
            console.error(err);
            notify('Could not load packing & rider details');
        }
    };

    const fulfilmentForm = document.getElementById('fulfilmentForm');
    if (fulfilmentForm) {
        fulfilmentForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const orderId = document.getElementById('fulOrderId').value;
            const fd = new FormData();
            fd.append('picker_name', document.getElementById('fulPickerName').value.trim());
            fd.append('checker_name', document.getElementById('fulCheckerName').value.trim());
            fd.append('packer_name', document.getElementById('fulPackerName').value.trim());
            const checklistPayload = {};
            checklistTemplate.forEach((item) => {
                checklistPayload[item.key] = Boolean(activeChecklistState[item.key]);
            });
            fd.append('checklist', JSON.stringify(checklistPayload));
            fd.append('existing_packing_media', JSON.stringify(activePackingMedia));
            fd.append('rider_id', document.getElementById('fulRiderSelect').value || '');
            fd.append('tracking_reference', document.getElementById('fulTrackingRef').value.trim());

            const filesInput = document.getElementById('fulPackingFiles');
            if (filesInput && filesInput.files) {
                Array.from(filesInput.files).forEach((file) => fd.append('packing_files', file));
            }

            try {
                const res = await fetch(`${API_ROOT}/api/admin/orders/${orderId}/fulfilment`, {
                    method: 'PUT',
                    headers: authHeaders,
                    body: fd
                });
                if (!res.ok) throw new Error('Failed to save packing & rider record');
                notify('Packing record & rider saved');
                const modal = document.getElementById('fulfilmentModal');
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                if (typeof fetchOrders === 'function') fetchOrders();
            } catch (err) {
                console.error(err);
                notify('Error saving packing record');
            }
        });
    }

    // -----------------------------------------------------------------
    // Riders Directory & Post-Delivery Complaints Section
    // -----------------------------------------------------------------
    async function loadFulfilmentOpsAdmin() {
        try {
            const [resRiders, resComplaints] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/riders`, { headers: authHeaders }),
                fetch(`${API_ROOT}/api/admin/complaints`, { headers: authHeaders })
            ]);
            if (resRiders.ok) {
                const rd = await resRiders.json();
                ridersList = Array.isArray(rd) ? rd : (rd.items || []);
                renderRidersTable();
            }
            if (resComplaints.ok) {
                const cd = await resComplaints.json();
                complaintsList = cd.items || (Array.isArray(cd) ? cd : []);
                renderComplaintsTable();
            }
        } catch (err) {
            console.error('Error loading riders & complaints:', err);
            notify('Error loading riders & complaints');
        }
    }

    function renderRidersTable() {
        const tbody = document.getElementById('ridersTableBody');
        if (!tbody) return;
        if (!ridersList.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">No delivery riders added yet.</td></tr>';
            return;
        }
        tbody.innerHTML = ridersList.map((r) => `
            <tr class="hover:bg-[#360000]/10 transition-colors">
                <td class="px-5 py-3 text-[#F7EDE2] font-medium">${escHtml(r.name)}</td>
                <td class="px-5 py-3">${escHtml(r.phone)}</td>
                <td class="px-5 py-3 text-xs text-[#F7EDE2]/65">${escHtml(r.vehicle_note || '—')}</td>
                <td class="px-5 py-3">
                    <span class="px-2 py-1 text-[10px] uppercase tracking-[0.16em] border ${r.is_active !== false ? 'border-emerald-400/35 text-emerald-300' : 'border-[#F7EDE2]/20 text-[#F7EDE2]/50'}">
                        ${r.is_active !== false ? 'Active' : 'Inactive'}
                    </span>
                </td>
                <td class="px-5 py-3 space-x-2">
                    <button type="button" onclick="zeEditRider(${r.id})" class="text-xs uppercase tracking-[0.14em] border border-[#F7EDE2]/25 px-2.5 py-1 hover:bg-[#360000]">Edit</button>
                    <button type="button" onclick="zeDeleteRider(${r.id})" class="text-xs uppercase tracking-[0.14em] border border-red-400/30 text-red-300 px-2.5 py-1 hover:bg-red-900/40">Delete</button>
                </td>
            </tr>
        `).join('');
    }

    const addRiderBtn = document.getElementById('addRiderBtn');
    if (addRiderBtn) {
        addRiderBtn.addEventListener('click', () => {
            document.getElementById('riderId').value = '';
            document.getElementById('riderName').value = '';
            document.getElementById('riderPhone').value = '';
            document.getElementById('riderVehicleNote').value = '';
            document.getElementById('riderActive').checked = true;
            const modal = document.getElementById('riderModal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        });
    }

    window.zeEditRider = function (id) {
        const rider = ridersList.find((r) => Number(r.id) === Number(id));
        if (!rider) return;
        document.getElementById('riderId').value = rider.id;
        document.getElementById('riderName').value = rider.name || '';
        document.getElementById('riderPhone').value = rider.phone || '';
        document.getElementById('riderVehicleNote').value = rider.vehicle_note || '';
        document.getElementById('riderActive').checked = rider.is_active !== false;
        const modal = document.getElementById('riderModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    };

    window.zeDeleteRider = async function (id) {
        if (!confirm('Remove this delivery rider from the directory?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/riders/${id}`, {
                method: 'DELETE',
                headers: authHeaders
            });
            if (!res.ok) throw new Error('Delete failed');
            notify('Delivery rider removed');
            loadFulfilmentOpsAdmin();
        } catch (err) {
            console.error(err);
            notify('Failed to remove rider');
        }
    };

    const riderForm = document.getElementById('riderForm');
    if (riderForm) {
        riderForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('riderId').value;
            const payload = {
                name: document.getElementById('riderName').value.trim(),
                phone: document.getElementById('riderPhone').value.trim(),
                vehicle_note: document.getElementById('riderVehicleNote').value.trim(),
                is_active: document.getElementById('riderActive').checked
            };
            const url = id ? `${API_ROOT}/api/admin/riders/${id}` : `${API_ROOT}/api/admin/riders`;
            const method = id ? 'PUT' : 'POST';
            try {
                const res = await fetch(url, {
                    method,
                    headers: jsonHeaders,
                    body: JSON.stringify(payload)
                });
                if (!res.ok) throw new Error('Failed to save rider');
                notify('Delivery rider saved');
                const modal = document.getElementById('riderModal');
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                loadFulfilmentOpsAdmin();
            } catch (err) {
                console.error(err);
                notify('Error saving delivery rider');
            }
        });
    }

    function renderComplaintsTable() {
        const tbody = document.getElementById('complaintsAdminTableBody');
        if (!tbody) return;
        if (!complaintsList.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">No post-delivery complaints recorded.</td></tr>';
            return;
        }
        tbody.innerHTML = complaintsList.map((c) => {
            const snippet = (c.issue_summary || '').length > 90
                ? `${c.issue_summary.slice(0, 90)}...`
                : (c.issue_summary || '');
            const choiceText = c.refund_choice
                ? `<div class="text-[11px] text-[#B0646D] mt-1">Choice: ${escHtml(c.refund_choice.replace(/_/g, ' '))}${c.refund_amount ? ' · ₦' + Number(c.refund_amount).toLocaleString() : ''}</div>`
                : '';
            return `
                <tr class="hover:bg-[#360000]/10 transition-colors">
                    <td class="px-5 py-3">
                        <div class="text-[#F7EDE2] font-medium">Complaint #${c.id}</div>
                        <div class="text-xs text-[#F7EDE2]/55">Order #${c.order_id}</div>
                    </td>
                    <td class="px-5 py-3 text-xs">${escHtml(c.customer_email || 'Guest / Token Client')}</td>
                    <td class="px-5 py-3 text-xs text-[#F7EDE2]/80 max-w-xs">${escHtml(snippet)}</td>
                    <td class="px-5 py-3">
                        <span class="px-2 py-1 text-[10px] uppercase tracking-[0.16em] border border-[#F7EDE2]/25 text-[#F7EDE2]">
                            ${escHtml((c.status || 'open').replace(/_/g, ' '))}
                        </span>
                        ${choiceText}
                    </td>
                    <td class="px-5 py-3">
                        <div class="flex flex-wrap gap-2">
                            <button type="button" onclick="zeReviewComplaint(${c.id})" class="text-xs uppercase tracking-[0.16em] border border-[#360000] hover:bg-[#360000] text-[#F7EDE2] px-3 py-1.5">Review</button>
                            ${c.refund_choice === 'original_payment' && c.status !== 'closed'
                                ? `<button type="button" onclick="window.zeProcessPaystackRefund(${c.id})" class="text-xs uppercase tracking-[0.14em] border border-emerald-400/40 text-emerald-300 hover:bg-emerald-900/40 px-3 py-1.5">Process Refund</button>`
                                : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    window.zeProcessPaystackRefund = async function (id) {
        if (!confirm('Initiate Paystack / recorded refund for this complaint now?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/complaints/${id}/process-refund`, {
                method: 'POST',
                headers: authHeaders
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Refund failed');
            notify(data.mode === 'paystack' ? 'Paystack refund initiated & complaint closed' : 'Refund recorded & complaint closed');
            loadFulfilmentOpsAdmin();
        } catch (err) {
            console.error(err);
            notify(err.message || 'Error processing refund');
        }
    };

    window.zeReviewComplaint = function (id) {
        const c = complaintsList.find((item) => Number(item.id) === Number(id));
        if (!c) return;

        document.getElementById('crId').value = c.id;
        document.getElementById('crMetaText').textContent = `Complaint #${c.id} · Order #${c.order_id} · ${c.customer_email || 'Guest Client'}${c.refund_choice ? ' · Customer Choice: ' + c.refund_choice.replace(/_/g, ' ') : ''}`;
        document.getElementById('crIssueBox').textContent = c.issue_summary || '';
        document.getElementById('crStatus').value = c.status || 'open';
        document.getElementById('crResolutionType').value = c.resolution_type || '';
        document.getElementById('crRefundAmount').value = c.refund_amount || '';
        document.getElementById('crNotes').value = c.resolution_notes || '';

        const thumbs = document.getElementById('crEvidenceThumbs');
        const evidence = Array.isArray(c.evidence_urls) ? c.evidence_urls : [];
        thumbs.innerHTML = evidence.length
            ? evidence.map((u) => `<a href="${escHtml(u)}" target="_blank" rel="noopener" class="block w-16 h-16 border border-[#F7EDE2]/20 overflow-hidden"><img src="${escHtml(u)}" alt="Evidence" class="w-full h-full object-cover"></a>`).join('')
            : '<p class="text-xs text-[#F7EDE2]/45">No evidence photos attached.</p>';

        const modal = document.getElementById('complaintReviewModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    };

    const complaintReviewForm = document.getElementById('complaintReviewForm');
    if (complaintReviewForm) {
        complaintReviewForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('crId').value;
            const refundAmtVal = document.getElementById('crRefundAmount').value;
            const payload = {
                status: document.getElementById('crStatus').value,
                resolution_type: document.getElementById('crResolutionType').value || null,
                refund_amount: refundAmtVal ? Number(refundAmtVal) : null,
                resolution_notes: document.getElementById('crNotes').value.trim()
            };
            try {
                const res = await fetch(`${API_ROOT}/api/admin/complaints/${id}`, {
                    method: 'PUT',
                    headers: jsonHeaders,
                    body: JSON.stringify(payload)
                });
                if (!res.ok) throw new Error('Failed to update complaint');
                notify('Complaint updated & customer notified');
                const modal = document.getElementById('complaintReviewModal');
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                loadFulfilmentOpsAdmin();
            } catch (err) {
                console.error(err);
                notify('Error updating complaint');
            }
        });
    }
})();
