document.addEventListener('DOMContentLoaded', () => {
    if (!window.requireAuth(['admin', 'dealer_manager', 'sales_manager', 'telecaller'])) return;

    const user = JSON.parse(localStorage.getItem('user') || '{}');
    const prof = document.getElementById('profileName');
    if (prof) prof.textContent = user.name || 'Dealer Admin';

    let allRecords = [];
    let filteredRecords = [];
    let allDealers = [];
    let allProducts = [];
    let selectedProducts = new Map();
    let productPriceMode = 'b2b';
    let currentPage = 1;
    let pageSize = 25;
    let monthlyTarget = Number(localStorage.getItem('dealer_sales_monthly_target')) || 5000000;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    function fmtLocalDate(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function fmtINR(val) {
        return '₹' + (Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function esc(str) {
        return String(str ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    let wkRangePicker = null;
    let wkStartStr = '';
    let wkEndStr = '';

    function initControls() {
        const sumYearSel = document.getElementById('sum_year');
        const sumMonthSel = document.getElementById('sum_month');
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const todayStr = fmtLocalDate(now);

        if (sumYearSel) {
            sumYearSel.innerHTML = '<option value="">All Years</option>';
            for (let y = curYear + 1; y >= curYear - 3; y--) {
                sumYearSel.innerHTML += `<option value="${y}" ${y === curYear ? 'selected' : ''}>${y}</option>`;
            }
        }

        if (sumMonthSel) {
            sumMonthSel.innerHTML = monthNames.map((m, idx) => `<option value="${idx + 1}" ${idx + 1 === curMonth ? 'selected' : ''}>${m}</option>`).join('');
        }

        const fltDate = document.getElementById('flt_date');
        if (fltDate) {
            fltDate.max = todayStr;
            fltDate.value = todayStr;
        }

        const endD = new Date();
        const startD = new Date(endD);
        const dow = startD.getDay();
        startD.setDate(startD.getDate() - (dow === 0 ? 6 : dow - 1));
        wkStartStr = fmtLocalDate(startD);
        wkEndStr = fmtLocalDate(endD);

        const wkRangeEl = document.getElementById('wk_date_range');
        if (wkRangeEl && typeof flatpickr !== 'undefined') {
            wkRangePicker = flatpickr(wkRangeEl, {
                mode: 'range',
                dateFormat: 'Y-m-d',
                maxDate: 'today',
                defaultDate: [wkStartStr, wkEndStr],
                onChange: (selectedDates) => {
                    if (selectedDates.length === 2) {
                        wkStartStr = fmtLocalDate(selectedDates[0]);
                        wkEndStr = fmtLocalDate(selectedDates[1]);
                        loadWeeklySummary();
                    } else if (selectedDates.length === 1) {
                        wkStartStr = fmtLocalDate(selectedDates[0]);
                        wkEndStr = fmtLocalDate(selectedDates[0]);
                    }
                }
            });
        } else if (wkRangeEl) {
            wkRangeEl.value = `${wkStartStr} to ${wkEndStr}`;
        }

        const searchEl = document.getElementById('globalSearch');
        if (searchEl) searchEl.addEventListener('input', applyClientFilters);
    }

    async function loadMeta() {
        const token = localStorage.getItem('token');
        try {
            const [dRes, pRes] = await Promise.all([
                fetch(`${window.API_URL}/dealers`, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(`${window.API_URL}/products`, { headers: { Authorization: `Bearer ${token}` } })
            ]);
            if (dRes.ok) {
                const dJson = await dRes.json();
                allDealers = Array.isArray(dJson) ? dJson : (dJson.dealers || []);
                populateDealerDropdowns();
            }
            if (pRes.ok) {
                const pJson = await pRes.json();
                allProducts = Array.isArray(pJson) ? pJson : (pJson.products || []);
                populateProductFilter();
                renderModalProducts();
            }
        } catch (err) {
            console.error('[DealerSalesRecord] Meta load error:', err);
        }
    }

    function populateDealerDropdowns() {
        const sorted = [...allDealers].sort((a, b) => (a.dealer_name || '').localeCompare(b.dealer_name || ''));
        const opts = sorted.map(d => `<option value="${d.dealer_id}">${esc(d.dealer_name)}${d.city ? ' (' + esc(d.city) + ')' : ''}</option>`).join('');
        ['flt_dealer', 'sum_dealer', 'wk_dealer'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = `<option value="">All Dealers</option>${opts}`;
        });
        const mdlDealer = document.getElementById('mdl_dealer');
        if (mdlDealer) mdlDealer.innerHTML = `<option value="">Select Dealer...</option>${opts}`;
    }

    function populateProductFilter() {
        const el = document.getElementById('flt_product');
        if (!el) return;
        const names = [...new Set(allProducts.map(p => p.name).filter(Boolean))].sort();
        el.innerHTML = '<option value="">All Products</option>' + names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    }

    async function loadDailyRecords() {
        const token = localStorage.getItem('token');
        const fltDateEl = document.getElementById('flt_date');
        const todayStr = fmtLocalDate(new Date());
        let date = fltDateEl?.value || '';
        if (date && date > todayStr) {
            alert('Future dates are not allowed. Resetting to today.');
            date = todayStr;
            if (fltDateEl) fltDateEl.value = todayStr;
        }
        const dealerId = document.getElementById('flt_dealer')?.value || '';
        const salesperson = document.getElementById('flt_salesperson')?.value || '';

        const params = new URLSearchParams();
        if (date) params.append('date', date);
        if (dealerId) params.append('dealer_id', dealerId);
        if (salesperson) params.append('salesperson', salesperson);

        const tbody = document.getElementById('recordsTableBody');
        if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="tor-loading"><i class="fas fa-circle-notch fa-spin"></i> Loading dealer sales records...</td></tr>';

        try {
            const res = await fetch(`${window.API_URL}/dealers/sales-order-records?${params.toString()}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            allRecords = data.records || [];

            const spEl = document.getElementById('flt_salesperson');
            if (spEl && spEl.options.length <= 1) {
                const sps = [...new Set(allRecords.map(r => r.salesperson_name).filter(Boolean))].sort();
                spEl.innerHTML = '<option value="">All Salespersons</option>' + sps.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
            }

            applyClientFilters();
        } catch (err) {
            console.error('[DealerSalesRecord] loadDailyRecords error:', err);
            if (tbody) tbody.innerHTML = '<tr><td colspan="11" class="tor-loading" style="color:#ef4444;">Failed to load records</td></tr>';
        }
    }

    window.filterChanged = () => loadDailyRecords();

    window.clearFilters = () => {
        if (document.getElementById('flt_date')) document.getElementById('flt_date').value = fmtLocalDate(new Date());
        if (document.getElementById('flt_dealer')) document.getElementById('flt_dealer').value = '';
        if (document.getElementById('flt_salesperson')) document.getElementById('flt_salesperson').value = '';
        if (document.getElementById('flt_product')) document.getElementById('flt_product').value = '';
        if (document.getElementById('globalSearch')) document.getElementById('globalSearch').value = '';
        loadDailyRecords();
    };

    window.applyClientFilters = () => {
        const prodFilter = (document.getElementById('flt_product')?.value || '').toLowerCase();
        const q = (document.getElementById('globalSearch')?.value || '').trim().toLowerCase();

        filteredRecords = allRecords.filter(r => {
            if (prodFilter && (r.product_name || '').toLowerCase() !== prodFilter) return false;
            if (q) {
                const hay = `${r.dealer_name} ${r.dealer_city} ${r.product_name} ${r.salesperson_name} ${r.order_id}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        currentPage = 1;
        renderDailyTable();
    };

    window.changeRecordsPageSize = (val) => {
        pageSize = Math.max(1, Number(val) || 25);
        currentPage = 1;
        renderDailyTable();
    };

    window.goToRecordsPage = (p) => {
        const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
        currentPage = Math.min(Math.max(1, p), totalPages);
        renderDailyTable();
    };

    function statusBadge(status) {
        const s = (status || 'pending').toLowerCase();
        let bg = '#f1f5f9', col = '#475569';
        if (s === 'delivered' || s === 'completed') { bg = '#dcfce7'; col = '#166534'; }
        else if (s === 'shipped' || s === 'dispatched') { bg = '#dbeafe'; col = '#1e40af'; }
        else if (s === 'confirmed' || s === 'processing') { bg = '#fef3c7'; col = '#92400e'; }
        return `<span class="tor-status-pill" style="background:${bg};color:${col};">${esc(status || 'pending')}</span>`;
    }

    function renderDailyTable() {
        const tbody = document.getElementById('recordsTableBody');
        const dealerSet = new Set();
        let totalQty = 0;
        let totalAmt = 0;

        filteredRecords.forEach(r => {
            if (r.dealer_id || r.dealer_name) dealerSet.add(r.dealer_id || r.dealer_name);
            totalQty += Number(r.quantity) || 0;
            totalAmt += Number(r.final_amount) || 0;
        });

        document.getElementById('stat_count').textContent = filteredRecords.length.toLocaleString('en-IN');
        document.getElementById('stat_dealers').textContent = dealerSet.size.toLocaleString('en-IN');
        document.getElementById('stat_qty').textContent = totalQty.toLocaleString('en-IN');
        document.getElementById('stat_amount').textContent = fmtINR(totalAmt);
        document.getElementById('stat_monthly_target').textContent = fmtINR(monthlyTarget);
        const rem = Math.max(0, monthlyTarget - totalAmt);
        document.getElementById('stat_remaining_target').textContent = fmtINR(rem);

        if (!filteredRecords.length) {
            tbody.innerHTML = '<tr><td colspan="11" class="tor-loading">No dealer sales order records found for the selected filters.</td></tr>';
            document.getElementById('dailyDealerBreakdownSection').style.display = 'none';
            renderPaginationBar(0);
            return;
        }

        const totalEntries = filteredRecords.length;
        const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
        if (currentPage > totalPages) currentPage = totalPages;
        const startIdx = (currentPage - 1) * pageSize;
        const pageSlice = filteredRecords.slice(startIdx, startIdx + pageSize);

        tbody.innerHTML = pageSlice.map((r, idx) => `
            <tr>
                <td>${startIdx + idx + 1}</td>
                <td style="white-space:nowrap;">${esc(r.order_date)}</td>
                <td style="font-weight:700;color:var(--tor-primary);">#${esc(r.order_id)}</td>
                <td style="font-weight:700;">${esc(r.dealer_name)}</td>
                <td>${esc(r.dealer_city || '—')}</td>
                <td>${esc(r.salesperson_name || '—')}</td>
                <td><span class="tor-prod-pill">${esc(r.product_name)}</span></td>
                <td>${fmtINR(r.unit_price)}</td>
                <td style="font-weight:700;">${Number(r.quantity) || 0}</td>
                <td style="font-weight:700;color:#059669;">${fmtINR(r.final_amount)}</td>
                <td>${statusBadge(r.order_status)}</td>
            </tr>
        `).join('');

        renderPaginationBar(totalEntries);
        renderDealerBreakdown(filteredRecords, 'dailyDealerBody', 'dailyDealerBreakdownSection');
    }

    function renderPaginationBar(totalEntries) {
        const showEl = document.getElementById('recordsShowingText');
        const btnsEl = document.getElementById('recordsPageBtns');
        if (!showEl || !btnsEl) return;

        if (!totalEntries) {
            showEl.textContent = 'Showing 0 to 0 of 0 entries';
            btnsEl.innerHTML = '';
            return;
        }

        const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
        const from = (currentPage - 1) * pageSize + 1;
        const to = Math.min(totalEntries, currentPage * pageSize);
        showEl.textContent = `Showing ${from} to ${to} of ${totalEntries} entries`;

        const btnStyle = (active, disabled) =>
            `min-width:28px; height:28px; padding:0 0.45rem; border:1px solid ${active ? 'var(--tor-primary)' : '#cbd5e1'}; background:${active ? 'var(--tor-primary)' : '#fff'}; color:${active ? '#fff' : (disabled ? '#cbd5e1' : '#334155')}; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:${disabled ? 'default' : 'pointer'};`;

        let html = `<button type="button" ${currentPage === 1 ? 'disabled' : ''} onclick="goToRecordsPage(${currentPage - 1})" style="${btnStyle(false, currentPage === 1)}">&lsaquo;</button>`;

        const pages = [];
        if (totalPages <= 7) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            pages.push(1);
            if (currentPage > 3) pages.push('...');
            for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i++) pages.push(i);
            if (currentPage < totalPages - 2) pages.push('...');
            pages.push(totalPages);
        }

        pages.forEach(p => {
            if (p === '...') {
                html += `<span style="padding:0 0.25rem; color:#94a3b8;">...</span>`;
            } else {
                html += `<button type="button" onclick="goToRecordsPage(${p})" style="${btnStyle(p === currentPage, false)}">${p}</button>`;
            }
        });

        html += `<button type="button" ${currentPage === totalPages ? 'disabled' : ''} onclick="goToRecordsPage(${currentPage + 1})" style="${btnStyle(false, currentPage === totalPages)}">&rsaquo;</button>`;
        btnsEl.innerHTML = html;
    }

    function renderDealerBreakdown(records, bodyId, sectionId) {
        const map = new Map();
        records.forEach(r => {
            const key = r.dealer_id || r.dealer_name;
            if (!map.has(key)) {
                map.set(key, {
                    dealer_name: r.dealer_name,
                    dealer_city: r.dealer_city || '—',
                    products: new Map(),
                    items: 0,
                    qty: 0,
                    amount: 0
                });
            }
            const d = map.get(key);
            const pName = r.product_name || 'Product';
            d.products.set(pName, (d.products.get(pName) || 0) + (Number(r.quantity) || 0));
            d.items += 1;
            d.qty += Number(r.quantity) || 0;
            d.amount += Number(r.final_amount) || 0;
        });

        const rows = [...map.values()].sort((a, b) => b.amount - a.amount);
        const sec = document.getElementById(sectionId);
        const body = document.getElementById(bodyId);
        if (!rows.length) {
            if (sec) sec.style.display = 'none';
            return;
        }
        if (sec) sec.style.display = 'block';
        body.innerHTML = rows.map((d, i) => {
            const pills = [...d.products.entries()].map(([p, q]) => `<span class="tor-prod-pill">${esc(p)} <strong>× ${q}</strong></span>`).join('');
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td style="font-weight:700;">${esc(d.dealer_name)}</td>
                    <td>${esc(d.dealer_city)}</td>
                    <td>${pills}</td>
                    <td>${d.items}</td>
                    <td style="font-weight:700;">${d.qty.toLocaleString('en-IN')}</td>
                    <td style="font-weight:700;color:#059669;">${fmtINR(d.amount)}</td>
                </tr>
            `;
        }).join('');
    }

    function renderProductBreakdown(records, bodyId, footQtyId, footAmtId) {
        const map = new Map();
        records.forEach(r => {
            const pName = r.product_name || 'Product';
            if (!map.has(pName)) map.set(pName, { name: pName, dealers: new Set(), qty: 0, amount: 0 });
            const p = map.get(pName);
            if (r.dealer_id || r.dealer_name) p.dealers.add(r.dealer_id || r.dealer_name);
            p.qty += Number(r.quantity) || 0;
            p.amount += Number(r.final_amount) || 0;
        });

        const rows = [...map.values()].sort((a, b) => b.amount - a.amount);
        let totQty = 0, totAmt = 0;
        const body = document.getElementById(bodyId);
        if (!rows.length) {
            body.innerHTML = '<tr><td colspan="5" class="tor-loading">No product sales found for this period.</td></tr>';
        } else {
            body.innerHTML = rows.map((p, i) => {
                totQty += p.qty;
                totAmt += p.amount;
                return `
                    <tr>
                        <td>${i + 1}</td>
                        <td style="font-weight:700;">${esc(p.name)}</td>
                        <td>${p.dealers.size}</td>
                        <td style="font-weight:700;">${p.qty.toLocaleString('en-IN')}</td>
                        <td style="font-weight:700;color:#059669;">${fmtINR(p.amount)}</td>
                    </tr>
                `;
            }).join('');
        }
        document.getElementById(footQtyId).textContent = totQty.toLocaleString('en-IN');
        document.getElementById(footAmtId).textContent = fmtINR(totAmt);
        return { totQty, totAmt, productCount: rows.length };
    }

    window.loadSummary = async () => {
        const token = localStorage.getItem('token');
        const dealerId = document.getElementById('sum_dealer')?.value || '';
        const month = document.getElementById('sum_month')?.value || '';
        const year = document.getElementById('sum_year')?.value || '';
        const params = new URLSearchParams();
        if (dealerId) params.append('dealer_id', dealerId);
        if (month) params.append('month', month);
        if (year) params.append('year', year);

        const res = await fetch(`${window.API_URL}/dealers/sales-order-records?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        const recs = data.records || [];
        const dealerCount = new Set(recs.map(r => r.dealer_id || r.dealer_name)).size;
        const { totQty, totAmt, productCount } = renderProductBreakdown(recs, 'summaryProductBody', 'sum_foot_qty', 'sum_foot_amount');

        document.getElementById('sum_stat_qty').textContent = totQty.toLocaleString('en-IN');
        document.getElementById('sum_stat_amount').textContent = fmtINR(totAmt);
        document.getElementById('sum_stat_dealers').textContent = dealerCount.toLocaleString('en-IN');
        document.getElementById('sum_stat_products').textContent = productCount.toLocaleString('en-IN');
        renderDealerBreakdown(recs, 'summaryDealerBody', 'summaryDealerSection');
    };

    window.loadWeeklySummary = async () => {
        const token = localStorage.getItem('token');
        const dealerId = document.getElementById('wk_dealer')?.value || '';
        const params = new URLSearchParams();
        if (wkStartStr && wkEndStr) { params.append('start_date', wkStartStr); params.append('end_date', wkEndStr); }
        if (dealerId) params.append('dealer_id', dealerId);

        const res = await fetch(`${window.API_URL}/dealers/sales-order-records?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        const recs = data.records || [];
        const dealerCount = new Set(recs.map(r => r.dealer_id || r.dealer_name)).size;
        const { totQty, totAmt, productCount } = renderProductBreakdown(recs, 'weeklyProductBody', 'wk_foot_qty', 'wk_foot_amount');

        document.getElementById('wk_stat_qty').textContent = totQty.toLocaleString('en-IN');
        document.getElementById('wk_stat_amount').textContent = fmtINR(totAmt);
        document.getElementById('wk_stat_dealers').textContent = dealerCount.toLocaleString('en-IN');
        document.getElementById('wk_stat_products').textContent = productCount.toLocaleString('en-IN');
        renderDealerBreakdown(recs, 'weeklyDealerBody', 'weeklyDealerSection');
    };

    window.switchTab = (tab) => {
        ['records', 'summary', 'weekly'].forEach(t => {
            document.getElementById(`panel-${t}`).style.display = t === tab ? 'block' : 'none';
            document.getElementById(`tab-${t}`).classList.toggle('active', t === tab);
        });
        if (tab === 'summary') loadSummary();
        else if (tab === 'weekly') loadWeeklySummary();
    };

    window.editMonthlyTarget = () => {
        const val = prompt('Enter Monthly Dealer Sales Target (₹):', String(monthlyTarget));
        if (val !== null && !isNaN(Number(val)) && Number(val) >= 0) {
            monthlyTarget = Number(val);
            localStorage.setItem('dealer_sales_monthly_target', String(monthlyTarget));
            renderDailyTable();
        }
    };

    // Modal logic
    window.openAddModal = () => {
        selectedProducts.clear();
        renderModalProducts();
        renderOrderLines();
        document.getElementById('addRecordModal').style.display = 'flex';
    };

    window.closeAddModal = () => {
        document.getElementById('addRecordModal').style.display = 'none';
    };

    function getProductPriceForMode(p) {
        if (productPriceMode === 'b2b') {
            return Number(p.dealer_price || p.selling_price || p.price || 0);
        }
        return Number(p.selling_price || p.price || p.dealer_price || 0);
    }

    window.setProductPriceMode = (mode) => {
        productPriceMode = mode === 'b2c' ? 'b2c' : 'b2b';
        const btnB2B = document.getElementById('btnModeB2B');
        const btnB2C = document.getElementById('btnModeB2C');
        if (btnB2B) {
            btnB2B.style.background = productPriceMode === 'b2b' ? 'var(--tor-primary)' : 'transparent';
            btnB2B.style.color = productPriceMode === 'b2b' ? '#fff' : '#64748b';
        }
        if (btnB2C) {
            btnB2C.style.background = productPriceMode === 'b2c' ? 'var(--tor-primary)' : 'transparent';
            btnB2C.style.color = productPriceMode === 'b2c' ? '#fff' : '#64748b';
        }
        selectedProducts.forEach((item, pid) => {
            const prod = allProducts.find(p => p.product_id === pid);
            if (prod) item.price = getProductPriceForMode(prod);
        });
        renderModalProducts();
        renderOrderLines();
    };

    window.renderModalProducts = () => {
        const q = (document.getElementById('mdl_prod_search')?.value || '').trim().toLowerCase();
        const grid = document.getElementById('mdl_prod_grid');
        if (!grid) return;
        const list = allProducts.filter(p => !q || (p.name || '').toLowerCase().includes(q));
        grid.innerHTML = list.map(p => {
            const isSel = selectedProducts.has(p.product_id);
            const unitPrice = getProductPriceForMode(p);
            return `
                <div class="prod-card ${isSel ? 'selected' : ''}" onclick="toggleModalProduct(${p.product_id})">
                    <div class="prod-card-name">${esc(p.name)}</div>
                    <div class="prod-card-price">${fmtINR(unitPrice)} <span style="font-size:0.65rem;color:#94a3b8;">(${productPriceMode.toUpperCase()})</span></div>
                </div>
            `;
        }).join('');
    };

    window.toggleModalProduct = (productId) => {
        if (selectedProducts.has(productId)) {
            selectedProducts.delete(productId);
        } else {
            const prod = allProducts.find(p => p.product_id === productId);
            if (!prod) return;
            const unit = getProductPriceForMode(prod);
            selectedProducts.set(productId, { product_id: productId, name: prod.name, price: unit, quantity: 1 });
        }
        renderModalProducts();
        renderOrderLines();
    };

    window.updateLineVal = (productId, field, val) => {
        const item = selectedProducts.get(productId);
        if (!item) return;
        item[field] = Math.max(field === 'quantity' ? 1 : 0, Number(val) || 0);
        renderOrderLines();
    };

    function renderOrderLines() {
        const wrap = document.getElementById('mdl_order_lines');
        const totEl = document.getElementById('mdl_grand_total');
        if (!selectedProducts.size) {
            wrap.innerHTML = '<div style="text-align:center;padding:1rem;color:#94a3b8;border:1px dashed #cbd5e1;border-radius:10px;">Click products above to add them to this dealer order</div>';
            totEl.textContent = fmtINR(0);
            return;
        }
        let grand = 0;
        wrap.innerHTML = [...selectedProducts.values()].map(item => {
            const sub = item.price * item.quantity;
            grand += sub;
            return `
                <div class="order-line">
                    <div style="font-weight:700;font-size:0.82rem;">${esc(item.name)}</div>
                    <input type="number" min="0" value="${item.price}" onchange="updateLineVal(${item.product_id}, 'price', this.value)" title="Unit Price">
                    <input type="number" min="1" value="${item.quantity}" onchange="updateLineVal(${item.product_id}, 'quantity', this.value)" title="Quantity">
                    <div style="text-align:right;font-weight:700;color:#059669;">${fmtINR(sub)}</div>
                    <button type="button" onclick="toggleModalProduct(${item.product_id})" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:1rem;">&times;</button>
                </div>
            `;
        }).join('');
        totEl.textContent = fmtINR(grand);
    }

    window.saveDealerOrderRecord = async () => {
        const dealerId = document.getElementById('mdl_dealer')?.value;
        if (!dealerId) return alert('Please select a dealer.');
        if (!selectedProducts.size) return alert('Please select at least one product.');

        const items = [...selectedProducts.values()].map(i => ({
            product_id: i.product_id,
            quantity: i.quantity,
            price: i.price,
            total_price: i.price * i.quantity
        }));
        const totalAmount = items.reduce((s, i) => s + i.total_price, 0);
        const advanceAmount = Number(document.getElementById('mdl_advance')?.value || 0);

        const btn = document.getElementById('btnSaveDealerRecord');
        btn.disabled = true;
        try {
            const res = await fetch(`${window.API_URL}/dealers/${dealerId}/orders`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    items,
                    total_amount: totalAmount,
                    advance_amount: advanceAmount,
                    delivery_type: 'Self',
                    payment_method: 'Cash'
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Failed to save dealer order');
            closeAddModal();
            await loadDailyRecords();
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false;
        }
    };

    window.exportDealerRecordsExcel = () => {
        if (!filteredRecords.length) return alert('No records to export.');
        const rows = filteredRecords.map((r, i) => ({
            '#': i + 1,
            Date: r.order_date,
            'Order ID': r.order_id,
            Dealer: r.dealer_name,
            City: r.dealer_city,
            Salesperson: r.salesperson_name,
            Product: r.product_name,
            'Unit Price': Number(r.unit_price) || 0,
            Qty: Number(r.quantity) || 0,
            'Final Amount': Number(r.final_amount) || 0,
            Status: r.order_status
        }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Dealer Sales Record');
        XLSX.writeFile(wb, `Dealer_Sales_Order_Record_${fmtLocalDate(new Date())}.xlsx`);
    };

    initControls();
    loadMeta();
    loadDailyRecords();
});
