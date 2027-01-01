(function () {
    const API_ROOT = window.API_ROOT;
    const token = sessionStorage.getItem('ze_token');
    const user = JSON.parse(sessionStorage.getItem('ze_user') || '{}');
    const isStaff = window.zeIsStaffRole
        ? window.zeIsStaffRole(user.role)
        : ['super_admin', 'admin', 'operations', 'stylist', 'content', 'finance'].includes(String(user.role || '').toLowerCase());

    // Auth Check
    if (!token || !isStaff) {
        window.location.href = 'signin.html?redirect=admin.html';
        return;
    }

    try {
        localStorage.setItem('ze_launch_preview', JSON.stringify({ mode: 'staff', ts: Date.now() }));
    } catch (_) {}

    // Update User Name
    const adminUserSpan = document.getElementById('adminUser');
    if (adminUserSpan) {
        adminUserSpan.textContent = `${user.name || 'Staff'} (${user.role})`;
    }

    // Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (confirm('Are you sure you want to sign out?')) {
                sessionStorage.removeItem('ze_token');
                sessionStorage.removeItem('ze_user');
                localStorage.removeItem('ze_cart_v1');
                try {
                    localStorage.removeItem('ze_launch_preview');
                    sessionStorage.removeItem('ze_launch_gate_open');
                } catch (_) {}
                showToast('Signed out');
                setTimeout(() => window.location.href = 'index.html', 500);
            }
        });
    }

    // Navigation
    const navProducts = document.getElementById('navProducts');
    const navPalettes = document.getElementById('navPalettes');
    const navCurations = document.getElementById('navCurations');
    const navCms = document.getElementById('navCms');
    const navConsultations = document.getElementById('navConsultations');
    const navPromoOps = document.getElementById('navPromoOps');
    const navFulfilmentOps = document.getElementById('navFulfilmentOps');
    const navCampaigns = document.getElementById('navCampaigns');
    const navAnalytics = document.getElementById('navAnalytics');
    const navFinance = document.getElementById('navFinance');
    const navMedia = document.getElementById('navMedia');
    const navOrders = document.getElementById('navOrders');
    const navUsers = document.getElementById('navUsers');
    const productsSection = document.getElementById('productsSection');
    const palettesSection = document.getElementById('palettesSection');
    const curationsSection = document.getElementById('curationsSection');
    const cmsSection = document.getElementById('cmsSection');
    const consultationsSection = document.getElementById('consultationsSection');
    const promoOpsSection = document.getElementById('promoOpsSection');
    const fulfilmentOpsSection = document.getElementById('fulfilmentOpsSection');
    const campaignsSection = document.getElementById('campaignsSection');
    const analyticsSection = document.getElementById('analyticsSection');
    const financeSection = document.getElementById('financeSection');
    const mediaSection = document.getElementById('mediaSection');
    const ordersSection = document.getElementById('ordersSection');
    const usersSection = document.getElementById('usersSection');

    const ALL_NAVS = [navProducts, navPalettes, navCurations, navConsultations, navPromoOps, navFulfilmentOps, navCampaigns, navAnalytics, navFinance, navCms, navMedia, navOrders, navUsers];
    const ALL_SECTIONS = [productsSection, palettesSection, curationsSection, consultationsSection, promoOpsSection, fulfilmentOpsSection, campaignsSection, analyticsSection, financeSection, cmsSection, mediaSection, ordersSection, usersSection];

    function setActiveNav(activeEl) {
        ALL_NAVS.forEach(el => {
            if (!el) return;
            const isActive = el === activeEl;
            el.classList.toggle('bg-[#360000]', isActive);
            el.classList.toggle('text-[#F7EDE2]', isActive);
            el.classList.toggle('font-medium', isActive);
            el.classList.toggle('text-[#F7EDE2]/70', !isActive);
            el.classList.toggle('hover:bg-[#360000]/25', !isActive);
            el.classList.toggle('hover:text-[#F7EDE2]', !isActive);
        });
        document.querySelectorAll('.ze-admin-mobile-tab').forEach(tab => {
            const isActive = Boolean(activeEl && tab.dataset.navTarget === activeEl.id);
            tab.classList.toggle('is-active', isActive);
            if (isActive && typeof tab.scrollIntoView === 'function') {
                tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        });
    }

    function showSection(sectionEl, navEl) {
        ALL_SECTIONS.forEach(sec => {
            if (sec) sec.classList.toggle('hidden', sec !== sectionEl);
        });
        setActiveNav(navEl);
    }

    if (navProducts) {
        navProducts.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(productsSection, navProducts);
            fetchProducts();
        });
    }

    if (navMedia) {
        navMedia.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(mediaSection, navMedia);
            fetchAdminMedia();
        });
    }

    if (navOrders) {
        navOrders.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(ordersSection, navOrders);
            fetchOrders();
        });
    }

    if (navUsers) {
        navUsers.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(usersSection, navUsers);
            fetchUsers();
            if (typeof window.ZE_LOAD_AUDIT_LOGS === 'function') window.ZE_LOAD_AUDIT_LOGS();
        });
    }

    // Product Management
    let products = [];
    let categories = [];
    let categoryMap = {}; // ID -> Name

    async function fetchCategories() {
        try {
            const res = await fetch(`${API_ROOT}/api/products/categories/all`);
            if (!res.ok) throw new Error('Failed to fetch categories');
            categories = await res.json();
            // Create a map for easy lookup: id -> name
            categories.forEach(c => {
                categoryMap[c.id] = c.name;
            });
        } catch (err) {
            console.error('Error fetching categories:', err);
        }
    }


    // Fetch Categories for Mapping (for form submission)
    let categorySlugToIdMap = {};
    async function fetchCategoriesForMap() {
        try {
            const res = await fetch(`${API_ROOT}/api/products/categories/all`);
            if (res.ok) {
                const cats = await res.json();
                cats.forEach(c => categorySlugToIdMap[c.slug] = c.id);
            }
        } catch (e) {
            console.error('Failed to fetch categories', e);
            // Fallback mapping based on seed order
            categorySlugToIdMap = {
                'wardrobe': 1,
                'curations': 2,
                'accents': 3
            };
        }
    }
    fetchCategoriesForMap();

    let adminPalettes = [];
    let currentProductExistingImages = [];

    async function fetchAdminPalettesSelect() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/palettes`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) return;
            const data = await res.json();
            adminPalettes = Array.isArray(data.items) ? data.items : [];
            const sel = document.getElementById('productPaletteId');
            if (sel) {
                const cur = sel.value;
                sel.innerHTML = '<option value="">None / Standalone</option>' +
                    adminPalettes.map(p => `<option value="${p.id}">${escMediaHtml(p.name)}</option>`).join('');
                if (cur) sel.value = cur;
            }
        } catch (e) { /* ignore */ }
    }

    async function fetchLowStockAlerts() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/inventory/low-stock`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const banner = document.getElementById('lowStockBanner');
            const sum = document.getElementById('lowStockSummary');
            if (!res.ok || !banner || !sum) return;
            const data = await res.json();
            const items = Array.isArray(data.items) ? data.items : [];
            if (items.length === 0) {
                banner.classList.add('hidden');
            } else {
                banner.classList.remove('hidden');
                sum.textContent = `${items.length} Art ${items.length === 1 ? 'Piece' : 'Pieces'} at/below threshold: ` +
                    items.slice(0, 4).map(i => `${i.title} (${i.stock} left)`).join(', ');
            }
        } catch (e) { /* ignore */ }
    }

    async function fetchProducts() {
        try {
            if (categories.length === 0) await fetchCategories();
            fetchAdminPalettesSelect();
            fetchLowStockAlerts();

            const res = await fetch(`${API_ROOT}/api/admin/products?limit=200&_t=${Date.now()}`, {
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Failed to fetch');
            const data = await res.json();
            products = data.items || [];
            window.ZE_ADMIN_PRODUCTS = products;
            renderProducts();
        } catch (err) {
            console.error('Error fetching products:', err);
            showToast('Failed to load Art Pieces');
        }
    }

    function renderProductImageGallery() {
        const gal = document.getElementById('productImageGallery');
        if (!gal) return;
        if (!currentProductExistingImages.length) {
            gal.innerHTML = '<p class="text-xs text-[#F7EDE2]/45">No saved images yet.</p>';
            return;
        }
        gal.innerHTML = currentProductExistingImages.map((url, idx) => `
            <div class="border border-[#F7EDE2]/20 bg-[#0E0708] p-1.5 w-24 space-y-1">
                <img src="${escMediaHtml(url)}" class="w-full h-24 object-cover" alt="Photo ${idx + 1}">
                <div class="flex items-center justify-between text-[10px]">
                    <button type="button" class="px-1 text-[#F7EDE2]/75 hover:text-[#F7EDE2]" onclick="zeMoveProductImg(${idx}, -1)" title="Move Left">←</button>
                    <button type="button" class="px-1 text-[#B0646D] hover:text-red-300" onclick="zeRemoveProductImg(${idx})" title="Remove">×</button>
                    <button type="button" class="px-1 text-[#F7EDE2]/75 hover:text-[#F7EDE2]" onclick="zeMoveProductImg(${idx}, 1)" title="Move Right">→</button>
                </div>
            </div>
        `).join('');
    }
    window.zeMoveProductImg = function (idx, dir) {
        const target = idx + dir;
        if (target < 0 || target >= currentProductExistingImages.length) return;
        const copy = [...currentProductExistingImages];
        [copy[idx], copy[target]] = [copy[target], copy[idx]];
        currentProductExistingImages = copy;
        renderProductImageGallery();
    };
    window.zeRemoveProductImg = function (idx) {
        currentProductExistingImages = currentProductExistingImages.filter((_, i) => i !== idx);
        renderProductImageGallery();
    };

    // Search & Store Placement Filter Functionality
    let activeProductFilter = 'all';
    const prodFilterTabs = document.querySelectorAll('.prod-filter-tab');
    prodFilterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            activeProductFilter = tab.getAttribute('data-prod-filter') || 'all';
            prodFilterTabs.forEach(t => {
                const isAct = t === tab;
                t.classList.toggle('bg-[#360000]', isAct);
                t.classList.toggle('border-[#360000]', isAct);
                t.classList.toggle('text-[#F7EDE2]', isAct);
                t.classList.toggle('border-[#F7EDE2]/20', !isAct);
                t.classList.toggle('text-[#F7EDE2]/75', !isAct);
            });
            renderProducts(document.getElementById('productSearch')?.value || '');
        });
    });

    const searchInput = document.getElementById('productSearch');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            renderProducts(e.target.value);
        });
    }

    function renderProducts(searchQuery = '') {
        const tbody = document.getElementById('productsTableBody');
        if (!tbody) return;

        let displayProducts = products;
        if (activeProductFilter === 'preorder') {
            displayProducts = displayProducts.filter(p => window.zeIsPreorderMode ? window.zeIsPreorderMode(p.selling_mode) : p.selling_mode === 'pre_order');
        } else if (activeProductFilter === 'store') {
            displayProducts = displayProducts.filter(p => !(window.zeIsPreorderMode ? window.zeIsPreorderMode(p.selling_mode) : p.selling_mode === 'pre_order'));
        }
        if (searchQuery) {
            const lowerQ = searchQuery.toLowerCase();
            displayProducts = displayProducts.filter(p =>
                (p.title || '').toLowerCase().includes(lowerQ) ||
                (p.sku || '').toLowerCase().includes(lowerQ) ||
                (p.palette_name || '').toLowerCase().includes(lowerQ) ||
                (p.category && p.category.toLowerCase().includes(lowerQ))
            );
        }

        tbody.innerHTML = displayProducts.map(p => {
            const img = p.images && p.images.length > 0 ? p.images[0] : (p.image || 'images/ze-empty.svg');
            const categoryName = categoryMap[p.category_id] || p.category || 'Uncategorized';
            const modeLabel = window.zeSellingModeLabel ? window.zeSellingModeLabel(p.selling_mode) : (p.selling_mode || 'In Stock');
            const isPreorder = window.zeIsPreorderMode ? window.zeIsPreorderMode(p.selling_mode) : p.selling_mode === 'pre_order';
            const mainPrice = Number(p.price) || 0;
            const prePrice = p.preorder_price ? Number(p.preorder_price) : 0;
            const cmpPrice = p.compare_at_price ? Number(p.compare_at_price) : 0;
            const stock = Number(p.stock || 0);
            const reserved = Number(p.reserved_stock || 0);
            const lowThresh = Number(p.low_stock_threshold ?? 3);
            const isLow = stock <= lowThresh && !['custom_wear', 'not_for_sale'].includes(p.selling_mode);

            const priceCellHtml = (isPreorder && prePrice > 0)
                ? `<div class="font-medium text-[#F7EDE2]">₦${prePrice.toLocaleString()} <span class="text-[10px] uppercase tracking-[0.14em] text-[#B0646D] ml-1">Pre-Order</span></div>
                   <div class="text-xs text-[#F7EDE2]/45 line-through">₦${Math.max(mainPrice, cmpPrice).toLocaleString()}</div>`
                : `<div class="font-medium text-[#F7EDE2]">₦${mainPrice.toLocaleString()}</div>
                   ${cmpPrice > mainPrice ? `<div class="text-xs text-[#F7EDE2]/45 line-through">₦${cmpPrice.toLocaleString()}</div>` : ''}
                   ${prePrice > 0 ? `<div class="text-[11px] text-[#F7EDE2]/45">Saved Pre-Order: ₦${prePrice.toLocaleString()}</div>` : ''}`;

            return `
            <tr class="hover:bg-[#360000]/15 transition-colors border-b border-[#F7EDE2]/10">
                <td class="px-4 py-4">
                    <input type="checkbox" class="product-checkbox border-[#F7EDE2]/25 bg-[#0E0708] accent-[#360000]" value="${p.id}">
                </td>
                <td class="px-4 py-4">
                    <img src="${img}" alt="${escMediaHtml(p.title || 'Art Piece')}" class="w-12 h-14 object-cover border border-[#F7EDE2]/15">
                </td>
                <td class="px-4 py-4">
                    <div class="font-medium text-[#F7EDE2]">${escMediaHtml(p.title || 'Art Piece')}</div>
                    <div class="text-xs text-[#F7EDE2]/50">${p.sku ? escMediaHtml(p.sku) : `ID #${p.id}`}</div>
                </td>
                <td class="px-4 py-4">
                    <div class="text-xs uppercase tracking-[0.14em] text-[#B0646D]">${p.palette_name ? escMediaHtml(p.palette_name) : '—'}</div>
                    <div class="text-xs capitalize text-[#F7EDE2]/65">${escMediaHtml(categoryName)}</div>
                </td>
                <td class="px-4 py-4">
                    <div class="text-xs text-[#F7EDE2]/85">${escMediaHtml(modeLabel)}</div>
                    <div class="text-xs mt-1 ${isLow ? 'text-red-300 font-medium' : 'text-[#F7EDE2]/60'}">Stock: ${stock} · Res: ${reserved}${isLow ? ' (Low)' : ''}</div>
                    ${isPreorder && p.expected_fulfilment_text ? `<div class="text-[11px] text-[#B0646D] mt-0.5 max-w-[190px] truncate" title="${escMediaHtml(p.expected_fulfilment_text)}">${escMediaHtml(p.expected_fulfilment_text)}</div>` : ''}
                </td>
                <td class="px-4 py-4">${priceCellHtml}</td>
                <td class="px-4 py-4 space-x-2 whitespace-nowrap">
                    <button type="button" onclick="zeToggleProductPreorder(${p.id})" class="${isPreorder ? 'bg-[#360000] border-[#360000] text-[#F7EDE2]' : 'border-[#F7EDE2]/25 text-[#F7EDE2]/75 hover:border-[#360000] hover:text-[#F7EDE2]'} border px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] transition-colors">${isPreorder ? 'Pre-Order: ON' : 'Pre-Order: OFF'}</button>
                    <button onclick="openStockAdjust(${p.id}, '${escMediaHtml(p.title || '').replace(/'/g, "\\'")}')" class="text-[#F7EDE2]/75 hover:text-[#F7EDE2] border border-[#F7EDE2]/20 px-2 py-1 text-[11px] uppercase tracking-[0.14em]">Stock</button>
                    <button onclick="editProduct(${p.id})" class="text-[#F7EDE2] hover:text-[#B0646D] underline underline-offset-4 text-xs uppercase tracking-[0.16em]">Edit</button>
                    <button onclick="deleteProduct(${p.id})" class="text-[#B0646D] hover:text-[#F7EDE2] text-xs uppercase tracking-[0.16em]">Delete</button>
                </td>
            </tr>
        `}).join('');

        attachCheckboxListeners();
    }

    window.zeToggleProductPreorder = async function (id) {
        const product = products.find(item => Number(item.id) === Number(id));
        if (!product) return;
        const isPre = window.zeIsPreorderMode ? window.zeIsPreorderMode(product.selling_mode) : product.selling_mode === 'pre_order';

        if (isPre) {
            if (!confirm(`Turn Pre-Order OFF for "${product.title}"? This moves it to the Normal Store at its main price (₦${(Number(product.price) || 0).toLocaleString()}).`)) {
                return;
            }
            try {
                const res = await fetch(`${API_ROOT}/api/admin/products/${id}/preorder-toggle`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({ enabled: false })
                });
                if (!res.ok) throw new Error('Failed to turn Pre-Order OFF');
                showToast('Moved to Normal Store at main price');
                fetchProducts();
            } catch (err) {
                console.error(err);
                showToast(err.message || 'Error updating Pre-Order toggle', true);
            }
            return;
        }

        document.getElementById('pqProductId').value = product.id;
        document.getElementById('pqTitle').textContent = product.title || 'Art Piece';
        document.getElementById('pqMainPrice').textContent = `₦${(Number(product.price) || 0).toLocaleString()}`;
        document.getElementById('pqPreorderPrice').value = product.preorder_price || '';
        document.getElementById('pqFulfilmentText').value = product.expected_fulfilment_text || 'Available for delivery 2–3 weeks after payment';
        document.getElementById('pqOpenDate').value = product.preorder_open_date || '2026-12-13';
        document.getElementById('pqCloseDate').value = product.preorder_close_date || '2027-01-13';
        document.getElementById('pqNotes').value = product.preorder_notes || '';

        const pqModal = document.getElementById('preorderQuickModal');
        pqModal.classList.remove('hidden');
        pqModal.classList.add('flex');
    };

    const pqForm = document.getElementById('preorderQuickForm');
    if (pqForm) {
        pqForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('pqProductId').value;
            try {
                const res = await fetch(`${API_ROOT}/api/admin/products/${id}/preorder-toggle`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                    body: JSON.stringify({
                        enabled: true,
                        preorder_price: document.getElementById('pqPreorderPrice').value || null,
                        expected_fulfilment_text: document.getElementById('pqFulfilmentText').value.trim(),
                        preorder_open_date: document.getElementById('pqOpenDate').value,
                        preorder_close_date: document.getElementById('pqCloseDate').value,
                        preorder_notes: document.getElementById('pqNotes').value.trim()
                    })
                });
                if (!res.ok) throw new Error('Failed to enable Pre-Order');
                showToast('Art Piece moved to Pre-Order Page');
                const pqModal = document.getElementById('preorderQuickModal');
                pqModal.classList.add('hidden');
                pqModal.classList.remove('flex');
                fetchProducts();
            } catch (err) {
                console.error(err);
                showToast(err.message || 'Failed to enable Pre-Order', true);
            }
        });
    }

    function attachCheckboxListeners() {
        const checkboxes = document.querySelectorAll('.product-checkbox');
        const selectAll = document.getElementById('selectAllProducts');
        const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');

        function updateBulkState() {
            const checkedCount = document.querySelectorAll('.product-checkbox:checked').length;
            if (checkedCount > 0) {
                bulkDeleteBtn.classList.remove('hidden');
            } else {
                bulkDeleteBtn.classList.add('hidden');
            }

            // Update select all state
            if (checkboxes.length > 0 && checkedCount === checkboxes.length) {
                selectAll.checked = true;
                selectAll.indeterminate = false;
            } else if (checkedCount > 0) {
                selectAll.checked = false;
                selectAll.indeterminate = true;
            } else {
                selectAll.checked = false;
                selectAll.indeterminate = false;
            }
        }

        checkboxes.forEach(cb => {
            cb.addEventListener('change', updateBulkState);
        });

        if (selectAll) {
            // Remove old listener to avoid duplicates if any (though renderProducts replaces body, selectAll is in head)
            const newSelectAll = selectAll.cloneNode(true);
            selectAll.parentNode.replaceChild(newSelectAll, selectAll);

            newSelectAll.addEventListener('change', (e) => {
                checkboxes.forEach(cb => {
                    cb.checked = e.target.checked;
                });
                updateBulkState();
            });
        }
    }

    // Bulk Delete Action
    const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
    if (bulkDeleteBtn) {
        bulkDeleteBtn.addEventListener('click', async () => {
            const selectedIds = Array.from(document.querySelectorAll('.product-checkbox:checked'))
                .map(cb => Number(cb.value))
                .filter(n => Number.isInteger(n) && n > 0);
            if (selectedIds.length === 0) return;

            if (!confirm(`Are you sure you want to delete ${selectedIds.length} products?`)) return;

            try {
                const res = await fetch(`${API_ROOT}/api/admin/products/bulk-delete`, {
                    method: 'POST',
                    cache: 'no-store',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ ids: selectedIds })
                });
                const data = await res.json().catch(() => ({}));

                if (res.ok) {
                    const removedSet = new Set(selectedIds);
                    products = products.filter(item => !removedSet.has(Number(item.id)));
                    window.ZE_ADMIN_PRODUCTS = products;
                    renderProducts();
                    const selectAllEl = document.getElementById('selectAllProducts');
                    if (selectAllEl) selectAllEl.checked = false;
                    document.getElementById('bulkDeleteBtn').classList.add('hidden');
                    showToast('Products deleted successfully');
                    await fetchProducts();
                } else {
                    showToast(data.error || `Failed to delete products (HTTP ${res.status})`, true);
                }
            } catch (e) {
                console.error(e);
                showToast('Network error deleting products. Please check connection and try again.', true);
            }
        });
    }

    window.openStockAdjust = function (id, title) {
        document.getElementById('stockAdjustProductId').value = id;
        document.getElementById('stockAdjustTargetName').textContent = title || `Art Piece #${id}`;
        document.getElementById('stockAdjustDelta').value = '';
        document.getElementById('stockAdjustReason').value = '';
        const m = document.getElementById('stockAdjustModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    };

    window.editProduct = async function (id) {
        try {
            await fetchAdminPalettesSelect();
            let product = products.find(item => Number(item.id) === Number(id));
            if (!product) {
                const res = await fetch(`${API_ROOT}/api/products/${id}`);
                if (!res.ok) throw new Error('Failed to fetch Art Piece');
                product = await res.json();
            }

            document.getElementById('productId').value = product.id;
            document.getElementById('productName').value = product.title || '';
            document.getElementById('productSku').value = product.sku || '';

            let categorySlug = 'women';
            for (const [slug, catId] of Object.entries(categorySlugToIdMap)) {
                if (catId === product.category_id) {
                    categorySlug = slug;
                    break;
                }
            }
            document.getElementById('productCategory').value = categorySlug;
            document.getElementById('productPaletteId').value = product.palette_id ? String(product.palette_id) : '';
            document.getElementById('productSellingMode').value = product.selling_mode || 'pre_order';
            const preToggle = document.getElementById('productPreorderToggle');
            if (preToggle) {
                preToggle.checked = window.zeIsPreorderMode ? window.zeIsPreorderMode(product.selling_mode) : (product.selling_mode === 'pre_order');
            }
            document.getElementById('productComparePrice').value = product.compare_at_price || '';
            document.getElementById('productPrice').value = product.price || '';
            document.getElementById('productPreorderPrice').value = product.preorder_price || '';
            document.getElementById('productStock').value = product.stock ?? 10;
            document.getElementById('productLowStockThreshold').value = product.low_stock_threshold ?? 3;
            document.getElementById('productWeightKg').value = product.weight_kg ?? '';
            const extractedSizes = window.zeExtractSizes ? window.zeExtractSizes(product) : ['XS', 'S', 'M', 'L', 'XL'];
            document.getElementById('productSizes').value = extractedSizes.join(', ');
            document.getElementById('productPreorderOpen').value = product.preorder_open_date || '';
            document.getElementById('productPreorderClose').value = product.preorder_close_date || '';
            document.getElementById('productPreorderLimit').value = product.preorder_limit ?? '';
            document.getElementById('productFulfilmentText').value = product.expected_fulfilment_text || '';
            document.getElementById('productPreorderNotes').value = product.preorder_notes || '';
            document.getElementById('productDescription').value = product.description || '';
            document.getElementById('productNewArrival').checked = Number(product.new_arrival) === 1;

            const notes = (product.piece_notes && typeof product.piece_notes === 'object') ? product.piece_notes : {};
            document.getElementById('pnStory').value = notes.story || '';
            document.getElementById('pnFit').value = notes.fit_and_movement || '';
            document.getElementById('pnWeather').value = notes.nigerian_weather || '';
            document.getElementById('pnUndertone').value = notes.colour_undertone_notes || '';
            document.getElementById('pnCare').value = notes.care_instructions || '';
            document.getElementById('pnFabric').value = notes.fabric_specs || '';
            if (typeof renderAdminSizeGuideRows === 'function') {
                const sgTypeEl = document.getElementById('sgGarmentType');
                if (sgTypeEl) sgTypeEl.value = notes.size_guide?.garment_type || 'tops';
                renderAdminSizeGuideRows(notes.size_guide || null, false);
            }

            currentProductExistingImages = Array.isArray(product.images) ? [...product.images] : (product.image ? [product.image] : []);
            renderProductImageGallery();
            document.getElementById('imagePreview').classList.add('hidden');

            document.getElementById('modalTitle').textContent = 'Edit Art Piece';
            document.getElementById('productModal').classList.remove('hidden');
            document.getElementById('productModal').classList.add('flex');
        } catch (e) {
            console.error(e);
            showToast('Failed to load Art Piece details');
        }
    };

    window.deleteProduct = async function (id) {
        if (!confirm('Are you sure you want to delete this product?')) return;

        try {
            const res = await fetch(`${API_ROOT}/api/admin/products/${id}`, {
                method: 'DELETE',
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                products = products.filter(item => Number(item.id) !== Number(id));
                window.ZE_ADMIN_PRODUCTS = products;
                renderProducts();
                showToast('Art Piece deleted');
                await fetchProducts();
            } else {
                showToast(data.error || `Failed to delete Art Piece (HTTP ${res.status})`, true);
            }
        } catch (err) {
            console.error('Delete failed', err);
            showToast('Network error deleting Art Piece. Please check connection and try again.', true);
        }
    };

    // Modal Logic
    const modal = document.getElementById('productModal');
    const addBtn = document.getElementById('addProductBtn');
    const cancelBtn = document.getElementById('cancelModal');
    const form = document.getElementById('productForm');
    const imageInput = document.getElementById('productImage');
    const imagePreview = document.getElementById('imagePreview');
    const previewImg = document.getElementById('previewImg');

    if (addBtn) {
        addBtn.addEventListener('click', () => {
            fetchAdminPalettesSelect();
            form.reset();
            document.getElementById('productId').value = '';
            document.getElementById('productPreorderPrice').value = '';
            if (document.getElementById('productPreorderToggle')) document.getElementById('productPreorderToggle').checked = true;
            document.getElementById('productStock').value = '10';
            document.getElementById('productLowStockThreshold').value = '3';
            document.getElementById('productSizes').value = 'XS, S, M, L, XL';
            document.getElementById('productNewArrival').checked = false;
            if (typeof renderAdminSizeGuideRows === 'function') {
                const sgTypeEl = document.getElementById('sgGarmentType');
                if (sgTypeEl) sgTypeEl.value = 'tops';
                renderAdminSizeGuideRows(null, false);
            }
            currentProductExistingImages = [];
            renderProductImageGallery();
            document.getElementById('modalTitle').textContent = 'Add New Art Piece';
            imagePreview.classList.add('hidden');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        });
    }

    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            imagePreview.classList.add('hidden');
        });
    }

    if (imageInput) {
        imageInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    previewImg.src = e.target.result;
                    imagePreview.classList.remove('hidden');
                };
                reader.readAsDataURL(file);
            } else {
                imagePreview.classList.add('hidden');
            }
        });
    }

    // Size Guide — Per-Product Measurement Editor Helpers
    const ZE_SG_DEFAULT_TOPS = {
        XS: { chest: '84', length: '58.5', waist: '61' },
        S: { chest: '88', length: '59.5', waist: '65' },
        M: { chest: '92', length: '60.5', waist: '69' },
        L: { chest: '98', length: '62', waist: '75' },
        XL: { chest: '104', length: '63.5', waist: '81' },
        XXL: { chest: '110', length: '65', waist: '87' }
    };
    const ZE_SG_DEFAULT_BOTTOMS = {
        XS: { waist: '62', hips: '90', length: '98' },
        S: { waist: '66', hips: '94', length: '100' },
        M: { waist: '70', hips: '98', length: '102' },
        L: { waist: '76', hips: '104', length: '104' },
        XL: { waist: '82', hips: '110', length: '105' },
        XXL: { waist: '88', hips: '116', length: '106' }
    };

    function syncAdminSizeGuideVisibility() {
        const type = document.getElementById('sgGarmentType')?.value || 'tops';
        const topsWrap = document.getElementById('sgTopsWrap');
        const botsWrap = document.getElementById('sgBottomsWrap');
        if (topsWrap) topsWrap.classList.toggle('hidden', type === 'bottoms');
        if (botsWrap) botsWrap.classList.toggle('hidden', type === 'tops');
    }

    function readCurrentSgRows(tbodyId, fields) {
        const map = {};
        const tbody = document.getElementById(tbodyId);
        if (!tbody) return map;
        tbody.querySelectorAll('tr[data-sg-size]').forEach(tr => {
            const sz = tr.dataset.sgSize;
            const entry = {};
            fields.forEach(f => {
                const inp = tr.querySelector(`input[data-sg-field="${f}"]`);
                entry[f] = inp ? inp.value.trim() : '';
            });
            map[sz] = entry;
        });
        return map;
    }

    function renderAdminSizeGuideRows(existingGuide, useDefaults = false) {
        const sizesInput = document.getElementById('productSizes');
        const topsBody = document.getElementById('sgTopsBody');
        const botsBody = document.getElementById('sgBottomsBody');
        if (!topsBody || !botsBody) return;

        const rawSizes = (sizesInput?.value || 'XS, S, M, L, XL')
            .split(',').map(s => s.trim()).filter(Boolean);
        const sizes = rawSizes.length ? [...new Set(rawSizes)] : ['XS', 'S', 'M', 'L', 'XL'];

        const prevTops = existingGuide?.tops
            ? existingGuide.tops
            : (existingGuide === undefined ? readCurrentSgRows('sgTopsBody', ['chest', 'length', 'waist']) : {});
        const prevBots = existingGuide?.bottoms
            ? existingGuide.bottoms
            : (existingGuide === undefined ? readCurrentSgRows('sgBottomsBody', ['waist', 'hips', 'length']) : {});

        topsBody.innerHTML = sizes.map(sz => {
            const key = sz.toUpperCase();
            const def = ZE_SG_DEFAULT_TOPS[key] || {};
            const cur = prevTops[sz] || prevTops[key] || {};
            const chest = useDefaults ? (def.chest || '') : (cur.chest ?? '');
            const length = useDefaults ? (def.length || '') : (cur.length ?? '');
            const waist = useDefaults ? (def.waist || '') : (cur.waist ?? '');
            const safeSz = escMediaHtml(sz);
            return `
                <tr data-sg-size="${safeSz}">
                    <td class="px-2.5 py-1.5 font-medium text-[#F7EDE2]">${safeSz}</td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="chest" value="${escMediaHtml(chest)}" placeholder="${def.chest || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="length" value="${escMediaHtml(length)}" placeholder="${def.length || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="waist" value="${escMediaHtml(waist)}" placeholder="${def.waist || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                </tr>`;
        }).join('');

        botsBody.innerHTML = sizes.map(sz => {
            const key = sz.toUpperCase();
            const def = ZE_SG_DEFAULT_BOTTOMS[key] || {};
            const cur = prevBots[sz] || prevBots[key] || {};
            const waist = useDefaults ? (def.waist || '') : (cur.waist ?? '');
            const hips = useDefaults ? (def.hips || '') : (cur.hips ?? '');
            const length = useDefaults ? (def.length || '') : (cur.length ?? '');
            const safeSz = escMediaHtml(sz);
            return `
                <tr data-sg-size="${safeSz}">
                    <td class="px-2.5 py-1.5 font-medium text-[#F7EDE2]">${safeSz}</td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="waist" value="${escMediaHtml(waist)}" placeholder="${def.waist || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="hips" value="${escMediaHtml(hips)}" placeholder="${def.hips || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                    <td class="px-2 py-1.5"><input type="text" data-sg-field="length" value="${escMediaHtml(length)}" placeholder="${def.length || '—'}" class="w-full px-2 py-1 border border-[#F7EDE2]/15 bg-[#14090B] text-[#F7EDE2] text-xs"></td>
                </tr>`;
        }).join('');

        syncAdminSizeGuideVisibility();
    }

    function collectAdminSizeGuide() {
        const type = document.getElementById('sgGarmentType')?.value || 'tops';
        const rawTops = readCurrentSgRows('sgTopsBody', ['chest', 'length', 'waist']);
        const rawBots = readCurrentSgRows('sgBottomsBody', ['waist', 'hips', 'length']);
        const hasValue = (map) => Object.values(map).some(row => Object.values(row).some(v => String(v || '').trim() !== ''));
        const includeTops = type !== 'bottoms' && hasValue(rawTops);
        const includeBots = type !== 'tops' && hasValue(rawBots);
        if (!includeTops && !includeBots) return null;
        return {
            garment_type: type,
            unit: 'cm',
            tops: includeTops ? rawTops : {},
            bottoms: includeBots ? rawBots : {}
        };
    }

    document.getElementById('sgGarmentType')?.addEventListener('change', syncAdminSizeGuideVisibility);
    document.getElementById('productSizes')?.addEventListener('input', () => renderAdminSizeGuideRows(undefined, false));
    document.getElementById('productSizes')?.addEventListener('change', () => renderAdminSizeGuideRows(undefined, false));
    document.getElementById('sgFillDefaultsBtn')?.addEventListener('click', () => renderAdminSizeGuideRows(null, true));
    renderAdminSizeGuideRows(null, false);

    const productSellingModeEl = document.getElementById('productSellingMode');
    const productPreorderToggleEl = document.getElementById('productPreorderToggle');
    if (productPreorderToggleEl && productSellingModeEl) {
        productPreorderToggleEl.addEventListener('change', () => {
            productSellingModeEl.value = productPreorderToggleEl.checked ? 'pre_order' : 'ready_to_buy';
        });
        productSellingModeEl.addEventListener('change', () => {
            productPreorderToggleEl.checked = window.zeIsPreorderMode
                ? window.zeIsPreorderMode(productSellingModeEl.value)
                : productSellingModeEl.value === 'pre_order';
        });
    }

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = form.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.textContent = 'Uploading...';
            submitBtn.disabled = true;

            try {
                const formData = new FormData();
                formData.append('title', document.getElementById('productName').value);
                formData.append('sku', document.getElementById('productSku').value.trim());
                formData.append('category', document.getElementById('productCategory').value);
                formData.append('palette_id', document.getElementById('productPaletteId').value);
                formData.append('selling_mode', document.getElementById('productSellingMode').value);
                formData.append('price', document.getElementById('productPrice').value);
                formData.append('compare_at_price', document.getElementById('productComparePrice').value);
                formData.append('preorder_price', document.getElementById('productPreorderPrice').value);
                formData.append('stock', document.getElementById('productStock').value || '0');
                formData.append('low_stock_threshold', document.getElementById('productLowStockThreshold').value || '3');
                formData.append('weight_kg', document.getElementById('productWeightKg').value);
                const sizesList = document.getElementById('productSizes').value
                    .split(',').map(s => s.trim()).filter(Boolean);
                const variantsJson = JSON.stringify((sizesList.length ? sizesList : ['S', 'M', 'L', 'XL']).map(sz => ({ size: sz })));
                formData.append('variants', variantsJson);
                formData.append('preorder_open_date', document.getElementById('productPreorderOpen').value);
                formData.append('preorder_close_date', document.getElementById('productPreorderClose').value);
                formData.append('preorder_limit', document.getElementById('productPreorderLimit').value);
                formData.append('expected_fulfilment_text', document.getElementById('productFulfilmentText').value.trim());
                formData.append('preorder_notes', document.getElementById('productPreorderNotes').value.trim());
                formData.append('description', document.getElementById('productDescription').value || 'A considered Zë Art Piece.');
                formData.append('bestseller', 'false');
                formData.append('new_arrival', document.getElementById('productNewArrival').checked);
                formData.append('piece_notes', JSON.stringify({
                    story: document.getElementById('pnStory').value.trim(),
                    fit_and_movement: document.getElementById('pnFit').value.trim(),
                    nigerian_weather: document.getElementById('pnWeather').value.trim(),
                    colour_undertone_notes: document.getElementById('pnUndertone').value.trim(),
                    care_instructions: document.getElementById('pnCare').value.trim(),
                    fabric_specs: document.getElementById('pnFabric').value.trim(),
                    size_guide: collectAdminSizeGuide()
                }));
                formData.append('existing_images', JSON.stringify(currentProductExistingImages));

                Array.from(imageInput.files || []).forEach(f => {
                    formData.append('images', f);
                });

                const productId = document.getElementById('productId').value;
                const url = productId ? `${API_ROOT}/api/admin/products/${productId}` : `${API_ROOT}/api/admin/products`;
                const method = productId ? 'PUT' : 'POST';

                const res = await fetch(url, {
                    method: method,
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                });

                if (res.ok) {
                    showToast(productId ? 'Art Piece updated successfully' : 'Art Piece saved successfully');
                    modal.classList.add('hidden');
                    modal.classList.remove('flex');
                    fetchProducts();
                } else {
                    const data = await res.json().catch(() => ({}));
                    showToast(data.error || 'Failed to save Art Piece', true);
                }
            } catch (err) {
                console.error(err);
                showToast(err.message || 'Error saving product', true);
            } finally {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // Initial Load
    fetchProducts();

    // Order Management
    let orders = [];

    async function fetchOrders() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/orders`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Failed to fetch orders');
            const rawOrders = await res.json();

            const safeParse = (val, fallback) => {
                if (typeof val !== 'string') return val ?? fallback;
                try { return JSON.parse(val); } catch (e) { return fallback === '{}' ? val : fallback; }
            };

            // Parse JSON fields safely (supports both structured and plain-string addresses)
            orders = rawOrders.map(o => ({
                ...o,
                items: safeParse(o.items, []),
                shipping_address: safeParse(o.shipping_address, '{}')
            }));

            renderOrders();
        } catch (err) {
            console.error('Error fetching orders:', err);
            showToast('Failed to load orders');
        }
    }

    function renderOrders() {
        const tbody = document.getElementById('ordersTableBody');
        if (!tbody) return;

        tbody.innerHTML = orders.map(order => {
            const date = new Date(order.created_at).toLocaleDateString();
            const addr = order.shipping_address;
            const customerName = typeof addr === 'string'
                ? (addr.split(',')[0] || 'Client')
                : (addr ? (`${addr.firstName || ''} ${addr.lastName || ''}`.trim() || 'Guest') : 'Guest');
            const customerPhone = typeof addr === 'object' && addr ? (addr.phone || '') : '';

            return `
            <tr class="hover:bg-[#360000]/15 transition-colors border-b border-[#F7EDE2]/10">
                <td class="px-6 py-4 font-medium text-[#F7EDE2] whitespace-nowrap">
                    <div>#${order.id}</div>
                    ${order.tracking_token ? `
                    <div class="flex items-center gap-1.5 mt-1">
                        <span class="font-mono text-[10px] text-[#F7EDE2]/65">${escMediaHtml(order.tracking_token)}</span>
                        <button type="button" onclick="zeCopyTracking('${escMediaHtml(order.tracking_token)}', 'Tracking code')"
                            class="text-[10px] uppercase tracking-[0.12em] text-[#B0646D] hover:text-[#F7EDE2] underline underline-offset-2">Copy</button>
                    </div>` : ''}
                </td>
                <td class="px-6 py-4 text-[#F7EDE2]/80 whitespace-nowrap">
                    <div>${customerName}</div>
                    <div class="text-xs text-[#F7EDE2]/55">${customerPhone}</div>
                </td>
                <td class="px-6 py-4 text-[#F7EDE2]/65 text-sm whitespace-nowrap">${date}</td>
                <td class="px-6 py-4">
                    <select onchange="updateOrderStatus(${order.id}, this.value)" 
                        class="min-w-[190px] w-auto whitespace-nowrap bg-[#0E0708] border border-[#F7EDE2]/20 text-xs uppercase tracking-[0.12em] px-3 py-2 text-[#F7EDE2] focus:border-[#F7EDE2] focus:outline-none ${getStatusColorClass(order.status)}">
                        <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                        <option value="payment_confirmed" ${order.status === 'payment_confirmed' ? 'selected' : ''}>Payment Confirmed</option>
                        <option value="preorder_confirmed" ${order.status === 'preorder_confirmed' ? 'selected' : ''}>Pre-order Confirmed</option>
                        <option value="processing" ${order.status === 'processing' ? 'selected' : ''}>Processing / Production</option>
                        <option value="quality_check" ${order.status === 'quality_check' ? 'selected' : ''}>Quality Check</option>
                        <option value="ready_for_dispatch" ${order.status === 'ready_for_dispatch' ? 'selected' : ''}>Ready for Dispatch</option>
                        <option value="dispatched" ${order.status === 'dispatched' ? 'selected' : ''}>Dispatched</option>
                        <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                        <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                    </select>
                </td>
                <td class="px-6 py-4 font-medium text-[#F7EDE2] whitespace-nowrap">₦${(Number(order.total) || 0).toLocaleString()}</td>
                <td class="px-6 py-4">
                    <div class="flex flex-wrap gap-2 whitespace-nowrap">
                        <button onclick="viewOrder(${order.id})" class="text-xs uppercase tracking-[0.16em] border border-[#F7EDE2]/25 hover:bg-[#360000] text-[#F7EDE2] px-3 py-1.5 transition-colors whitespace-nowrap">View</button>
                        <button onclick="window.zeOpenFulfilmentModal && window.zeOpenFulfilmentModal(${order.id})" class="text-xs uppercase tracking-[0.14em] border border-[#360000] hover:bg-[#360000] text-[#F7EDE2] px-3 py-1.5 transition-colors whitespace-nowrap">Packing &amp; Rider</button>
                    </div>
                </td>
            </tr>
        `}).join('');
    }

    window.zeCopyTracking = function (value, label = 'Tracking code') {
        const text = String(value || '').trim();
        if (!text) return;
        const done = () => showToast(`${label} copied: ${text}`);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(text).then(done).catch(() => {
                fallbackCopyText(text);
                done();
            });
        } else {
            fallbackCopyText(text);
            done();
        }
    };

    function fallbackCopyText(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(ta);
    }

    function getStatusColorClass(status) {
        switch (status) {
            case 'pending': return 'text-[#F7EDE2]';
            case 'payment_confirmed':
            case 'preorder_confirmed': return 'text-[#EFE2D3]';
            case 'processing':
            case 'quality_check': return 'text-[#F2D3A8]';
            case 'ready_for_dispatch':
            case 'dispatched':
            case 'shipped': return 'text-[#B0646D]';
            case 'delivered': return 'text-emerald-300';
            case 'cancelled': return 'text-red-400';
            default: return 'text-[#F7EDE2]/70';
        }
    }

    window.updateOrderStatus = async function (id, newStatus) {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/orders/${id}/status`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ status: newStatus })
            });

            if (res.ok) {
                showToast('Order status updated');
                // Update local state without full refetch if possible, or just refetch
                const order = orders.find(o => o.id === id);
                if (order) order.status = newStatus;
                renderOrders();
            } else {
                showToast('Failed to update status');
            }
        } catch (e) {
            console.error(e);
            showToast('Error updating status');
        }
    };

    window.viewOrder = function (id) {
        const order = orders.find(o => o.id === id);
        if (!order) return;

        const modal = document.getElementById('orderModal');

        // Basic Info
        document.getElementById('modalOrderId').textContent = order.id;
        document.getElementById('modalOrderStatus').textContent = order.status.toUpperCase();
        document.getElementById('modalOrderStatus').className = `text-sm px-3 py-1 rounded bg-white/10 ${getStatusColorClass(order.status)}`;
        document.getElementById('modalOrderTotal').textContent = '₦' + (order.total).toLocaleString();

        // Tracking code & copy actions
        const trackCodeEl = document.getElementById('modalTrackingCode');
        const copyCodeBtn = document.getElementById('modalCopyTrackCodeBtn');
        const copyLinkBtn = document.getElementById('modalCopyTrackLinkBtn');
        if (trackCodeEl) {
            const tokenVal = order.tracking_token ? String(order.tracking_token).trim() : '';
            trackCodeEl.textContent = tokenVal || 'Not generated';
            if (copyCodeBtn) {
                copyCodeBtn.classList.toggle('hidden', !tokenVal);
                copyCodeBtn.onclick = () => window.zeCopyTracking(tokenVal, 'Tracking code');
            }
            if (copyLinkBtn) {
                copyLinkBtn.classList.toggle('hidden', !tokenVal);
                const trackUrl = `${window.location.origin}/track-order.html?token=${encodeURIComponent(tokenVal)}`;
                copyLinkBtn.onclick = () => window.zeCopyTracking(trackUrl, 'Tracking link');
            }
        }

        // Customer & Shipping
        const addr = order.shipping_address || {};
        if (typeof addr === 'string') {
            document.getElementById('modalCustomerName').textContent = addr.split(',')[0] || 'Client';
            document.getElementById('modalCustomerPhone').textContent = 'See address';
            document.getElementById('modalShippingAddress').textContent = addr;
        } else {
            document.getElementById('modalCustomerName').textContent =
                [addr.firstName, addr.lastName].filter(Boolean).join(' ') || 'Guest';
            document.getElementById('modalCustomerPhone').textContent = addr.phone || 'N/A';
            document.getElementById('modalShippingAddress').textContent =
                `${addr.address || ''}\n${addr.city || ''}${addr.city && addr.postalCode ? ', ' : ''}${addr.postalCode || ''}`.trim() || 'N/A';
        }

        // Gift Section logic
        const giftSection = document.getElementById('modalGiftSection');
        if (order.is_gift) {
            giftSection.classList.remove('hidden');
            document.getElementById('modalGiftMessage').textContent = `"${order.gift_message || 'No message provided'}"`;
        } else {
            giftSection.classList.add('hidden');
        }

        // Items
        const itemsContainer = document.getElementById('modalOrderItems');
        itemsContainer.innerHTML = (order.items || []).map(item => `
            <div class="flex items-center gap-4 bg-[#0E0708] border border-[#F7EDE2]/12 p-3">
                <img src="${item.image || item.image_url || 'images/ze-empty.svg'}" class="w-12 h-12 object-cover">
                <div class="flex-1">
                    <p class="text-[#F7EDE2] text-sm font-medium">${item.title || item.name || 'Art Piece'}</p>
                    <p class="text-[#F7EDE2]/60 text-xs">Qty: ${item.quantity || 1}</p>
                </div>
                <div class="text-[#F7EDE2] text-sm">₦${((Number(item.price) || 0) * (Number(item.quantity) || 1)).toLocaleString()}</div>
            </div>
        `).join('');

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    };

    // User Management
    async function fetchUsers() {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/users`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Failed to fetch users');
            const users = await res.json();
            renderUsers(users);
        } catch (err) {
            console.error('Error fetching users:', err);
            showToast('Failed to load users');
        }
    }

    function renderUsers(users) {
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;

        tbody.innerHTML = users.map(user => {
            const date = new Date(user.created_at).toLocaleDateString();
            const isSelf = user.id === parseInt(JSON.parse(sessionStorage.getItem('ze_user') || '{}').id);

            return `
            <tr class="hover:bg-[#360000]/15 transition-colors border-b border-[#F7EDE2]/10">
                <td class="px-6 py-4 font-medium text-[#F7EDE2]">${user.name || 'N/A'}</td>
                <td class="px-6 py-4 text-[#F7EDE2]/80">${user.email}</td>
                <td class="px-6 py-4">
                    <select onchange="updateUserRole(${user.id}, this.value)" ${isSelf ? 'disabled' : ''}
                        class="bg-[#0E0708] border border-[#F7EDE2]/20 text-xs uppercase tracking-[0.14em] px-3 py-1.5 text-[#F7EDE2] focus:border-[#F7EDE2] focus:outline-none">
                        <option value="customer" ${user.role === 'customer' ? 'selected' : ''}>Customer</option>
                        <option value="super_admin" ${user.role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
                        <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
                        <option value="operations" ${user.role === 'operations' ? 'selected' : ''}>Operations</option>
                        <option value="stylist" ${user.role === 'stylist' ? 'selected' : ''}>Stylist</option>
                        <option value="content" ${user.role === 'content' ? 'selected' : ''}>Content</option>
                        <option value="finance" ${user.role === 'finance' ? 'selected' : ''}>Finance</option>
                    </select>
                </td>
                <td class="px-6 py-4 text-gray-400 text-sm">${date}</td>
                <td class="px-6 py-4">
                    <button onclick="deleteUser(${user.id})" ${isSelf ? 'disabled' : ''} 
                        class="text-red-400 hover:text-red-300 transition-colors text-sm font-medium ${isSelf ? 'opacity-50 cursor-not-allowed' : ''}">
                        Delete
                    </button>
                </td>
            </tr>
        `;
        }).join('');
    }

    window.updateUserRole = async function (id, newRole) {
        try {
            const res = await fetch(`${API_ROOT}/api/admin/users/${id}/role`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ role: newRole })
            });

            if (res.ok) {
                showToast('User role updated');
            } else {
                showToast('Failed to update role');
                fetchUsers(); // Revert UI
            }
        } catch (e) {
            console.error(e);
            showToast('Error updating role');
            fetchUsers();
        }
    };

    window.deleteUser = async function (id) {
        if (!confirm('Are you sure you want to delete this user? This cannot be undone.')) return;

        try {
            const res = await fetch(`${API_ROOT}/api/admin/users/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (res.ok) {
                showToast('User deleted successfully');
                fetchUsers();
            } else {
                showToast('Failed to delete user');
            }
        } catch (e) {
            console.error(e);
            showToast('Error deleting user');
        }
    };

    // ---------------------------------------------------------------------
    // Site Media & Lookbook Management
    // ---------------------------------------------------------------------
    let mediaItems = [];
    let activeMediaTab = 'all';

    const MEDIA_SECTION_LABELS = {
        hero_banner: 'Hero Banner',
        lookbook: 'Lookbook Reel',
        lookbook_still: 'Lookbook Still Life',
        background: 'Background / Banner',
        editorial: 'Editorial Feature'
    };

    function escMediaHtml(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function invalidateStorefrontMediaCache() {
        try { localStorage.removeItem('ze_site_media_v1'); } catch (e) { /* ignore */ }
    }

    async function fetchAdminMedia() {
        const grid = document.getElementById('mediaGrid');
        if (grid) {
            grid.innerHTML = '<p class="col-span-full text-center text-[#F7EDE2]/60 py-12 text-xs uppercase tracking-[0.2em]">Loading site media...</p>';
        }
        try {
            const res = await fetch(`${API_ROOT}/api/admin/media`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Failed to load site media');
            const data = await res.json();
            mediaItems = Array.isArray(data.items) ? data.items : [];
            renderMediaGrid();
        } catch (err) {
            console.error('Admin media error:', err);
            showToast('Failed to load site media', true);
        }
    }

    function renderMediaGrid() {
        const grid = document.getElementById('mediaGrid');
        if (!grid) return;

        const filtered = activeMediaTab === 'all'
            ? mediaItems
            : mediaItems.filter(item => item.section === activeMediaTab);

        if (filtered.length === 0) {
            grid.innerHTML = `
                <div class="col-span-full text-center py-16 border border-[#F7EDE2]/15 bg-[#14090B]">
                    <p class="font-serif italic text-2xl text-[#F7EDE2]/75">No pictures in this section yet.</p>
                    <p class="text-xs uppercase tracking-[0.18em] text-[#F7EDE2]/50 mt-2">Click "Add Banner / Picture" above to upload one.</p>
                </div>
            `;
            return;
        }

        grid.innerHTML = filtered.map(item => {
            const hasImage = Boolean(item.image_url) && Number(item.is_active) === 1;
            const sectionLabel = MEDIA_SECTION_LABELS[item.section] || item.section;
            const isSlot = Boolean(item.slot_key);
            const displayTitle = item.title || item.eyebrow || item.slot_key || 'Site Visual';
            const displaySub = item.subtitle || item.eyebrow || '';

            return `
                <div class="bg-[#14090B] border border-[#F7EDE2]/15 flex flex-col overflow-hidden">
                    <div class="relative aspect-4/3 bg-[#0E0708] border-b border-[#F7EDE2]/12 overflow-hidden flex items-center justify-center">
                        ${hasImage
                            ? `<img src="${escMediaHtml(item.image_url)}" alt="${escMediaHtml(item.alt_text || displayTitle)}" class="w-full h-full object-cover" loading="lazy">`
                            : `<div class="text-center px-6 py-8">
                                   <p class="font-serif italic text-lg text-[#F7EDE2]/50">No Picture Set</p>
                                   <p class="text-[10px] uppercase tracking-[0.2em] text-[#F7EDE2]/35 mt-1">Using Solid Contrast 03</p>
                               </div>`
                        }
                        <span class="absolute top-3 left-3 px-2.5 py-1 bg-[#0E0708]/85 border border-[#F7EDE2]/20 text-[10px] uppercase tracking-[0.18em] text-[#F7EDE2]">
                            ${escMediaHtml(sectionLabel)}
                        </span>
                        <span class="absolute top-3 right-3 px-2 py-1 bg-[#360000] text-[10px] uppercase tracking-[0.16em] text-[#F7EDE2]">
                            #${Number(item.sort_order) || 0}
                        </span>
                    </div>
                    <div class="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                            <h3 class="font-serif text-xl text-[#F7EDE2] leading-snug">${escMediaHtml(displayTitle.replace(/\*/g, ''))}</h3>
                            ${displaySub ? `<p class="text-xs text-[#F7EDE2]/65 mt-1 line-clamp-2">${escMediaHtml(displaySub)}</p>` : ''}
                            ${item.slot_key ? `<p class="text-[10px] uppercase tracking-[0.18em] text-[#D99B9F] mt-2">Slot: ${escMediaHtml(item.slot_key)}</p>` : ''}
                        </div>
                        <div class="flex items-center gap-3 pt-2 border-t border-[#F7EDE2]/10">
                            <button type="button" onclick="editMediaItem(${item.id})"
                                class="flex-1 py-2 text-xs uppercase tracking-[0.16em] border border-[#F7EDE2]/25 text-[#F7EDE2] hover:bg-[#360000] hover:border-[#360000] transition-colors">
                                ${isSlot ? (hasImage ? 'Replace Photo' : 'Set Photo') : 'Edit / Replace'}
                            </button>
                            <button type="button" onclick="removeMediaItem(${item.id})" ${isSlot && !hasImage ? 'disabled' : ''}
                                class="px-4 py-2 text-xs uppercase tracking-[0.16em] border border-[#360000]/60 text-[#D99B9F] hover:bg-[#360000] hover:text-[#F7EDE2] transition-colors ${isSlot && !hasImage ? 'opacity-40 cursor-not-allowed' : ''}">
                                ${isSlot ? 'Clear' : 'Remove'}
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Filter tabs
    document.querySelectorAll('.media-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            activeMediaTab = btn.getAttribute('data-media-tab') || 'all';
            document.querySelectorAll('.media-tab').forEach(tab => {
                const isSelected = tab === btn;
                tab.classList.toggle('bg-[#360000]', isSelected);
                tab.classList.toggle('border-[#360000]', isSelected);
                tab.classList.toggle('text-[#F7EDE2]', isSelected);
                tab.classList.toggle('border-[#F7EDE2]/20', !isSelected);
                tab.classList.toggle('text-[#F7EDE2]/75', !isSelected);
            });
            renderMediaGrid();
        });
    });

    const mediaModal = document.getElementById('mediaModal');
    const mediaForm = document.getElementById('mediaForm');
    const mediaImageFile = document.getElementById('mediaImageFile');
    const mediaImageUrl = document.getElementById('mediaImageUrl');
    const mediaPreviewContainer = document.getElementById('mediaPreviewContainer');
    const mediaPreviewImg = document.getElementById('mediaPreviewImg');

    function setMediaPreview(src) {
        if (!mediaPreviewContainer || !mediaPreviewImg) return;
        if (src) {
            mediaPreviewImg.src = src;
            mediaPreviewContainer.classList.remove('hidden');
        } else {
            mediaPreviewImg.src = '';
            mediaPreviewContainer.classList.add('hidden');
        }
    }

    function openMediaModal(item = null) {
        if (!mediaModal || !mediaForm) return;
        mediaForm.reset();

        const isEdit = Boolean(item);
        const isSlot = Boolean(item && item.slot_key);
        const sectionField = document.getElementById('mediaSectionField');
        const sectionSelect = document.getElementById('mediaSectionSelect');
        const eyebrowRow = document.getElementById('mediaEyebrowRow');
        const ctaRow = document.getElementById('mediaCtaRow');

        document.getElementById('mediaId').value = item ? item.id : '';
        document.getElementById('mediaSlotKey').value = item && item.slot_key ? item.slot_key : '';
        document.getElementById('mediaModalTitle').textContent = isEdit
            ? (isSlot ? `Update Visual — ${item.title || item.slot_key}` : `Edit ${MEDIA_SECTION_LABELS[item.section] || 'Media'}`)
            : 'Add Banner / Lookbook Picture';

        if (sectionField) sectionField.classList.toggle('hidden', isSlot || isEdit);
        if (sectionSelect) {
            sectionSelect.value = item
                ? item.section
                : (['hero_banner', 'lookbook', 'lookbook_still'].includes(activeMediaTab) ? activeMediaTab : 'lookbook');
        }
        if (eyebrowRow) eyebrowRow.classList.toggle('hidden', isSlot);
        if (ctaRow) ctaRow.classList.toggle('hidden', isSlot);

        document.getElementById('mediaEyebrow').value = item ? (item.eyebrow || '') : '';
        document.getElementById('mediaTitle').value = item ? (item.title || '') : '';
        document.getElementById('mediaSubtitle').value = item ? (item.subtitle || '') : '';
        document.getElementById('mediaCtaText').value = item ? (item.cta_text || '') : '';
        document.getElementById('mediaCtaHref').value = item ? (item.cta_href || '') : '';
        document.getElementById('mediaAlt').value = item ? (item.alt_text || '') : '';
        document.getElementById('mediaSortOrder').value = item ? (item.sort_order ?? 1) : '';
        document.getElementById('mediaImageUrl').value = item ? (item.image_url || '') : '';

        setMediaPreview(item && item.image_url ? item.image_url : '');
        mediaModal.classList.remove('hidden');
        mediaModal.classList.add('flex');
    }

    function closeMediaModal() {
        if (!mediaModal) return;
        mediaModal.classList.add('hidden');
        mediaModal.classList.remove('flex');
        setMediaPreview('');
    }

    window.editMediaItem = function (id) {
        const item = mediaItems.find(m => Number(m.id) === Number(id));
        if (!item) return;
        openMediaModal(item);
    };

    window.removeMediaItem = async function (id) {
        const item = mediaItems.find(m => Number(m.id) === Number(id));
        if (!item) return;
        const msg = item.slot_key
            ? `Clear the picture for "${item.title || item.slot_key}"?`
            : `Remove "${item.title || item.eyebrow || 'this picture'}" from the site?`;
        if (!confirm(msg)) return;

        try {
            const res = await fetch(`${API_ROOT}/api/admin/media/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Failed to remove picture');
            invalidateStorefrontMediaCache();
            showToast(item.slot_key ? 'Picture cleared' : 'Picture removed');
            fetchAdminMedia();
        } catch (err) {
            console.error(err);
            showToast(err.message || 'Error removing picture', true);
        }
    };

    document.getElementById('addMediaBtn')?.addEventListener('click', () => openMediaModal(null));
    document.getElementById('cancelMediaModal')?.addEventListener('click', closeMediaModal);

    mediaImageFile?.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = ev => setMediaPreview(ev.target.result);
            reader.readAsDataURL(file);
        } else {
            setMediaPreview(mediaImageUrl?.value.trim() || '');
        }
    });

    mediaImageUrl?.addEventListener('input', (e) => {
        if (!mediaImageFile?.files[0]) {
            setMediaPreview(e.target.value.trim());
        }
    });

    mediaForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('saveMediaBtn');
        const originalText = saveBtn ? saveBtn.textContent : 'Save Picture';
        if (saveBtn) {
            saveBtn.textContent = 'Saving...';
            saveBtn.disabled = true;
        }

        try {
            const id = document.getElementById('mediaId').value.trim();
            const slotKey = document.getElementById('mediaSlotKey').value.trim();
            const file = mediaImageFile?.files[0];
            const imageUrlVal = mediaImageUrl?.value.trim() || '';

            if (!id && !file && !imageUrlVal) {
                showToast('Please choose an image file or enter an image URL', true);
                return;
            }

            const formData = new FormData();
            if (!id) {
                formData.append('section', document.getElementById('mediaSectionSelect').value);
            }
            if (slotKey) formData.append('slot_key', slotKey);
            formData.append('eyebrow', document.getElementById('mediaEyebrow').value.trim());
            formData.append('title', document.getElementById('mediaTitle').value.trim());
            formData.append('subtitle', document.getElementById('mediaSubtitle').value.trim());
            formData.append('cta_text', document.getElementById('mediaCtaText').value.trim());
            formData.append('cta_href', document.getElementById('mediaCtaHref').value.trim());
            formData.append('alt_text', document.getElementById('mediaAlt').value.trim());
            const sortVal = document.getElementById('mediaSortOrder').value.trim();
            if (sortVal !== '') formData.append('sort_order', sortVal);

            if (file) {
                formData.append('image', file);
            } else {
                formData.append('image_url', imageUrlVal);
                if (id && !imageUrlVal) formData.append('remove_image', 'true');
            }

            const url = id ? `${API_ROOT}/api/admin/media/${id}` : `${API_ROOT}/api/admin/media`;
            const method = id ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Failed to save picture');

            invalidateStorefrontMediaCache();
            showToast(id ? 'Picture updated' : 'Picture added');
            closeMediaModal();
            fetchAdminMedia();
        } catch (err) {
            console.error(err);
            showToast(err.message || 'Error saving picture', true);
        } finally {
            if (saveBtn) {
                saveBtn.textContent = originalText;
                saveBtn.disabled = false;
            }
        }
    });

    const bulkMediaBtn = document.getElementById('bulkMediaUploadBtn');
    const bulkMediaInput = document.getElementById('bulkMediaInput');
    if (bulkMediaBtn && bulkMediaInput) {
        bulkMediaBtn.addEventListener('click', () => bulkMediaInput.click());
        bulkMediaInput.addEventListener('change', async (e) => {
            const files = Array.from(e.target.files || []);
            if (files.length === 0) return;
            const targetSection = ['hero_banner', 'lookbook', 'lookbook_still'].includes(activeMediaTab)
                ? activeMediaTab
                : 'lookbook';

            const originalText = bulkMediaBtn.textContent;
            bulkMediaBtn.textContent = `Uploading (${files.length})...`;
            bulkMediaBtn.disabled = true;

            try {
                const formData = new FormData();
                formData.append('section', targetSection);
                files.forEach(f => formData.append('images', f));

                const res = await fetch(`${API_ROOT}/api/admin/media/batch`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` },
                    body: formData
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || 'Batch upload failed');
                invalidateStorefrontMediaCache();
                showToast(`Uploaded ${data.items?.length || files.length} pictures to ${MEDIA_SECTION_LABELS[targetSection] || targetSection}`);
                fetchAdminMedia();
            } catch (err) {
                console.error(err);
                showToast(err.message || 'Error uploading pictures', true);
            } finally {
                bulkMediaBtn.textContent = originalText;
                bulkMediaBtn.disabled = false;
                bulkMediaInput.value = '';
            }
        });
    }

    document.getElementById('restoreMediaDefaultsBtn')?.addEventListener('click', async () => {
        if (!confirm('Restore all default Hero Banners, Lookbook items, and Editorial pictures?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/media/restore-defaults`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Restore failed');
            mediaItems = Array.isArray(data.items) ? data.items : [];
            invalidateStorefrontMediaCache();
            renderMediaGrid();
            showToast('Default media restored');
        } catch (err) {
            console.error(err);
            showToast(err.message || 'Failed to restore defaults', true);
        }
    });

    // Mobile Menu Logic
    function initMobileMenu() {
        const mobileMenuBtn = document.getElementById('adminMobileMenuBtn');
        const mobileMenu = document.getElementById('adminMobileMenu');
        const closeMenuBtn = document.getElementById('adminCloseMenuBtn');
        const mobileNavProducts = document.getElementById('mobileNavProducts');
        const mobileNavMedia = document.getElementById('mobileNavMedia');
        const mobileNavOrders = document.getElementById('mobileNavOrders');
        const mobileNavUsers = document.getElementById('mobileNavUsers');
        const mobileNavPalettes = document.getElementById('mobileNavPalettes');
        const mobileNavCurations = document.getElementById('mobileNavCurations');
        const mobileNavCms = document.getElementById('mobileNavCms');
        const mobileNavConsultations = document.getElementById('mobileNavConsultations');
        const mobileNavPromoOps = document.getElementById('mobileNavPromoOps');
        const mobileNavFulfilmentOps = document.getElementById('mobileNavFulfilmentOps');
        const mobileNavCampaigns = document.getElementById('mobileNavCampaigns');
        const mobileNavAnalytics = document.getElementById('mobileNavAnalytics');
        const mobileNavFinance = document.getElementById('mobileNavFinance');
        const mobileLogoutBtn = document.getElementById('mobileLogoutBtn');

        function toggleMobileMenu() {
            if (mobileMenu.classList.contains('translate-x-full')) {
                mobileMenu.classList.remove('translate-x-full');
                document.body.style.overflow = 'hidden'; // Lock scroll
            } else {
                mobileMenu.classList.add('translate-x-full');
                document.body.style.overflow = ''; // Unlock scroll
            }
        }

        if (mobileMenuBtn) {
            mobileMenuBtn.addEventListener('click', toggleMobileMenu);
        }
        if (closeMenuBtn) {
            closeMenuBtn.addEventListener('click', toggleMobileMenu);
        }

        document.querySelectorAll('.ze-admin-mobile-tab').forEach(pill => {
            pill.addEventListener('click', () => {
                const targetId = pill.dataset.navTarget;
                const targetNav = targetId ? document.getElementById(targetId) : null;
                if (targetNav) targetNav.click();
            });
        });

        // Mobile Navigation Handlers
        if (mobileNavProducts) {
            mobileNavProducts.addEventListener('click', (e) => {
                e.preventDefault();
                const navProducts = document.getElementById('navProducts');
                if (navProducts) navProducts.click();
                toggleMobileMenu();
            });
        }

        if (mobileNavMedia) {
            mobileNavMedia.addEventListener('click', (e) => {
                e.preventDefault();
                const navMediaEl = document.getElementById('navMedia');
                if (navMediaEl) navMediaEl.click();
                toggleMobileMenu();
            });
        }

        if (mobileNavOrders) {
            mobileNavOrders.addEventListener('click', (e) => {
                e.preventDefault();
                const navOrders = document.getElementById('navOrders');
                if (navOrders) navOrders.click();
                toggleMobileMenu();
            });
        }

        if (mobileNavUsers) {
            mobileNavUsers.addEventListener('click', (e) => {
                e.preventDefault();
                const navUsers = document.getElementById('navUsers');
                if (navUsers) navUsers.click();
                toggleMobileMenu();
            });
        }

        if (mobileLogoutBtn) {
            mobileLogoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                const logoutBtn = document.getElementById('logoutBtn');
                if (logoutBtn) logoutBtn.click();
            });
        }

        [mobileNavPalettes, mobileNavCurations, mobileNavCms, mobileNavConsultations, mobileNavPromoOps, mobileNavFulfilmentOps, mobileNavCampaigns, mobileNavAnalytics, mobileNavFinance].forEach((mEl, idx) => {
            const targets = [navPalettes, navCurations, navCms, navConsultations, navPromoOps, navFulfilmentOps, navCampaigns, navAnalytics, navFinance];
            if (mEl && targets[idx]) {
                mEl.addEventListener('click', (e) => {
                    e.preventDefault();
                    targets[idx].click();
                    toggleMobileMenu();
                });
            }
        });
    }

    window.ZE_ADMIN_CTX = {
        API_ROOT,
        token,
        user,
        showSection,
        fetchProducts,
        fetchOrders,
        escHtml: escMediaHtml
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMobileMenu);
    } else {
        initMobileMenu();
    }


})();
