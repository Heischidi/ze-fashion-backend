// =====================================================================
// ZË — Phase 4 Admin Extensions (Campaigns, Base Analytics & Finance)
// =====================================================================
(function () {
    const ctx = window.ZE_ADMIN_CTX;
    if (!ctx) return;

    const { API_ROOT, token, showSection, fetchProducts, escHtml } = ctx;
    const authHeaders = { 'Authorization': `Bearer ${token}` };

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

    function fmtNaira(n) {
        return '₦' + Number(n || 0).toLocaleString('en-NG');
    }

    const navCampaigns = document.getElementById('navCampaigns');
    const navAnalytics = document.getElementById('navAnalytics');
    const navFinance = document.getElementById('navFinance');
    const campaignsSection = document.getElementById('campaignsSection');
    const analyticsSection = document.getElementById('analyticsSection');
    const financeSection = document.getElementById('financeSection');

    if (navCampaigns) {
        navCampaigns.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(campaignsSection, navCampaigns);
            loadCampaignsAdmin();
        });
    }
    if (navAnalytics) {
        navAnalytics.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(analyticsSection, navAnalytics);
            loadAnalyticsAdmin();
        });
    }
    if (navFinance) {
        navFinance.addEventListener('click', (e) => {
            e.preventDefault();
            showSection(financeSection, navFinance);
            loadFinanceAdmin();
        });
    }

    // -----------------------------------------------------------------
    // 1. Campaigns CRUD
    // -----------------------------------------------------------------
    let campaignsList = [];
    let cachedPalettes = [];
    let cachedProducts = [];

    async function loadCampaignDependencies() {
        try {
            const [resPal, resProd] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/palettes`, { headers: authHeaders }),
                fetch(`${API_ROOT}/api/admin/products`, { headers: authHeaders })
            ]);
            if (resPal.ok) {
                const pd = await resPal.json();
                cachedPalettes = Array.isArray(pd) ? pd : (pd.items || []);
            }
            if (resProd.ok) {
                const prd = await resProd.json();
                cachedProducts = Array.isArray(prd) ? prd : (prd.items || []);
            }
        } catch (err) {
            console.error('Campaign deps error:', err);
        }
    }

    function renderCampaignChecklists(selectedPaletteIds = [], selectedProductIds = []) {
        const palWrap = document.getElementById('campPalettesChecklist');
        const prodWrap = document.getElementById('campProductsChecklist');
        const palSet = new Set((selectedPaletteIds || []).map(Number));
        const prodSet = new Set((selectedProductIds || []).map(Number));

        if (palWrap) {
            palWrap.innerHTML = cachedPalettes.length
                ? cachedPalettes.map((p) => `
                    <label class="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" class="camp-pal-chk accent-[#360000]" value="${p.id}" ${palSet.has(Number(p.id)) ? 'checked' : ''}>
                        <span>${escHtml(p.name)}</span>
                    </label>
                `).join('')
                : '<p class="text-[#F7EDE2]/45">No Palettes available.</p>';
        }
        if (prodWrap) {
            prodWrap.innerHTML = cachedProducts.length
                ? cachedProducts.map((pr) => `
                    <label class="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" class="camp-prod-chk accent-[#360000]" value="${pr.id}" ${prodSet.has(Number(pr.id)) ? 'checked' : ''}>
                        <span>${escHtml(pr.title || pr.name)}</span>
                    </label>
                `).join('')
                : '<p class="text-[#F7EDE2]/45">No Art Pieces available.</p>';
        }
    }

    async function loadCampaignsAdmin() {
        try {
            const [resCamp] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/campaigns`, { headers: authHeaders }),
                loadCampaignDependencies()
            ]);
            if (resCamp.ok) {
                const data = await resCamp.json();
                campaignsList = data.items || [];
                renderCampaignsTable();
            }
        } catch (err) {
            console.error(err);
            notify('Failed to load campaigns');
        }
    }

    function renderCampaignsTable() {
        const tbody = document.getElementById('campaignsTableBody');
        if (!tbody) return;
        if (!campaignsList.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="px-5 py-6 text-center text-[#F7EDE2]/55">No campaigns created yet.</td></tr>';
            return;
        }
        tbody.innerHTML = campaignsList.map((c) => {
            const win = [c.start_date, c.end_date].filter(Boolean).join(' → ') || 'Always on';
            const palCount = (c.featured_palettes || []).length;
            const prodCount = (c.featured_products || []).length;
            return `
                <tr class="hover:bg-[#360000]/10 transition-colors">
                    <td class="px-5 py-3">
                        <div class="text-[#F7EDE2] font-medium">${escHtml(c.name)}</div>
                        <div class="text-xs text-[#F7EDE2]/55">/campaign.html?slug=${escHtml(c.slug)}</div>
                    </td>
                    <td class="px-5 py-3 text-xs">${escHtml(win)}</td>
                    <td class="px-5 py-3 text-xs">${palCount} Palettes · ${prodCount} Art Pieces</td>
                    <td class="px-5 py-3 text-xs">
                        ${c.discount_code ? `<span class="px-2 py-0.5 border border-[#360000] text-[#F7EDE2] mr-1">${escHtml(c.discount_code)}</span>` : ''}
                        <span class="${Number(c.is_active) === 1 ? 'text-emerald-300' : 'text-[#F7EDE2]/45'}">${Number(c.is_active) === 1 ? 'Active' : 'Paused'}</span>
                    </td>
                    <td class="px-5 py-3">
                        <div class="flex flex-wrap gap-2">
                            <button type="button" onclick="zeCopyCampaignUrl('${escHtml(c.slug)}')" class="text-xs uppercase tracking-[0.14em] border border-[#F7EDE2]/25 px-2.5 py-1 hover:bg-[#360000]">Copy Link</button>
                            <button type="button" onclick="zeEditCampaign(${c.id})" class="text-xs uppercase tracking-[0.14em] border border-[#F7EDE2]/25 px-2.5 py-1 hover:bg-[#360000]">Edit</button>
                            <button type="button" onclick="zeDeleteCampaign(${c.id})" class="text-xs uppercase tracking-[0.14em] border border-red-400/30 text-red-300 px-2.5 py-1 hover:bg-red-900/40">Delete</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    window.zeCopyCampaignUrl = function (slug) {
        const url = `${window.location.origin}/campaign.html?slug=${encodeURIComponent(slug)}`;
        navigator.clipboard?.writeText(url);
        notify('Campaign landing URL copied');
    };

    const addCampaignBtn = document.getElementById('addCampaignBtn');
    if (addCampaignBtn) {
        addCampaignBtn.addEventListener('click', async () => {
            if (!cachedPalettes.length && !cachedProducts.length) await loadCampaignDependencies();
            document.getElementById('campId').value = '';
            document.getElementById('campName').value = '';
            document.getElementById('campSlug').value = '';
            document.getElementById('campStart').value = '';
            document.getElementById('campEnd').value = '';
            document.getElementById('campDiscount').value = '';
            document.getElementById('campBannerUrl').value = '';
            document.getElementById('campBannerFile').value = '';
            document.getElementById('campDesc').value = '';
            document.getElementById('campActive').checked = true;
            renderCampaignChecklists([], []);
            const modal = document.getElementById('campaignModal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        });
    }

    window.zeEditCampaign = async function (id) {
        if (!cachedPalettes.length && !cachedProducts.length) await loadCampaignDependencies();
        const c = campaignsList.find((x) => Number(x.id) === Number(id));
        if (!c) return;
        document.getElementById('campId').value = c.id;
        document.getElementById('campName').value = c.name || '';
        document.getElementById('campSlug').value = c.slug || '';
        document.getElementById('campStart').value = c.start_date || '';
        document.getElementById('campEnd').value = c.end_date || '';
        document.getElementById('campDiscount').value = c.discount_code || '';
        document.getElementById('campBannerUrl').value = c.banner_image || '';
        document.getElementById('campBannerFile').value = '';
        document.getElementById('campDesc').value = c.description || '';
        document.getElementById('campActive').checked = Number(c.is_active) === 1;
        renderCampaignChecklists(c.featured_palettes || [], c.featured_products || []);
        const modal = document.getElementById('campaignModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    };

    window.zeDeleteCampaign = async function (id) {
        if (!confirm('Delete this campaign?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/campaigns/${id}`, {
                method: 'DELETE',
                headers: authHeaders
            });
            if (!res.ok) throw new Error('Delete failed');
            notify('Campaign deleted');
            loadCampaignsAdmin();
        } catch (err) {
            console.error(err);
            notify('Failed to delete campaign');
        }
    };

    const campaignForm = document.getElementById('campaignForm');
    if (campaignForm) {
        campaignForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('campId').value;
            const fd = new FormData();
            fd.append('name', document.getElementById('campName').value.trim());
            fd.append('slug', document.getElementById('campSlug').value.trim());
            fd.append('start_date', document.getElementById('campStart').value || '');
            fd.append('end_date', document.getElementById('campEnd').value || '');
            fd.append('discount_code', document.getElementById('campDiscount').value.trim().toUpperCase());
            fd.append('banner_image', document.getElementById('campBannerUrl').value.trim());
            fd.append('description', document.getElementById('campDesc').value.trim());
            fd.append('is_active', document.getElementById('campActive').checked ? '1' : '0');

            const selPal = Array.from(document.querySelectorAll('.camp-pal-chk:checked')).map((el) => Number(el.value));
            const selProd = Array.from(document.querySelectorAll('.camp-prod-chk:checked')).map((el) => Number(el.value));
            fd.append('featured_palettes', JSON.stringify(selPal));
            fd.append('featured_products', JSON.stringify(selProd));

            const fileInput = document.getElementById('campBannerFile');
            if (fileInput?.files?.[0]) {
                fd.append('banner_file', fileInput.files[0]);
            }

            try {
                const res = await fetch(id ? `${API_ROOT}/api/admin/campaigns/${id}` : `${API_ROOT}/api/admin/campaigns`, {
                    method: id ? 'PUT' : 'POST',
                    headers: authHeaders,
                    body: fd
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to save campaign');
                notify('Campaign saved');
                const modal = document.getElementById('campaignModal');
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                loadCampaignsAdmin();
            } catch (err) {
                console.error(err);
                notify(err.message || 'Error saving campaign');
            }
        });
    }

    // -----------------------------------------------------------------
    // 2. Base & Advanced Analytics Dashboard + CSV Export
    // -----------------------------------------------------------------
    let latestAnalyticsPayload = null;
    const analyticsDaysSelect = document.getElementById('analyticsDaysSelect');
    if (analyticsDaysSelect) {
        analyticsDaysSelect.addEventListener('change', loadAnalyticsAdmin);
    }

    function downloadCsv(filename, rows) {
        if (!Array.isArray(rows) || !rows.length) {
            notify('Nothing to export yet');
            return;
        }
        const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const csv = rows.map((row) => row.map(escapeCell).join(',')).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    const exportAnalyticsCsvBtn = document.getElementById('exportAnalyticsCsvBtn');
    if (exportAnalyticsCsvBtn) {
        exportAnalyticsCsvBtn.addEventListener('click', () => {
            if (!latestAnalyticsPayload) {
                notify('Load analytics first');
                return;
            }
            const { summary, advanced } = latestAnalyticsPayload;
            const k = summary?.kpis || {};
            const ret = advanced?.retention || {};
            const rows = [
                ['Section', 'Metric', 'Value'],
                ['KPI', 'Sessions', k.sessions || 0],
                ['KPI', 'Page Views', k.page_views || 0],
                ['KPI', 'Art Piece Views', k.product_views || 0],
                ['KPI', 'Add to Bag', k.add_to_cart || 0],
                ['KPI', 'Checkout Starts', k.checkout_starts || 0],
                ['KPI', 'Orders', k.orders_count || 0],
                ['KPI', 'Conversion Rate (%)', k.conversion_rate || 0],
                ['KPI', 'Revenue (NGN)', k.revenue || 0],
                ['KPI', 'AOV (NGN)', k.aov || 0],
                ['Retention', 'Unique Customers', ret.unique_customers || 0],
                ['Retention', 'Repeat Customers', ret.repeat_customers || 0],
                ['Retention', 'Repeat Buyer Rate (%)', ret.repeat_buyer_rate || 0]
            ];
            (advanced?.monthly_cohorts || []).forEach((c) => {
                rows.push(['Cohort ' + c.month, `Orders: ${c.orders} / Buyers: ${c.unique_buyers}`, c.revenue]);
            });
            downloadCsv(`ze-analytics-${analyticsDaysSelect?.value || '30'}d.csv`, rows);
        });
    }

    async function loadAnalyticsAdmin() {
        const days = analyticsDaysSelect?.value || '30';
        try {
            const [res, advRes] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/analytics/summary?days=${encodeURIComponent(days)}`, { headers: authHeaders }),
                fetch(`${API_ROOT}/api/admin/analytics/advanced?days=${encodeURIComponent(days)}`, { headers: authHeaders })
            ]);
            if (!res.ok) throw new Error('Failed to load analytics');
            const data = await res.json();
            const adv = advRes.ok ? await advRes.json() : {};
            latestAnalyticsPayload = { summary: data, advanced: adv };
            const k = data.kpis || {};

            const kpiGrid = document.getElementById('analyticsKpiGrid');
            if (kpiGrid) {
                const cards = [
                    { label: 'Sessions / Visitors', val: Number(k.sessions || 0).toLocaleString() },
                    { label: 'Page Views', val: Number(k.page_views || 0).toLocaleString() },
                    { label: 'Art Piece Views', val: Number(k.product_views || 0).toLocaleString() },
                    { label: 'Add to Bag', val: Number(k.add_to_cart || 0).toLocaleString() },
                    { label: 'Checkout Starts', val: Number(k.checkout_starts || 0).toLocaleString() },
                    { label: 'Completed Orders', val: Number(k.orders_count || 0).toLocaleString() },
                    { label: 'Conversion Rate', val: `${k.conversion_rate || 0}%` },
                    { label: 'Revenue & AOV', val: fmtNaira(k.revenue), sub: `AOV: ${fmtNaira(k.aov)}` }
                ];
                kpiGrid.innerHTML = cards.map((c) => `
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-[#561216]">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-[#F7EDE2]/65">${escHtml(c.label)}</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] mt-2 leading-none">${escHtml(c.val)}</p>
                        ${c.sub ? `<p class="text-xs text-[#C7858B] mt-2">${escHtml(c.sub)}</p>` : ''}
                    </div>
                `).join('');
            }

            const srcBody = document.getElementById('analyticsSourcesBody');
            if (srcBody) {
                const rows = data.traffic_sources || [];
                srcBody.innerHTML = rows.length
                    ? rows.map((r) => `<tr><td class="px-4 py-2.5">${escHtml(r.source)}</td><td class="px-4 py-2.5 text-right font-medium text-[#F7EDE2]">${r.visits}</td></tr>`).join('')
                    : '<tr><td class="px-4 py-4 text-[#F7EDE2]/45">No traffic data recorded yet.</td></tr>';
            }

            const pagesBody = document.getElementById('analyticsPagesBody');
            if (pagesBody) {
                const rows = data.popular_pages || [];
                pagesBody.innerHTML = rows.length
                    ? rows.map((r) => `<tr><td class="px-4 py-2.5">${escHtml(r.page_path)}</td><td class="px-4 py-2.5 text-right font-medium text-[#F7EDE2]">${r.views}</td></tr>`).join('')
                    : '<tr><td class="px-4 py-4 text-[#F7EDE2]/45">No page views recorded yet.</td></tr>';
            }

            const prodBody = document.getElementById('analyticsTopProductsBody');
            if (prodBody) {
                const rows = data.top_products || [];
                prodBody.innerHTML = rows.length
                    ? rows.map((r) => `<tr><td class="px-4 py-2.5">${escHtml(r.title)}</td><td class="px-4 py-2.5 text-right font-medium text-[#F7EDE2]">${r.views} views</td></tr>`).join('')
                    : '<tr><td class="px-4 py-4 text-[#F7EDE2]/45">No Art Piece views recorded yet.</td></tr>';
            }

            // Advanced Retention Cards
            const retGrid = document.getElementById('analyticsRetentionGrid');
            const ret = adv.retention || {};
            if (retGrid) {
                const retCards = [
                    { label: 'Unique Buyers', val: Number(ret.unique_customers || 0).toLocaleString() },
                    { label: 'Repeat Buyers', val: Number(ret.repeat_customers || 0).toLocaleString(), sub: `Rate: ${ret.repeat_buyer_rate || 0}%` },
                    { label: 'Avg Orders / Buyer', val: ret.avg_orders_per_customer || 0 },
                    { label: 'Returning Revenue', val: fmtNaira(ret.returning_customer_revenue), sub: `First-order: ${fmtNaira(ret.new_customer_revenue)}` }
                ];
                retGrid.innerHTML = retCards.map((c) => `
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-[#561216]">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-[#F7EDE2]/65">${escHtml(c.label)}</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] mt-2 leading-none">${escHtml(c.val)}</p>
                        ${c.sub ? `<p class="text-xs text-[#C7858B] mt-2">${escHtml(c.sub)}</p>` : ''}
                    </div>
                `).join('');
            }

            // Advanced Funnel Step Conversion Cards
            const funGrid = document.getElementById('analyticsFunnelGrid');
            const fun = adv.funnel || {};
            if (funGrid) {
                const funCards = [
                    { label: 'Views → Art Piece', val: `${fun.views_to_product_pct || 0}%` },
                    { label: 'Art Piece → Bag', val: `${fun.product_to_cart_pct || 0}%` },
                    { label: 'Bag → Checkout', val: `${fun.cart_to_checkout_pct || 0}%` },
                    { label: 'Checkout → Order', val: `${fun.checkout_to_order_pct || 0}%` }
                ];
                funGrid.innerHTML = funCards.map((c) => `
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-[#360000]">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-[#F7EDE2]/65">${escHtml(c.label)}</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] mt-2 leading-none">${escHtml(c.val)}</p>
                    </div>
                `).join('');
            }

            const attrBody = document.getElementById('analyticsCampaignAttrBody');
            if (attrBody) {
                const rows = adv.campaign_attribution || [];
                attrBody.innerHTML = rows.length
                    ? rows.map((r) => `<tr><td class="px-4 py-2.5">${escHtml(r.code)} <span class="text-[#F7EDE2]/50">(${escHtml(r.campaign_name)})</span></td><td class="px-4 py-2.5 text-right">${r.orders}</td><td class="px-4 py-2.5 text-right font-medium text-[#F7EDE2]">${fmtNaira(r.revenue)}</td></tr>`).join('')
                    : '<tr><td colspan="3" class="px-4 py-4 text-[#F7EDE2]/45">No campaign discount usage yet.</td></tr>';
            }

            const cohBody = document.getElementById('analyticsCohortsBody');
            if (cohBody) {
                const rows = adv.monthly_cohorts || [];
                cohBody.innerHTML = rows.length
                    ? rows.map((r) => `<tr><td class="px-4 py-2.5">${escHtml(r.month)}</td><td class="px-4 py-2.5 text-right">${r.unique_buyers} / ${r.orders}</td><td class="px-4 py-2.5 text-right font-medium text-[#F7EDE2]">${fmtNaira(r.revenue)}</td></tr>`).join('')
                    : '<tr><td colspan="3" class="px-4 py-4 text-[#F7EDE2]/45">No cohort revenue recorded yet.</td></tr>';
            }
        } catch (err) {
            console.error(err);
            notify('Could not load analytics');
        }
    }

    // -----------------------------------------------------------------
    // 3. Finance Summary & Expenditures CRUD
    // -----------------------------------------------------------------
    const financeDaysSelect = document.getElementById('financeDaysSelect');
    if (financeDaysSelect) {
        financeDaysSelect.addEventListener('change', loadFinanceAdmin);
    }

    let expendituresList = [];

    const exportExpensesCsvBtn = document.getElementById('exportExpensesCsvBtn');
    if (exportExpensesCsvBtn) {
        exportExpensesCsvBtn.addEventListener('click', () => {
            const rows = [
                ['ID', 'Date', 'Title', 'Category', 'Payee', 'Amount (NGN)', 'Receipt URL', 'Notes']
            ];
            expendituresList.forEach((ex) => {
                rows.push([
                    ex.id,
                    ex.incurred_date || '',
                    ex.title || '',
                    ex.category || '',
                    ex.payee || '',
                    ex.amount || 0,
                    ex.receipt_url || '',
                    ex.notes || ''
                ]);
            });
            downloadCsv('ze-expenditures.csv', rows);
        });
    }

    async function loadFinanceAdmin() {
        const days = financeDaysSelect?.value || '30';
        try {
            const [resSum, resExp] = await Promise.all([
                fetch(`${API_ROOT}/api/admin/finance/summary?days=${encodeURIComponent(days)}`, { headers: authHeaders }),
                fetch(`${API_ROOT}/api/admin/expenditures`, { headers: authHeaders })
            ]);
            if (resSum.ok) {
                const fin = await resSum.json();
                renderFinanceSummary(fin);
            } else {
                const grid = document.getElementById('financeSummaryGrid');
                if (grid) grid.innerHTML = '<div class="col-span-full p-4 bg-[#14090B] border border-[#F7EDE2]/14 text-xs text-[#B0646D]">Finance role permission required to view financial totals.</div>';
            }
            if (resExp.ok) {
                const ed = await resExp.json();
                expendituresList = ed.items || [];
                renderExpendituresTable();
            }
        } catch (err) {
            console.error(err);
            notify('Error loading finance records');
        }
    }

    function renderFinanceSummary(fin) {
        const grid = document.getElementById('financeSummaryGrid');
        const catsWrap = document.getElementById('financeCategoriesList');
        const s = fin.sales || {};
        const st = fin.settlements || {};
        const rf = fin.refunds || {};
        const ex = fin.expenses || {};

        if (grid) {
            grid.innerHTML = `
                <div class="ze-admin-hero-card p-5 sm:p-6">
                    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                        <div>
                            <span class="text-[11px] uppercase tracking-[0.22em] text-[#F7EDE2]/75">Net Cash Position</span>
                            <p class="text-3xl sm:text-4xl font-serif text-[#F7EDE2] mt-2 leading-none">${fmtNaira(fin.net_position)}</p>
                            <p class="text-xs text-[#F7EDE2]/70 mt-2">Settled payments minus refunds and operating expenses</p>
                        </div>
                        <div class="grid grid-cols-3 gap-2 sm:gap-3 w-full sm:w-auto">
                            <div class="bg-[#0E0708]/45 border border-[#F7EDE2]/15 px-3 py-2">
                                <span class="block text-[10px] uppercase tracking-[0.14em] text-emerald-300">Settled</span>
                                <span class="block text-sm font-medium text-[#F7EDE2] mt-0.5">${fmtNaira(st.paystack_settled_amount)}</span>
                            </div>
                            <div class="bg-[#0E0708]/45 border border-[#F7EDE2]/15 px-3 py-2">
                                <span class="block text-[10px] uppercase tracking-[0.14em] text-amber-300">Refunds</span>
                                <span class="block text-sm font-medium text-[#F7EDE2] mt-0.5">${fmtNaira(rf.original_payment_settled_total)}</span>
                            </div>
                            <div class="bg-[#0E0708]/45 border border-[#F7EDE2]/15 px-3 py-2">
                                <span class="block text-[10px] uppercase tracking-[0.14em] text-rose-300">Expenses</span>
                                <span class="block text-sm font-medium text-[#F7EDE2] mt-0.5">${fmtNaira(ex.total_expenses)}</span>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-[#C7858B] space-y-1.5">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-[#C7858B]">Sales</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] leading-none">${fmtNaira(s.net_order_value)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/70">${Number(s.order_count || 0)} orders · Gross ${fmtNaira(s.gross_sales_total)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/55">Discounts ${fmtNaira(s.discounts_given)} · Delivery ${fmtNaira(s.delivery_fees_collected)}</p>
                    </div>
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-emerald-400/80 space-y-1.5">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-emerald-300">Settled</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] leading-none">${fmtNaira(st.paystack_settled_amount)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/70">${Number(st.paystack_settled_orders || 0)} confirmed</p>
                        <p class="text-[11px] text-[#F7EDE2]/55">Pending ${fmtNaira(st.pending_payment_amount)} · Credit: ${Number(st.credit_covered_orders || 0)}</p>
                    </div>
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-amber-300/80 space-y-1.5">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-amber-300">Refunds</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] leading-none">${fmtNaira(rf.original_payment_settled_total)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/70">Pending payout ${fmtNaira(rf.original_payment_pending_total)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/55">Zë Credit ${fmtNaira(rf.ze_credit_issued_total)}</p>
                    </div>
                    <div class="ze-admin-card p-4 sm:p-5 border-t-2 border-t-rose-400/80 space-y-1.5">
                        <span class="block text-[10px] uppercase tracking-[0.18em] text-rose-300">Expenses</span>
                        <p class="text-2xl sm:text-3xl font-serif text-[#F7EDE2] leading-none">${fmtNaira(ex.total_expenses)}</p>
                        <p class="text-[11px] text-[#F7EDE2]/70">${Number(ex.expense_count || 0)} recorded entries</p>
                        <p class="text-[11px] text-[#F7EDE2]/55">Operating spend</p>
                    </div>
                </div>
            `;
        }

        if (catsWrap) {
            const cats = ex.by_category || [];
            catsWrap.innerHTML = cats.length
                ? cats.map((c) => `<span class="px-3 py-1.5 bg-[#0E0708] border border-[#F7EDE2]/15 text-[#F7EDE2]/85">${escHtml(c.category)}: <strong>${fmtNaira(c.amount)}</strong></span>`).join('')
                : '<span class="text-[#F7EDE2]/45">No expenses recorded in this period.</span>';
        }
    }

    function renderExpendituresTable() {
        const tbody = document.getElementById('expendituresTableBody');
        if (!tbody) return;
        if (!expendituresList.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-6 text-center text-[#F7EDE2]/55">No expenditure records yet.</td></tr>';
            return;
        }
        tbody.innerHTML = expendituresList.map((ex) => `
            <tr class="hover:bg-[#360000]/10 transition-colors">
                <td class="px-5 py-3">
                    <div class="text-[#F7EDE2] font-medium">${escHtml(ex.title)}</div>
                    <div class="text-xs text-[#F7EDE2]/55">${escHtml(ex.incurred_date || '')}</div>
                </td>
                <td class="px-5 py-3 text-xs">${escHtml(ex.category || 'Operations')}</td>
                <td class="px-5 py-3 text-xs">${escHtml(ex.payee || '—')}</td>
                <td class="px-5 py-3 font-medium text-[#F7EDE2]">${fmtNaira(ex.amount)}</td>
                <td class="px-5 py-3 text-xs">
                    ${ex.receipt_url ? `<a href="${escHtml(ex.receipt_url)}" target="_blank" rel="noopener" class="underline text-[#B0646D]">View Receipt</a>` : '<span class="text-[#F7EDE2]/40">—</span>'}
                </td>
                <td class="px-5 py-3 space-x-2">
                    <button type="button" onclick="zeEditExpenditure(${ex.id})" class="text-xs uppercase tracking-[0.14em] border border-[#F7EDE2]/25 px-2.5 py-1 hover:bg-[#360000]">Edit</button>
                    <button type="button" onclick="zeDeleteExpenditure(${ex.id})" class="text-xs uppercase tracking-[0.14em] border border-red-400/30 text-red-300 px-2.5 py-1 hover:bg-red-900/40">Delete</button>
                </td>
            </tr>
        `).join('');
    }

    const addExpenditureBtn = document.getElementById('addExpenditureBtn');
    if (addExpenditureBtn) {
        addExpenditureBtn.addEventListener('click', () => {
            document.getElementById('expId').value = '';
            document.getElementById('expTitle').value = '';
            document.getElementById('expCategory').value = 'Production';
            document.getElementById('expPayee').value = '';
            document.getElementById('expAmount').value = '';
            document.getElementById('expDate').value = new Date().toISOString().slice(0, 10);
            document.getElementById('expReceiptUrl').value = '';
            document.getElementById('expReceiptFile').value = '';
            document.getElementById('expNotes').value = '';
            const modal = document.getElementById('expenditureModal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        });
    }

    window.zeEditExpenditure = function (id) {
        const ex = expendituresList.find((x) => Number(x.id) === Number(id));
        if (!ex) return;
        document.getElementById('expId').value = ex.id;
        document.getElementById('expTitle').value = ex.title || '';
        document.getElementById('expCategory').value = ex.category || '';
        document.getElementById('expPayee').value = ex.payee || '';
        document.getElementById('expAmount').value = ex.amount || '';
        document.getElementById('expDate').value = ex.incurred_date || '';
        document.getElementById('expReceiptUrl').value = ex.receipt_url || '';
        document.getElementById('expReceiptFile').value = '';
        document.getElementById('expNotes').value = ex.notes || '';
        const modal = document.getElementById('expenditureModal');
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    };

    window.zeDeleteExpenditure = async function (id) {
        if (!confirm('Delete this expenditure record?')) return;
        try {
            const res = await fetch(`${API_ROOT}/api/admin/expenditures/${id}`, {
                method: 'DELETE',
                headers: authHeaders
            });
            if (!res.ok) throw new Error('Delete failed');
            notify('Expenditure deleted');
            loadFinanceAdmin();
        } catch (err) {
            console.error(err);
            notify('Failed to delete expenditure');
        }
    };

    const expenditureForm = document.getElementById('expenditureForm');
    if (expenditureForm) {
        expenditureForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('expId').value;
            const fd = new FormData();
            fd.append('title', document.getElementById('expTitle').value.trim());
            fd.append('category', document.getElementById('expCategory').value.trim());
            fd.append('payee', document.getElementById('expPayee').value.trim());
            fd.append('amount', document.getElementById('expAmount').value);
            fd.append('incurred_date', document.getElementById('expDate').value);
            fd.append('receipt_url', document.getElementById('expReceiptUrl').value.trim());
            fd.append('notes', document.getElementById('expNotes').value.trim());
            const rf = document.getElementById('expReceiptFile');
            if (rf?.files?.[0]) fd.append('receipt_file', rf.files[0]);

            try {
                const res = await fetch(id ? `${API_ROOT}/api/admin/expenditures/${id}` : `${API_ROOT}/api/admin/expenditures`, {
                    method: id ? 'PUT' : 'POST',
                    headers: authHeaders,
                    body: fd
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to save expenditure');
                notify('Expenditure saved');
                const modal = document.getElementById('expenditureModal');
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                loadFinanceAdmin();
            } catch (err) {
                console.error(err);
                notify(err.message || 'Error saving expenditure');
            }
        });
    }
})();
