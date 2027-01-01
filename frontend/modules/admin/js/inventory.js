// ============================================================
// inventory.js — Admin Products & Inventory Logic
// Handles: Tab switching, Products, Categories, Stock, Logs
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    if (typeof window.requireAuth === 'function' && !window.requireAuth(['admin'])) return;

    const state = {
        activeTab: 'products',
        products: [],
        categories: [],
        productSets: [],
        inventory: [],
        logs: [],
        zohoItems: [],
        filters: {
            search: '',
            category: 'all',
            status: 'all'
        }
    };

    // UI Elements
    const contentArea = document.getElementById('inventoryContent');
    const tabs = document.querySelectorAll('.inv-tab');
    const refreshBtn = document.getElementById('refreshDataBtn');
    const addProductBtn = document.getElementById('addProductBtn');
    const globalSearchInput = document.getElementById('globalSearch');

    // Tab Switching
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            state.activeTab = tab.getAttribute('data-tab');
            renderActiveTab();
        });
    });

    // Filters
    const filterCategory = document.getElementById('filterCategory');
    const filterStatus = document.getElementById('filterStatus');

    filterCategory.addEventListener('change', (e) => {
        state.filters.category = e.target.value;
        if (state.activeTab === 'products') renderProducts();
        if (state.activeTab === 'stock') renderStock();
    });

    filterStatus.addEventListener('change', (e) => {
        state.filters.status = e.target.value;
        if (state.activeTab === 'products') renderProducts();
        if (state.activeTab === 'stock') renderStock();
    });

    // Refresh Logic
    const refreshAll = async () => {
        await Promise.all([
            fetchProducts(),
            fetchCategories(),
            fetchProductSets(),
            fetchInventory(),
            fetchLogs(),
            fetchZohoItems(),
            checkLowStock()
        ]);
        populateCategoryFilter();
        renderActiveTab();
    };
    refreshBtn.addEventListener('click', refreshAll);

    function populateCategoryFilter() {
        if (!filterCategory) return;
        const flat = flattenCategories(state.categories);
        const options = flat.map(c => `<option value="${c.category_id}">${c.name}</option>`).join('');
        filterCategory.innerHTML = '<option value="all">All Categories</option>' + options;
    }

    // Global Search
    globalSearchInput.addEventListener('input', (e) => {
        state.filters.search = e.target.value.toLowerCase();
        if (state.activeTab === 'products') renderProducts();
        if (state.activeTab === 'stock') renderStock();
    });

    // Initial Load
    await refreshAll();

    // ─── API Fetchers ───────────────────────────────────────────
    
    async function fetchZohoItems() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/products/zoho-items`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                state.zohoItems = data.items || [];
            }
        } catch (e) { console.error('Error fetching Zoho items:', e); }
    }

    async function fetchProducts() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/products`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            state.products = await res.json();
        } catch (e) { console.error('Error fetching products:', e); }
    }

    async function fetchCategories() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/categories/hierarchy`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            state.categories = await res.json();
        } catch (e) { console.error('Error fetching categories:', e); }
    }

    async function fetchProductSets() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/product-sets`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            state.productSets = await res.json();
        } catch (e) { console.error('Error fetching product sets:', e); }
    }

    async function fetchInventory() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/inventory`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            state.inventory = await res.json();
        } catch (e) { console.error('Error fetching inventory:', e); }
    }

    async function fetchLogs() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/inventory/logs`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            state.logs = await res.json();
        } catch (e) { console.error('Error fetching logs:', e); }
    }

    async function checkLowStock() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/inventory/low-stock`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const alerts = await res.json();
            const badge = document.getElementById('lowStockWarning');
            if (badge) {
                if (alerts.length > 0) {
                    badge.classList.remove('hidden');
                    badge.onclick = () => {
                        tabs.forEach(t => t.classList.remove('active'));
                        document.querySelector('[data-tab="stock"]').classList.add('active');
                        state.activeTab = 'stock';
                        renderActiveTab();
                    };
                } else {
                    badge.classList.add('hidden');
                }
            }
        } catch (e) { console.error('Error checking low stock:', e); }
    }

    // ─── Renderers ─────────────────────────────────────────────
    function renderActiveTab() {
        contentArea.innerHTML = '';
        switch (state.activeTab) {
            case 'products': renderProducts(); break;
            case 'categories': renderCategories(); break;
            case 'fullsets': renderFullSets(); break;
            case 'stock': renderStock(); break;
            case 'logs': renderLogs(); break;
            case 'raw-materials': renderRawMaterials(); break;
        }
    }

    function renderProducts() {
        const filtered = state.products.filter(p => {
            const matchesSearch = p.name.toLowerCase().includes(state.filters.search) ||
                (p.sku && p.sku.toLowerCase().includes(state.filters.search));

            const matchesCat = state.filters.category === 'all' || p.category_id == state.filters.category;

            let matchesStatus = true;
            if (state.filters.status !== 'all') {
                const stockStatus = p.current_stock > p.min_stock_alert ? 'in' : (p.current_stock > 0 ? 'low' : 'out');
                matchesStatus = stockStatus === state.filters.status;
            }

            return matchesSearch && matchesCat && matchesStatus;
        });

        if (filtered.length === 0) {
            contentArea.innerHTML = `<div style="padding:4rem;text-align:center;color:#94a3b8;">No products found matching your search.</div>`;
            return;
        }

        const grid = document.createElement('div');
        grid.className = 'product-grid';
        grid.innerHTML = filtered.map(p => {
            const stockStatus = p.current_stock > p.min_stock_alert ? 'stock-in' : (p.current_stock > 0 ? 'stock-low' : 'stock-out');
            const stockLabel = p.current_stock > p.min_stock_alert ? 'In Stock' : (p.current_stock > 0 ? 'Low Stock' : 'Out of Stock');

            return `
                <div class="product-card premium-card">
                    <div class="product-img"><i class="fas fa-box"></i></div>
                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <div>
                            <span style="font-size:0.65rem; font-weight:700; color:#94a3b8; text-transform:uppercase;">${p.category_name || 'No Category'}</span>
                            <h3 style="font-size:1rem; font-weight:700; margin:0.25rem 0;">${p.name}</h3>
                            <div style="display:flex; align-items:center; gap:6px; margin-top:-2px; width:100%;">
                                <p style="font-size:0.75rem; color:#64748b; margin:0;">#${p.sku || 'No SKU'}</p>
                                ${p.zoho_item_id ? '<span style="font-size:0.65rem; background:#dcfce7; color:#166534; padding:1px 6px; border-radius:4px; font-weight:700;">Zoho Linked</span>' : '<span style="font-size:0.65rem; background:#fee2e2; color:#991b1b; padding:1px 6px; border-radius:4px; font-weight:700;">No Zoho</span>'}
                                <span style="margin-left:auto; font-size:0.72rem; font-weight:700; color:${(p.current_stock ?? 0) > 0 ? '#0f172a' : '#dc2626'}; background:#f1f5f9; padding:2px 8px; border-radius:6px;">Stock: ${p.current_stock ?? 0}</span>
                            </div>
                        </div>
                        <span class="stock-badge ${stockStatus}">${stockLabel}</span>
                    </div>
                    <div style="margin-top:0.5rem; display:flex; justify-content:space-between; align-items:flex-end;">
                        <div>
                            <p style="font-size:0.7rem; color:#94a3b8; font-weight:600; text-transform:uppercase;">Selling Price</p>
                            <p style="font-size:1.1rem; font-weight:800; color:var(--primary-color);">₹${p.selling_price}</p>
                        </div>
                        <div style="display:flex; gap:0.5rem;">
                            <button onclick="editProduct(${p.product_id})" class="btn-action" title="Edit"><i class="fas fa-edit"></i></button>
                            <button onclick="deleteProduct(${p.product_id})" class="btn-action" title="Delete" style="color:#ef4444;"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        contentArea.appendChild(grid);
    }

    function renderCategories() {
        const container = document.createElement('div');
        container.className = 'inv-table-container premium-card';

        const renderLevel = (cats, level = 0) => {
            return cats.map(c => `
                <div class="cat-tree-item" style="padding-left: ${level * 2}rem;">
                    <div style="display:flex; align-items:center; gap:0.75rem;">
                        <i class="fas fa-chevron-right" style="font-size:0.7rem; color:#cbd5e1; ${c.children.length ? '' : 'opacity:0;'}"></i>
                        <span style="font-weight:600;">${c.name}</span>
                        ${c.description ? `<span style="font-size:0.75rem; color:#94a3b8;">— ${c.description}</span>` : ''}
                    </div>
                    <div style="display:flex; gap:0.5rem;">
                        <button onclick="editCategory(${c.category_id})" class="btn-action"><i class="fas fa-edit"></i></button>
                        <button onclick="deleteCategory(${c.category_id})" class="btn-action" style="color:#ef4444;"><i class="fas fa-trash"></i></button>
                    </div>
                </div>
                ${c.children.length ? renderLevel(c.children, level + 1) : ''}
            `).join('');
        };

        const header = `
            <div style="padding:1.25rem 1.5rem; border-bottom:1px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center; background:#f8fafc;">
                <h3 style="font-size:1rem; font-weight:700;">Category Hierarchy</h3>
                <button class="btn" onclick="openAddCategoryModal()" style="height:32px; font-size:0.75rem; background:var(--primary-color); color:white; padding:0 1rem;">
                    <i class="fas fa-plus"></i> New Category
                </button>
            </div>
        `;

        container.innerHTML = header + (state.categories.length ? renderLevel(state.categories) : '<div style="padding:2rem;text-align:center;color:#94a3b8;">No categories defined.</div>');
        contentArea.appendChild(container);
    }

    function renderStock() {
        const filtered = state.inventory.filter(i => {
            return i.name.toLowerCase().includes(state.filters.search) ||
                i.sku.toLowerCase().includes(state.filters.search);
        });

        const tableHTML = `
            <div class="inv-table-container premium-card">
                <table class="inv-table">
                    <thead>
                        <tr>
                            <th>Product Details</th>
                            <th>Current Stock</th>
                            <th>Reserved</th>
                            <th>Available</th>
                            <th>Safety Margin</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map(i => {
            const isLow = i.current_stock < i.min_stock_alert;
            return `
                                <tr>
                                    <td>
                                        <div style="font-weight:700; color:#1e293b;">${i.name}</div>
                                        <div style="font-size:0.7rem; color:#64748b;">SKU: ${i.sku}</div>
                                    </td>
                                    <td style="font-weight:600; ${isLow ? 'color:#ef4444;' : ''}">
                                        ${i.current_stock}
                                        ${isLow ? '<i class="fas fa-triangle-exclamation" style="margin-left:4px;"></i>' : ''}
                                    </td>
                                    <td style="color:#94a3b8;">${i.reserved_stock}</td>
                                    <td style="font-weight:700; color:var(--primary-color);">${i.available_stock}</td>
                                    <td>${i.min_stock_alert}</td>
                                    <td>
                                        <button class="btn" onclick="openStockAdjustmentModal(${i.product_id}, '${i.name}')" 
                                                style="height:32px; font-size:0.75rem; border:1px solid #e2e8f0; background:white; font-weight:600;">
                                            Adjust Stock
                                        </button>
                                    </td>
                                </tr>
                            `;
        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
        contentArea.innerHTML = tableHTML;
    }

    async function loadRawMaterials() {
        try {
            const res = await fetch(`${window.API_URL}/inventory/raw-materials`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                state.rawMaterials = data.materials || [];
                state.rawMaterialLogs = data.logs || [];
            }
        } catch (e) {
            console.error('Error loading raw materials:', e);
        }
    }

    async function renderRawMaterials() {
        contentArea.innerHTML = '<div class="premium-card" style="padding:2rem;text-align:center;color:#64748b;"><i class="fas fa-spinner fa-spin"></i> Loading raw materials...</div>';
        await loadRawMaterials();

        const q = (state.filters?.search || '').toLowerCase();
        const mats = (state.rawMaterials || []).filter(m =>
            !q || (m.name || '').toLowerCase().includes(q) || (m.sku || '').toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q) || (m.supplier || '').toLowerCase().includes(q)
        );
        const lowCount = mats.filter(m => Number(m.current_stock || 0) <= Number(m.min_stock_alert || 0)).length;
        const totalVal = mats.reduce((s, m) => s + (Number(m.current_stock || 0) * Number(m.unit_cost || 0)), 0);

        const summaryHtml = `
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;margin-bottom:1rem;background:#fff;padding:1rem 1.25rem;border-radius:12px;border:1px solid #e2e8f0;">
                <div style="display:flex;gap:1.5rem;flex-wrap:wrap;align-items:center;">
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Total Materials</span><div style="font-size:1.25rem;font-weight:800;color:#0f172a;">${mats.length}</div></div>
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Low / Out Stock</span><div style="font-size:1.25rem;font-weight:800;color:${lowCount > 0 ? '#dc2626' : '#16a34a'};">${lowCount}</div></div>
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Stock Value</span><div style="font-size:1.25rem;font-weight:800;color:#059669;">₹${totalVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
                </div>
                <button type="button" id="btnAddRawMaterial" class="btn btn-primary" style="background:#10b981;border:none;padding:0.55rem 1.15rem;border-radius:8px;color:#fff;font-weight:700;cursor:pointer;">
                    <i class="fas fa-plus"></i> Add Raw Material
                </button>
            </div>
        `;

        const tableHtml = `
            <div class="inv-table-container premium-card" style="margin-bottom:1.25rem;">
                <table class="inv-table">
                    <thead>
                        <tr>
                            <th>Material</th>
                            <th>Category / Supplier</th>
                            <th>Current Stock</th>
                            <th>Status</th>
                            <th>Unit Cost</th>
                            <th>Total Value</th>
                            <th style="text-align:right;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${mats.length ? mats.map(m => {
                            const stk = Number(m.current_stock || 0);
                            const alertLvl = Number(m.min_stock_alert || 0);
                            const cost = Number(m.unit_cost || 0);
                            const badge = stk <= 0
                                ? '<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">Out of Stock</span>'
                                : (stk <= alertLvl
                                    ? '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">Low Stock</span>'
                                    : '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">In Stock</span>');
                            const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
                            const imgSrc = m.image_url ? (m.image_url.startsWith('http') ? m.image_url : base + m.image_url) : null;
                            const thumbHtml = imgSrc
                                ? `<img src="${imgSrc}" alt="${m.name}" style="width:38px;height:38px;border-radius:8px;object-fit:cover;border:1px solid #e2e8f0;flex-shrink:0;" onerror="this.style.display='none';">`
                                : `<div style="width:38px;height:38px;border-radius:8px;background:#f1f5f9;color:#94a3b8;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i class="fas fa-cubes"></i></div>`;
                            return `
                                <tr>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:0.65rem;">
                                            ${thumbHtml}
                                            <div>
                                                <div style="font-weight:700;color:#0f172a;">${m.name}</div>
                                                <div style="font-size:0.72rem;color:#64748b;">${m.sku ? 'SKU: ' + m.sku : 'No SKU'} &bull; Alert &le; ${alertLvl} ${m.unit || 'pcs'}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div style="font-weight:600;color:#334155;">${m.category || 'General'}</div>
                                        <div style="font-size:0.72rem;color:#64748b;">${m.supplier || '-'}</div>
                                    </td>
                                    <td style="font-weight:800;color:#0f172a;">${stk} <span style="font-weight:600;color:#64748b;font-size:0.75rem;">${m.unit || 'pcs'}</span></td>
                                    <td>${badge}</td>
                                    <td>₹${cost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                                    <td style="font-weight:700;color:#059669;">₹${(stk * cost).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                                    <td style="text-align:right;white-space:nowrap;">
                                        <button type="button" onclick="window.openRawMaterialAdjust(${m.id}, 'in')" style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;font-size:0.74rem;font-weight:700;cursor:pointer;margin-right:4px;">+ In</button>
                                        <button type="button" onclick="window.openRawMaterialAdjust(${m.id}, 'out')" style="background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;padding:3px 8px;border-radius:6px;font-size:0.74rem;font-weight:700;cursor:pointer;margin-right:6px;">- Out</button>
                                        <button type="button" onclick="window.openRawMaterialModal(${m.id})" title="Edit" style="background:none;border:none;color:#2563eb;cursor:pointer;padding:4px;"><i class="fas fa-edit"></i></button>
                                        <button type="button" onclick="window.deleteRawMaterial(${m.id})" title="Delete" style="background:none;border:none;color:#dc2626;cursor:pointer;padding:4px;"><i class="fas fa-trash"></i></button>
                                    </td>
                                </tr>
                            `;
                        }).join('') : '<tr><td colspan="7" style="text-align:center;padding:2.5rem;color:#64748b;">No raw materials yet. Click <strong>+ Add Raw Material</strong> to add one.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;

        const logs = state.rawMaterialLogs || [];
        const logsHtml = `
            <div class="inv-table-container premium-card">
                <div style="padding:0.9rem 1.25rem;border-bottom:1px solid #f1f5f9;font-weight:700;color:#1e293b;font-size:0.9rem;">Raw Material Movement Logs</div>
                <table class="inv-table">
                    <thead>
                        <tr><th>Date &amp; Time</th><th>Material</th><th>Type</th><th>Quantity</th><th>Note</th><th>By</th></tr>
                    </thead>
                    <tbody>
                        ${logs.length ? logs.slice(0, 50).map(l => `
                            <tr>
                                <td style="font-size:0.75rem;color:#64748b;">${new Date(l.created_at).toLocaleString()}</td>
                                <td><strong>${l.material_name}</strong></td>
                                <td><span style="text-transform:uppercase;font-size:0.7rem;font-weight:700;color:${l.type === 'in' ? '#16a34a' : '#dc2626'};">${l.type}</span></td>
                                <td style="font-weight:800;color:${Number(l.quantity) >= 0 ? '#16a34a' : '#dc2626'};">${Number(l.quantity) > 0 ? '+' : ''}${l.quantity} ${l.unit || ''}</td>
                                <td style="font-size:0.78rem;color:#475569;">${l.note || '-'}</td>
                                <td><span style="font-size:0.75rem;background:#f1f5f9;padding:2px 8px;border-radius:10px;">${l.user_name || 'System'}</span></td>
                            </tr>
                        `).join('') : '<tr><td colspan="6" style="text-align:center;padding:1.5rem;color:#94a3b8;">No raw material stock movements yet</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;

        contentArea.innerHTML = summaryHtml + tableHtml + logsHtml;
        document.getElementById('btnAddRawMaterial')?.addEventListener('click', () => window.openRawMaterialModal(null));
    }

    window.openRawMaterialModal = function (editId = null) {
        const item = editId ? (state.rawMaterials || []).find(m => Number(m.id) === Number(editId)) : null;
        const content = `
            <form id="rawMaterialForm" style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;padding:0.25rem;">
                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:0.85rem; position:relative;">
                    <label for="rmZohoItemSearch" class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.45rem;">
                        <span>🔗 Link with Zoho Item (Auto-fills Name, SKU &amp; Cost)</span>
                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">Optional</span>
                    </label>
                    <input type="text" id="rmZohoItemSearch" class="form-control-premium" autocomplete="off" placeholder="🔍 Type Zoho item name, SKU, or HSN for live recommendations..." onfocus="window.showZohoRecommendations('rm')" oninput="window.filterZohoItemOptions('rmZohoItemSearch', 'rmZohoItemSelect', 'rmZohoRecommendList', 'rm')" style="background:white; border-color:#86efac; margin-bottom:0.4rem; font-size:0.85rem;">
                    <div id="rmZohoRecommendList" style="display:none; max-height:190px; overflow-y:auto; background:white; border:1.5px solid #86efac; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.12); margin-bottom:0.45rem;"></div>
                    <select id="rmZohoItemSelect" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'rm')" style="background:white; border-color:#86efac; font-weight:600;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        ${(state.zohoItems || []).map(z => `<option value="${z.item_id}" data-name="${(z.name || '').replace(/"/g, '&quot;')}" data-sku="${(z.sku || '').replace(/"/g, '&quot;')}" data-hsn="${(z.hsn_or_sac || '').replace(/"/g, '&quot;')}" data-gst="${z.gst_rate !== undefined ? z.gst_rate : 5}" data-rate="${z.rate || 0}">${z.name} ${z.sku ? '[' + z.sku + ']' : ''} ${z.rate ? '(₹' + z.rate + ')' : ''}</option>`).join('')}
                    </select>
                </div>
                <div style="grid-column:1 / -1;">
                    <label for="rmName" class="premium-label">Material Name *</label>
                    <input type="text" id="rmName" class="form-control-premium" required value="${item ? (item.name || '').replace(/"/g, '&quot;') : ''}" placeholder="e.g. MS Pipe 25mm, Steel Sheet">
                </div>
                <div>
                    <label for="rmSku" class="premium-label">SKU / Code</label>
                    <input type="text" id="rmSku" class="form-control-premium" value="${item?.sku || ''}" placeholder="e.g. RM-001">
                </div>
                <div>
                    <label for="rmCategory" class="premium-label">Category</label>
                    <input type="text" id="rmCategory" class="form-control-premium" value="${item?.category || 'General'}" placeholder="Metal, Hardware, Packaging...">
                </div>
                <div>
                    <label for="rmUnit" class="premium-label">Unit</label>
                    <select id="rmUnit" class="form-control-premium">
                        ${['pcs', 'kg', 'ltr', 'mtr', 'roll', 'box', 'set'].map(u => `<option value="${u}" ${(item?.unit || 'pcs') === u ? 'selected' : ''}>${u}</option>`).join('')}
                    </select>
                </div>
                ${item ? '' : `
                <div>
                    <label for="rmStock" class="premium-label">Opening Stock</label>
                    <input type="number" id="rmStock" step="0.01" min="0" class="form-control-premium" value="0">
                </div>`}
                <div>
                    <label for="rmMinAlert" class="premium-label">Min Stock Alert</label>
                    <input type="number" id="rmMinAlert" step="0.01" min="0" class="form-control-premium" value="${item?.min_stock_alert ?? 10}">
                </div>
                <div>
                    <label for="rmCost" class="premium-label">Unit Cost (₹)</label>
                    <input type="number" id="rmCost" step="0.01" min="0" class="form-control-premium" value="${item?.unit_cost ?? 0}">
                </div>
                <div style="grid-column:1 / -1;">
                    <label for="rmSupplier" class="premium-label">Supplier</label>
                    <input type="text" id="rmSupplier" class="form-control-premium" value="${item?.supplier || ''}" placeholder="Supplier name">
                </div>
                <div style="grid-column:1 / -1;display:flex;align-items:center;gap:1rem;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:0.75rem 1rem;">
                    <div id="rmImagePreviewWrap" style="width:54px;height:54px;border-radius:10px;background:#e2e8f0;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;color:#64748b;">
                        ${item?.image_url ? `<img src="${item.image_url.startsWith('http') ? item.image_url : (window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '')) + item.image_url}" style="width:100%;height:100%;object-fit:cover;">` : '<i class="fas fa-image" style="font-size:1.2rem;"></i>'}
                    </div>
                    <div style="flex:1;">
                        <label for="rmImageInput" class="premium-label" style="margin-bottom:0.25rem;display:block;">Raw Material Image (Stored in R2 / rawmaterial)</label>
                        <input type="file" id="rmImageInput" accept="image/*" style="font-size:0.8rem;width:100%;">
                    </div>
                </div>
                <div style="grid-column:1 / -1;display:flex;justify-content:flex-end;gap:0.75rem;margin-top:0.5rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary" style="background:#10b981;border:none;color:#fff;padding:0.55rem 1.25rem;">${item ? 'Update Material' : 'Save Material'}</button>
                </div>
            </form>
        `;
        window.showModal({ title: item ? 'Edit Raw Material' : 'Add Raw Material', content, hideFooter: true });
        document.getElementById('rmImageInput')?.addEventListener('change', (ev) => {
            const f = ev.target.files?.[0];
            const wrap = document.getElementById('rmImagePreviewWrap');
            if (f && wrap) {
                const u = URL.createObjectURL(f);
                wrap.innerHTML = `<img src="${u}" style="width:100%;height:100%;object-fit:cover;">`;
            }
        });
        document.getElementById('rawMaterialForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData();
            fd.append('name', document.getElementById('rmName').value.trim());
            fd.append('sku', document.getElementById('rmSku').value.trim());
            fd.append('category', document.getElementById('rmCategory').value.trim());
            fd.append('unit', document.getElementById('rmUnit').value);
            fd.append('min_stock_alert', String(Number(document.getElementById('rmMinAlert').value) || 0));
            fd.append('unit_cost', String(Number(document.getElementById('rmCost').value) || 0));
            fd.append('supplier', document.getElementById('rmSupplier').value.trim());
            if (!item) fd.append('current_stock', String(Number(document.getElementById('rmStock')?.value) || 0));
            const file = document.getElementById('rmImageInput')?.files?.[0];
            if (file) fd.append('image', file);

            const url = item ? `${window.API_URL}/inventory/raw-materials/${item.id}` : `${window.API_URL}/inventory/raw-materials`;
            const res = await fetch(url, {
                method: item ? 'PUT' : 'POST',
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: fd
            });
            const data = await res.json();
            if (!res.ok || !data.success) return alert(data.message || 'Save failed');
            window.hideModal();
            renderRawMaterials();
        });
    };

    window.openRawMaterialAdjust = function (id, type) {
        const item = (state.rawMaterials || []).find(m => Number(m.id) === Number(id));
        if (!item) return;
        const content = `
            <form id="rmAdjustForm" style="display:flex;flex-direction:column;gap:1rem;padding:0.25rem;">
                <div style="font-weight:700;color:#0f172a;">${item.name} (Current: ${item.current_stock} ${item.unit || 'pcs'})</div>
                <div>
                    <label for="rmAdjQty" class="premium-label">Quantity to ${type === 'in' ? 'Add (+)' : 'Deduct (-)'}</label>
                    <input type="number" id="rmAdjQty" step="0.01" min="0.01" required class="form-control-premium" placeholder="Enter quantity">
                </div>
                <div>
                    <label for="rmAdjNote" class="premium-label">Reason / Note</label>
                    <input type="text" id="rmAdjNote" class="form-control-premium" placeholder="Purchase, Production use, Wastage...">
                </div>
                <div style="display:flex;justify-content:flex-end;gap:0.75rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary" style="background:${type === 'in' ? '#10b981' : '#ea580c'};border:none;color:#fff;padding:0.55rem 1.25rem;">Confirm ${type === 'in' ? 'Stock In' : 'Stock Out'}</button>
                </div>
            </form>
        `;
        window.showModal({ title: type === 'in' ? 'Raw Material Stock In' : 'Raw Material Stock Out', content, hideFooter: true });
        document.getElementById('rmAdjustForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const res = await fetch(`${window.API_URL}/inventory/raw-materials/${id}/adjust`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: JSON.stringify({
                    type,
                    quantity: Number(document.getElementById('rmAdjQty').value),
                    note: document.getElementById('rmAdjNote').value.trim()
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) return alert(data.message || 'Adjustment failed');
            window.hideModal();
            renderRawMaterials();
        });
    };

    window.deleteRawMaterial = async function (id) {
        if (!confirm('Delete this raw material and its movement logs?')) return;
        const res = await fetch(`${window.API_URL}/inventory/raw-materials/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();
        if (!res.ok || !data.success) return alert(data.message || 'Delete failed');
        renderRawMaterials();
    };

    function renderLogs() {
        const tableHTML = `
            <div class="inv-table-container premium-card">
                <table class="inv-table">
                    <thead>
                        <tr>
                            <th>Date & Time</th>
                            <th>Product</th>
                            <th>Action Type</th>
                            <th>Quantity</th>
                            <th>Reference</th>
                            <th>Performed By</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.logs.map(l => {
            const date = new Date(l.created_at).toLocaleString();
            const typeEmoji = l.type === 'in' ? '➕' : (l.type === 'out' ? '➖' : '🔄');
            const qtyClass = l.type === 'in' ? 'color:#16a34a;' : (l.type === 'out' ? 'color:#dc2626;' : '');

            return `
                                <tr>
                                    <td style="font-size:0.75rem; color:#64748b;">${date}</td>
                                    <td>
                                        <div style="font-weight:600;">${l.product_name}</div>
                                        <div style="font-size:0.7rem; color:#94a3b8;">SKU: ${l.sku}</div>
                                    </td>
                                    <td><span style="text-transform:uppercase; font-size:0.7rem; font-weight:700;">${typeEmoji} ${l.type}</span></td>
                                    <td style="font-weight:800; ${qtyClass}">${l.quantity > 0 ? '+' : ''}${l.quantity}</td>
                                    <td style="font-size:0.75rem; color:#64748b;">${l.reference_type || 'Manual'}</td>
                                    <td><span class="user-pill" style="font-size:0.75rem; background:#f1f5f9; padding:2px 8px; border-radius:10px;">${l.user_name || 'System'}</span></td>
                                </tr>
                            `;
        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
        contentArea.innerHTML = tableHTML;
    }

    async function loadRawMaterials() {
        try {
            const res = await fetch(`${window.API_URL}/inventory/raw-materials`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                state.rawMaterials = data.materials || [];
                state.rawMaterialLogs = data.logs || [];
            }
        } catch (e) {
            console.error('Error loading raw materials:', e);
        }
    }

    async function renderRawMaterials() {
        contentArea.innerHTML = '<div class="premium-card" style="padding:2rem;text-align:center;color:#64748b;"><i class="fas fa-spinner fa-spin"></i> Loading raw materials...</div>';
        await loadRawMaterials();

        const q = (state.filters?.search || '').toLowerCase();
        const mats = (state.rawMaterials || []).filter(m =>
            !q || (m.name || '').toLowerCase().includes(q) || (m.sku || '').toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q) || (m.supplier || '').toLowerCase().includes(q)
        );
        const lowCount = mats.filter(m => Number(m.current_stock || 0) <= Number(m.min_stock_alert || 0)).length;
        const totalVal = mats.reduce((s, m) => s + (Number(m.current_stock || 0) * Number(m.unit_cost || 0)), 0);

        const summaryHtml = `
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;margin-bottom:1rem;background:#fff;padding:1rem 1.25rem;border-radius:12px;border:1px solid #e2e8f0;">
                <div style="display:flex;gap:1.5rem;flex-wrap:wrap;align-items:center;">
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Total Materials</span><div style="font-size:1.25rem;font-weight:800;color:#0f172a;">${mats.length}</div></div>
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Low / Out Stock</span><div style="font-size:1.25rem;font-weight:800;color:${lowCount > 0 ? '#dc2626' : '#16a34a'};">${lowCount}</div></div>
                    <div><span style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Stock Value</span><div style="font-size:1.25rem;font-weight:800;color:#059669;">₹${totalVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</div></div>
                </div>
                <button type="button" id="btnAddRawMaterial" class="btn btn-primary" style="background:#10b981;border:none;padding:0.55rem 1.15rem;border-radius:8px;color:#fff;font-weight:700;cursor:pointer;">
                    <i class="fas fa-plus"></i> Add Raw Material
                </button>
            </div>
        `;

        const tableHtml = `
            <div class="inv-table-container premium-card" style="margin-bottom:1.25rem;">
                <table class="inv-table">
                    <thead>
                        <tr>
                            <th>Material</th>
                            <th>Category / Supplier</th>
                            <th>Current Stock</th>
                            <th>Status</th>
                            <th>Unit Cost</th>
                            <th>Total Value</th>
                            <th style="text-align:right;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${mats.length ? mats.map(m => {
                            const stk = Number(m.current_stock || 0);
                            const alertLvl = Number(m.min_stock_alert || 0);
                            const cost = Number(m.unit_cost || 0);
                            const badge = stk <= 0
                                ? '<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">Out of Stock</span>'
                                : (stk <= alertLvl
                                    ? '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">Low Stock</span>'
                                    : '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">In Stock</span>');
                            const base = window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '');
                            const imgSrc = m.image_url ? (m.image_url.startsWith('http') ? m.image_url : base + m.image_url) : null;
                            const thumbHtml = imgSrc
                                ? `<img src="${imgSrc}" alt="${m.name}" style="width:38px;height:38px;border-radius:8px;object-fit:cover;border:1px solid #e2e8f0;flex-shrink:0;" onerror="this.style.display='none';">`
                                : `<div style="width:38px;height:38px;border-radius:8px;background:#f1f5f9;color:#94a3b8;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i class="fas fa-cubes"></i></div>`;
                            return `
                                <tr>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:0.65rem;">
                                            ${thumbHtml}
                                            <div>
                                                <div style="font-weight:700;color:#0f172a;">${m.name}</div>
                                                <div style="font-size:0.72rem;color:#64748b;">${m.sku ? 'SKU: ' + m.sku : 'No SKU'} &bull; Alert &le; ${alertLvl} ${m.unit || 'pcs'}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div style="font-weight:600;color:#334155;">${m.category || 'General'}</div>
                                        <div style="font-size:0.72rem;color:#64748b;">${m.supplier || '-'}</div>
                                    </td>
                                    <td style="font-weight:800;color:#0f172a;">${stk} <span style="font-weight:600;color:#64748b;font-size:0.75rem;">${m.unit || 'pcs'}</span></td>
                                    <td>${badge}</td>
                                    <td>₹${cost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                                    <td style="font-weight:700;color:#059669;">₹${(stk * cost).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                                    <td style="text-align:right;white-space:nowrap;">
                                        <button type="button" onclick="window.openRawMaterialAdjust(${m.id}, 'in')" style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;font-size:0.74rem;font-weight:700;cursor:pointer;margin-right:4px;">+ In</button>
                                        <button type="button" onclick="window.openRawMaterialAdjust(${m.id}, 'out')" style="background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;padding:3px 8px;border-radius:6px;font-size:0.74rem;font-weight:700;cursor:pointer;margin-right:6px;">- Out</button>
                                        <button type="button" onclick="window.openRawMaterialModal(${m.id})" title="Edit" style="background:none;border:none;color:#2563eb;cursor:pointer;padding:4px;"><i class="fas fa-edit"></i></button>
                                        <button type="button" onclick="window.deleteRawMaterial(${m.id})" title="Delete" style="background:none;border:none;color:#dc2626;cursor:pointer;padding:4px;"><i class="fas fa-trash"></i></button>
                                    </td>
                                </tr>
                            `;
                        }).join('') : '<tr><td colspan="7" style="text-align:center;padding:2.5rem;color:#64748b;">No raw materials yet. Click <strong>+ Add Raw Material</strong> to add one.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;

        const logs = state.rawMaterialLogs || [];
        const logsHtml = `
            <div class="inv-table-container premium-card">
                <div style="padding:0.9rem 1.25rem;border-bottom:1px solid #f1f5f9;font-weight:700;color:#1e293b;font-size:0.9rem;">Raw Material Movement Logs</div>
                <table class="inv-table">
                    <thead>
                        <tr><th>Date &amp; Time</th><th>Material</th><th>Type</th><th>Quantity</th><th>Note</th><th>By</th></tr>
                    </thead>
                    <tbody>
                        ${logs.length ? logs.slice(0, 50).map(l => `
                            <tr>
                                <td style="font-size:0.75rem;color:#64748b;">${new Date(l.created_at).toLocaleString()}</td>
                                <td><strong>${l.material_name}</strong></td>
                                <td><span style="text-transform:uppercase;font-size:0.7rem;font-weight:700;color:${l.type === 'in' ? '#16a34a' : '#dc2626'};">${l.type}</span></td>
                                <td style="font-weight:800;color:${Number(l.quantity) >= 0 ? '#16a34a' : '#dc2626'};">${Number(l.quantity) > 0 ? '+' : ''}${l.quantity} ${l.unit || ''}</td>
                                <td style="font-size:0.78rem;color:#475569;">${l.note || '-'}</td>
                                <td><span style="font-size:0.75rem;background:#f1f5f9;padding:2px 8px;border-radius:10px;">${l.user_name || 'System'}</span></td>
                            </tr>
                        `).join('') : '<tr><td colspan="6" style="text-align:center;padding:1.5rem;color:#94a3b8;">No raw material stock movements yet</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;

        contentArea.innerHTML = summaryHtml + tableHtml + logsHtml;
        document.getElementById('btnAddRawMaterial')?.addEventListener('click', () => window.openRawMaterialModal(null));
    }

    window.openRawMaterialModal = function (editId = null) {
        const item = editId ? (state.rawMaterials || []).find(m => Number(m.id) === Number(editId)) : null;
        const content = `
            <form id="rawMaterialForm" style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;padding:0.25rem;">
                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:0.85rem; position:relative;">
                    <label for="rmZohoItemSearch" class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.45rem;">
                        <span>🔗 Link with Zoho Item (Auto-fills Name, SKU &amp; Cost)</span>
                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">Optional</span>
                    </label>
                    <input type="text" id="rmZohoItemSearch" class="form-control-premium" autocomplete="off" placeholder="🔍 Type Zoho item name, SKU, or HSN for live recommendations..." onfocus="window.showZohoRecommendations('rm')" oninput="window.filterZohoItemOptions('rmZohoItemSearch', 'rmZohoItemSelect', 'rmZohoRecommendList', 'rm')" style="background:white; border-color:#86efac; margin-bottom:0.4rem; font-size:0.85rem;">
                    <div id="rmZohoRecommendList" style="display:none; max-height:190px; overflow-y:auto; background:white; border:1.5px solid #86efac; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.12); margin-bottom:0.45rem;"></div>
                    <select id="rmZohoItemSelect" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'rm')" style="background:white; border-color:#86efac; font-weight:600;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        ${(state.zohoItems || []).map(z => `<option value="${z.item_id}" data-name="${(z.name || '').replace(/"/g, '&quot;')}" data-sku="${(z.sku || '').replace(/"/g, '&quot;')}" data-hsn="${(z.hsn_or_sac || '').replace(/"/g, '&quot;')}" data-gst="${z.gst_rate !== undefined ? z.gst_rate : 5}" data-rate="${z.rate || 0}">${z.name} ${z.sku ? '[' + z.sku + ']' : ''} ${z.rate ? '(₹' + z.rate + ')' : ''}</option>`).join('')}
                    </select>
                </div>
                <div style="grid-column:1 / -1;">
                    <label for="rmName" class="premium-label">Material Name *</label>
                    <input type="text" id="rmName" class="form-control-premium" required value="${item ? (item.name || '').replace(/"/g, '&quot;') : ''}" placeholder="e.g. MS Pipe 25mm, Steel Sheet">
                </div>
                <div>
                    <label for="rmSku" class="premium-label">SKU / Code</label>
                    <input type="text" id="rmSku" class="form-control-premium" value="${item?.sku || ''}" placeholder="e.g. RM-001">
                </div>
                <div>
                    <label for="rmCategory" class="premium-label">Category</label>
                    <input type="text" id="rmCategory" class="form-control-premium" value="${item?.category || 'General'}" placeholder="Metal, Hardware, Packaging...">
                </div>
                <div>
                    <label for="rmUnit" class="premium-label">Unit</label>
                    <select id="rmUnit" class="form-control-premium">
                        ${['pcs', 'kg', 'ltr', 'mtr', 'roll', 'box', 'set'].map(u => `<option value="${u}" ${(item?.unit || 'pcs') === u ? 'selected' : ''}>${u}</option>`).join('')}
                    </select>
                </div>
                ${item ? '' : `
                <div>
                    <label for="rmStock" class="premium-label">Opening Stock</label>
                    <input type="number" id="rmStock" step="0.01" min="0" class="form-control-premium" value="0">
                </div>`}
                <div>
                    <label for="rmMinAlert" class="premium-label">Min Stock Alert</label>
                    <input type="number" id="rmMinAlert" step="0.01" min="0" class="form-control-premium" value="${item?.min_stock_alert ?? 10}">
                </div>
                <div>
                    <label for="rmCost" class="premium-label">Unit Cost (₹)</label>
                    <input type="number" id="rmCost" step="0.01" min="0" class="form-control-premium" value="${item?.unit_cost ?? 0}">
                </div>
                <div style="grid-column:1 / -1;">
                    <label for="rmSupplier" class="premium-label">Supplier</label>
                    <input type="text" id="rmSupplier" class="form-control-premium" value="${item?.supplier || ''}" placeholder="Supplier name">
                </div>
                <div style="grid-column:1 / -1;display:flex;align-items:center;gap:1rem;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:0.75rem 1rem;">
                    <div id="rmImagePreviewWrap" style="width:54px;height:54px;border-radius:10px;background:#e2e8f0;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;color:#64748b;">
                        ${item?.image_url ? `<img src="${item.image_url.startsWith('http') ? item.image_url : (window.BASE_URL || (window.API_URL ? window.API_URL.replace(/\/api$/, '') : '')) + item.image_url}" style="width:100%;height:100%;object-fit:cover;">` : '<i class="fas fa-image" style="font-size:1.2rem;"></i>'}
                    </div>
                    <div style="flex:1;">
                        <label for="rmImageInput" class="premium-label" style="margin-bottom:0.25rem;display:block;">Raw Material Image (Stored in R2 / rawmaterial)</label>
                        <input type="file" id="rmImageInput" accept="image/*" style="font-size:0.8rem;width:100%;">
                    </div>
                </div>
                <div style="grid-column:1 / -1;display:flex;justify-content:flex-end;gap:0.75rem;margin-top:0.5rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary" style="background:#10b981;border:none;color:#fff;padding:0.55rem 1.25rem;">${item ? 'Update Material' : 'Save Material'}</button>
                </div>
            </form>
        `;
        window.showModal({ title: item ? 'Edit Raw Material' : 'Add Raw Material', content, hideFooter: true });
        document.getElementById('rmImageInput')?.addEventListener('change', (ev) => {
            const f = ev.target.files?.[0];
            const wrap = document.getElementById('rmImagePreviewWrap');
            if (f && wrap) {
                const u = URL.createObjectURL(f);
                wrap.innerHTML = `<img src="${u}" style="width:100%;height:100%;object-fit:cover;">`;
            }
        });
        document.getElementById('rawMaterialForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData();
            fd.append('name', document.getElementById('rmName').value.trim());
            fd.append('sku', document.getElementById('rmSku').value.trim());
            fd.append('category', document.getElementById('rmCategory').value.trim());
            fd.append('unit', document.getElementById('rmUnit').value);
            fd.append('min_stock_alert', String(Number(document.getElementById('rmMinAlert').value) || 0));
            fd.append('unit_cost', String(Number(document.getElementById('rmCost').value) || 0));
            fd.append('supplier', document.getElementById('rmSupplier').value.trim());
            if (!item) fd.append('current_stock', String(Number(document.getElementById('rmStock')?.value) || 0));
            const file = document.getElementById('rmImageInput')?.files?.[0];
            if (file) fd.append('image', file);

            const url = item ? `${window.API_URL}/inventory/raw-materials/${item.id}` : `${window.API_URL}/inventory/raw-materials`;
            const res = await fetch(url, {
                method: item ? 'PUT' : 'POST',
                headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: fd
            });
            const data = await res.json();
            if (!res.ok || !data.success) return alert(data.message || 'Save failed');
            window.hideModal();
            renderRawMaterials();
        });
    };

    window.openRawMaterialAdjust = function (id, type) {
        const item = (state.rawMaterials || []).find(m => Number(m.id) === Number(id));
        if (!item) return;
        const content = `
            <form id="rmAdjustForm" style="display:flex;flex-direction:column;gap:1rem;padding:0.25rem;">
                <div style="font-weight:700;color:#0f172a;">${item.name} (Current: ${item.current_stock} ${item.unit || 'pcs'})</div>
                <div>
                    <label for="rmAdjQty" class="premium-label">Quantity to ${type === 'in' ? 'Add (+)' : 'Deduct (-)'}</label>
                    <input type="number" id="rmAdjQty" step="0.01" min="0.01" required class="form-control-premium" placeholder="Enter quantity">
                </div>
                <div>
                    <label for="rmAdjNote" class="premium-label">Reason / Note</label>
                    <input type="text" id="rmAdjNote" class="form-control-premium" placeholder="Purchase, Production use, Wastage...">
                </div>
                <div style="display:flex;justify-content:flex-end;gap:0.75rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn btn-primary" style="background:${type === 'in' ? '#10b981' : '#ea580c'};border:none;color:#fff;padding:0.55rem 1.25rem;">Confirm ${type === 'in' ? 'Stock In' : 'Stock Out'}</button>
                </div>
            </form>
        `;
        window.showModal({ title: type === 'in' ? 'Raw Material Stock In' : 'Raw Material Stock Out', content, hideFooter: true });
        document.getElementById('rmAdjustForm')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const res = await fetch(`${window.API_URL}/inventory/raw-materials/${id}/adjust`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: JSON.stringify({
                    type,
                    quantity: Number(document.getElementById('rmAdjQty').value),
                    note: document.getElementById('rmAdjNote').value.trim()
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) return alert(data.message || 'Adjustment failed');
            window.hideModal();
            renderRawMaterials();
        });
    };

    window.deleteRawMaterial = async function (id) {
        if (!confirm('Delete this raw material and its movement logs?')) return;
        const res = await fetch(`${window.API_URL}/inventory/raw-materials/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();
        if (!res.ok || !data.success) return alert(data.message || 'Delete failed');
        renderRawMaterials();
    };

    // ─── Modals Logic ────────────────────────────────────────────
    addProductBtn.onclick = () => {
        const catOptions = flattenCategories(state.categories).map(c => `<option value="${c.category_id}">${c.name}</option>`).join('');
        const content = `
            <form id="productForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">
                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem; position:relative;">
                    <label for="addZohoItemSearch" class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.5rem;">
                        <span>🔗 Link with Zoho Item (Auto-fills Name & SKU)</span>
                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">Optional</span>
                    </label>
                    <input type="text" id="addZohoItemSearch" class="form-control-premium" autocomplete="off" placeholder="🔍 Type Zoho item name, SKU, or HSN for live recommendations..." onfocus="window.showZohoRecommendations('add')" oninput="window.filterZohoItemOptions('addZohoItemSearch', 'addZohoItemSelect', 'addZohoRecommendList', 'add')" style="background:white; border-color:#86efac; margin-bottom:0.45rem; font-size:0.85rem;">
                    <div id="addZohoRecommendList" style="display:none; max-height:200px; overflow-y:auto; background:white; border:1.5px solid #86efac; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.12); margin-bottom:0.5rem;"></div>
                    <select id="addZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'add')" style="background:white; border-color:#86efac; font-weight:600;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        ${(state.zohoItems || []).map(z => `<option value="${z.item_id}" data-name="${(z.name || '').replace(/"/g, '&quot;')}" data-sku="${(z.sku || '').replace(/"/g, '&quot;')}" data-hsn="${(z.hsn_or_sac || '').replace(/"/g, '&quot;')}" data-gst="${z.gst_rate !== undefined ? z.gst_rate : 5}" data-rate="${z.rate || 0}">${z.name} ${z.sku ? '[' + z.sku + ']' : ''} ${z.gst_rate !== undefined ? '(GST ' + z.gst_rate + '%)' : ''}</option>`).join('')}
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label for="addProductNameInput" class="premium-label">Product Name</label>
                    <input type="text" id="addProductNameInput" name="name" autocomplete="off" class="form-control-premium" required placeholder="e.g. Battery Sprayer 16L">
                </div>
                
                <div>
                    <label for="addProductCategorySelect" class="premium-label">Category</label>
                    <select id="addProductCategorySelect" name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        ${catOptions}
                    </select>
                </div>
                <div>
                    <label for="addProductSkuInput" class="premium-label">SKU (Zoho SKU)</label>
                    <input type="text" id="addProductSkuInput" name="sku" autocomplete="off" class="form-control-premium" placeholder="Leave empty for auto">
                </div>
                <div>
                    <label for="addProductHsnInput" class="premium-label">HSN/SAC Code</label>
                    <input type="text" id="addProductHsnInput" name="hsn_code" autocomplete="off" class="form-control-premium" placeholder="e.g. 8424">
                </div>
                <div>
                    <label for="addProductGstInput" class="premium-label">GST Tax Rate (%)</label>
                    <select id="addProductGstInput" name="gst_rate" class="form-control-premium" style="font-weight:600;">
                        <option value="5" selected>5% (Standard Agri / Machinery)</option>
                        <option value="12">12%</option>
                        <option value="18">18% (Standard Goods / Spares)</option>
                        <option value="28">28%</option>
                        <option value="0">0% (Nil Rated / Exempt)</option>
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label for="addProductDescInput" class="premium-label">Description</label>
                    <textarea id="addProductDescInput" name="description" class="form-control-premium" rows="2" placeholder="Product details..."></textarea>
                </div>

                <div style="background:#f8fafc; padding:1rem; border-radius:12px; grid-column:1 / -1; display:grid; grid-template-columns:1fr 1fr 1fr; gap:1rem; border:1px solid #e2e8f0;">
                    <div style="grid-column:1/-1; margin-bottom:0.5rem; font-weight:700; font-size:0.8rem; color:#64748b; text-transform:uppercase;">💰 Pricing & Discounts</div>
                    <div>
                        <label for="addProductPriceInput" class="premium-label">Base Price (MRP)</label>
                        <input type="number" id="addProductPriceInput" name="selling_price" class="form-control-premium" required value="0">
                    </div>
                    <div>
                        <label for="addProductDealerPriceInput" class="premium-label">Dealer Price</label>
                        <input type="number" id="addProductDealerPriceInput" name="dealer_price" class="form-control-premium" value="0">
                    </div>
                    <div>
                        <label for="addProductDiscountInput" class="premium-label">Discount %</label>
                        <input type="number" id="addProductDiscountInput" name="discount_percentage" class="form-control-premium" value="0" min="0" max="100">
                    </div>
                </div>

                <div style="background:#f0f9ff; padding:1rem; border-radius:12px; grid-column:1 / -1; display:grid; grid-template-columns:1fr 1fr 1fr; gap:1rem; border:1px solid #bae6fd;">
                    <div style="grid-column:1/-1; margin-bottom:0.5rem; font-weight:700; font-size:0.8rem; color:#0369a1; text-transform:uppercase;">📦 Inventory Settings</div>
                    <div>
                        <label for="addProductOpeningStockInput" class="premium-label">Opening Stock</label>
                        <input type="number" id="addProductOpeningStockInput" name="opening_stock" class="form-control-premium" value="0">
                    </div>
                    <div>
                        <label for="addProductMinStockInput" class="premium-label">Min Stock Alert</label>
                        <input type="number" id="addProductMinStockInput" name="min_stock_alert" class="form-control-premium" value="10">
                    </div>
                    <div>
                        <label for="addProductUnitInput" class="premium-label">Unit</label>
                        <input type="text" id="addProductUnitInput" name="unit" autocomplete="off" class="form-control-premium" placeholder="PCS, KGs, etc.">
                    </div>
                </div>

                <div style="grid-column:1/-1; display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--primary-color); color:white; padding:0 2rem;">Create Product</button>
                </div>
            </form>
        `;

        window.showModal({ title: 'Add New Product', content, hideFooter: true });

        const addSearchEl = document.getElementById('addZohoItemSearch');
        if (addSearchEl) {
            addSearchEl.addEventListener('input', () => window.filterZohoItemOptions('addZohoItemSearch', 'addZohoItemSelect', 'addZohoRecommendList', 'add'));
            addSearchEl.addEventListener('focus', () => window.showZohoRecommendations('add'));
        }

        const form = document.getElementById('productForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const data = Object.fromEntries(formData.entries());

                try {
                    const token = localStorage.getItem('token');
                    const res = await fetch(`${window.API_URL}/products`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(data)
                    });
                    if (res.ok) {
                        window.hideModal();
                        window.showAlert("Success", "Product created successfully", "success");
                        refreshAll();
                    } else {
                        const err = await res.json();
                        window.showAlert("Error", err.message || "Failed to create product", "error");
                    }
                } catch (err) {
                    window.showAlert("Error", "Network connection failed", "error");
                }
            });
        }
    };

    window.openAddCategoryModal = () => {
        const catOptions = flattenCategories(state.categories).map(c => `<option value="${c.category_id}">${c.name}</option>`).join('');
        const content = `
            <form id="categoryForm" style="padding:0.5rem; display:flex; flex-direction:column; gap:1rem;">
                <div>
                    <label class="premium-label">Category Name</label>
                    <input type="text" name="name" class="form-control-premium" required>
                </div>
                <div>
                    <label class="premium-label">Parent Category</label>
                    <select name="parent_id" class="form-control-premium">
                        <option value="">None (Top Level)</option>
                        ${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">Description</label>
                    <textarea name="description" class="form-control-premium" rows="2"></textarea>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--primary-color); color:white;">Save Category</button>
                </div>
            </form>
        `;
        window.showModal({ title: 'Manage Category', content, hideFooter: true });

        const form = document.getElementById('categoryForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const data = Object.fromEntries(formData.entries());

                try {
                    const token = localStorage.getItem('token');
                    const res = await fetch(`${window.API_URL}/categories`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify(data)
                    });
                    if (res.ok) {
                        window.hideModal();
                        window.showAlert("Success", "Category saved successfully", "success");
                        refreshAll();
                    } else {
                        const err = await res.json();
                        window.showAlert("Error", err.message || "Failed to save category", "error");
                    }
                } catch (err) {
                    window.showAlert("Error", "Network connection failed", "error");
                }
            });
        }
    };

    window.openStockAdjustmentModal = (prodId, prodName) => {
        const content = `
            <form id="adjustForm" style="padding:0.5rem; display:flex; flex-direction:column; gap:1.25rem;">
                <div style="background:#f8fafc; padding:1rem; border-radius:10px; border:1px solid #e2e8f0;">
                    <p style="font-size:0.75rem; color:#64748b; margin-bottom:0.25rem; font-weight:600;">PRODUCT</p>
                    <p style="font-weight:700; color:#1e293b; font-size:1.1rem;">${prodName}</p>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:1rem;">
                    <div>
                        <label class="premium-label">Adjustment Type</label>
                        <select id="adjType" class="form-control-premium" required>
                            <option value="in">Manual Addition (+)</option>
                            <option value="out">Manual Removal (-)</option>
                            <option value="adjustment">Internal Correction</option>
                        </select>
                    </div>
                    <div>
                        <label class="premium-label">Quantity</label>
                        <input type="number" id="adjQty" class="form-control-premium" required placeholder="Amount">
                    </div>
                </div>

                <div>
                    <label class="premium-label">Reason / Reference</label>
                    <input type="text" id="adjReason" class="form-control-premium" placeholder="e.g. Damascus damaged during transit">
                </div>

                <div style="display:flex; justify-content:flex-end; gap:0.75rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--secondary-color); color:white; padding:0 2rem;">Update Stock</button>
                </div>
            </form>
        `;
        window.showModal({ title: 'Stock Adjustment', content, hideFooter: true });

        const form = document.getElementById('adjustForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const type = document.getElementById('adjType').value;
                let qty = parseInt(document.getElementById('adjQty').value);
                const reason = document.getElementById('adjReason').value;

                if (type === 'out') qty = -Math.abs(qty);

                try {
                    const token = localStorage.getItem('token');
                    const res = await fetch(`${window.API_URL}/inventory/adjust`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ product_id: prodId, type, quantity: qty, reason })
                    });
                    if (res.ok) {
                        window.hideModal();
                        window.showAlert("Success", "Stock updated successfully", "success");
                        refreshAll();
                    } else {
                        const err = await res.json();
                        window.showAlert("Error", err.message || "Failed to update stock", "error");
                    }
                } catch (err) {
                    window.showAlert("Error", "Network connection failed", "error");
                }
            });
        }
    };

    // ─── Helpers ───────────────────────────────────────────────
    function flattenCategories(cats, list = []) {
        cats.forEach(c => {
            list.push({ category_id: c.category_id, name: c.name });
            if (c.children && c.children.length) flattenCategories(c.children, list);
        });
        return list;
    }

    // Export to window for global access from HTML strings
    window.editProduct = (id) => {
        const p = state.products.find(prod => prod.product_id === id);
        if (!p) return;

        const catOptions = flattenCategories(state.categories).map(c => `
            <option value="${c.category_id}" ${c.category_id === p.category_id ? 'selected' : ''}>${c.name}</option>
        `).join('');

        const content = `
            <form id="editProductForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">
                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem; position:relative;">
                    <label for="editZohoItemSearch" class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.5rem;">
                        <span>🔗 Linked Zoho Item (Auto-maps to Zoho Books)</span>
                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">${p.zoho_item_id ? '✅ Currently Linked' : '⚠️ Not Linked'}</span>
                    </label>
                    <input type="text" id="editZohoItemSearch" class="form-control-premium" autocomplete="off" placeholder="🔍 Type Zoho item name, SKU, or HSN for live recommendations..." onfocus="window.showZohoRecommendations('edit')" oninput="window.filterZohoItemOptions('editZohoItemSearch', 'editZohoItemSelect', 'editZohoRecommendList', 'edit')" style="background:white; border-color:#86efac; margin-bottom:0.45rem; font-size:0.85rem;">
                    <div id="editZohoRecommendList" style="display:none; max-height:200px; overflow-y:auto; background:white; border:1.5px solid #86efac; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.12); margin-bottom:0.5rem;"></div>
                    <select id="editZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'edit')" style="background:white; border-color:#86efac; font-weight:600;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        ${(state.zohoItems || []).map(z => {
                            const isSel = (p.zoho_item_id && p.zoho_item_id === z.item_id);
                            return `<option value="${z.item_id}" data-name="${(z.name || '').replace(/"/g, '&quot;')}" data-sku="${(z.sku || '').replace(/"/g, '&quot;')}" data-hsn="${(z.hsn_or_sac || '').replace(/"/g, '&quot;')}" data-gst="${z.gst_rate !== undefined ? z.gst_rate : 5}" data-rate="${z.rate || 0}" ${isSel ? 'selected' : ''}>${z.name} ${z.sku ? '[' + z.sku + ']' : ''} ${z.gst_rate !== undefined ? '(GST ' + z.gst_rate + '%)' : ''}</option>`;
                        }).join('')}
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label for="editProductNameInput" class="premium-label">Product Name</label>
                    <input type="text" id="editProductNameInput" name="name" autocomplete="off" class="form-control-premium" required value="${p.name}">
                </div>
                
                <div>
                    <label for="editProductCategorySelect" class="premium-label">Category</label>
                    <select id="editProductCategorySelect" name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        ${catOptions}
                    </select>
                </div>
                <div>
                    <label for="editProductSkuInput" class="premium-label">SKU (Zoho SKU)</label>
                    <input type="text" id="editProductSkuInput" name="sku" autocomplete="off" class="form-control-premium" value="${p.sku || ''}">
                </div>
                <div>
                    <label for="editProductHsnInput" class="premium-label">HSN/SAC Code</label>
                    <input type="text" id="editProductHsnInput" name="hsn_code" autocomplete="off" class="form-control-premium" value="${p.hsn_code || ''}">
                </div>
                <div>
                    <label for="editProductGstInput" class="premium-label">GST Tax Rate (%)</label>
                    <select id="editProductGstInput" name="gst_rate" class="form-control-premium" style="font-weight:600;">
                        <option value="5" ${parseFloat(p.gst_rate || 5) === 5 ? 'selected' : ''}>5% (Standard Agri / Machinery)</option>
                        <option value="12" ${parseFloat(p.gst_rate) === 12 ? 'selected' : ''}>12%</option>
                        <option value="18" ${parseFloat(p.gst_rate) === 18 ? 'selected' : ''}>18% (Standard Goods / Spares)</option>
                        <option value="28" ${parseFloat(p.gst_rate) === 28 ? 'selected' : ''}>28%</option>
                        <option value="0" ${parseFloat(p.gst_rate) === 0 ? 'selected' : ''}>0% (Nil Rated / Exempt)</option>
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label for="editProductDescInput" class="premium-label">Description</label>
                    <textarea id="editProductDescInput" name="description" class="form-control-premium" rows="2">${p.description || ''}</textarea>
                </div>

                <div style="background:#f8fafc; padding:1rem; border-radius:12px; grid-column:1 / -1; display:grid; grid-template-columns:1fr 1fr 1fr; gap:1rem; border:1px solid #e2e8f0;">
                    <div style="grid-column:1/-1; margin-bottom:0.5rem; font-weight:700; font-size:0.8rem; color:#64748b; text-transform:uppercase;">💰 Pricing & Discounts</div>
                    <div>
                        <label for="editProductPriceInput" class="premium-label">Base Price</label>
                        <input type="number" id="editProductPriceInput" name="selling_price" class="form-control-premium" required value="${p.selling_price}">
                    </div>
                    <div>
                        <label for="editProductDealerPriceInput" class="premium-label">Dealer Price</label>
                        <input type="number" id="editProductDealerPriceInput" name="dealer_price" class="form-control-premium" value="${p.dealer_price}">
                    </div>
                    <div>
                        <label for="editProductDiscountInput" class="premium-label">Discount %</label>
                        <input type="number" id="editProductDiscountInput" name="discount_percentage" class="form-control-premium" value="${p.discount_percentage}" min="0" max="100">
                    </div>
                </div>

                <div>
                    <label for="editProductStatusSelect" class="premium-label">Status</label>
                    <select id="editProductStatusSelect" name="status" class="form-control-premium">
                        <option value="active" ${p.status === 'active' ? 'selected' : ''}>Active</option>
                        <option value="inactive" ${p.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                    </select>
                </div>
                <div>
                    <label for="editProductUnitInput" class="premium-label">Unit</label>
                    <input type="text" id="editProductUnitInput" name="unit" autocomplete="off" class="form-control-premium" value="${p.unit || ''}">
                </div>

                <div style="grid-column:1/-1; display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--primary-color); color:white; padding:0 2rem;">Save Changes</button>
                </div>
            </form>
        `;

        window.showModal({ title: 'Edit Product', content, hideFooter: true });

        const editSearchEl = document.getElementById('editZohoItemSearch');
        if (editSearchEl) {
            editSearchEl.addEventListener('input', () => window.filterZohoItemOptions('editZohoItemSearch', 'editZohoItemSelect', 'editZohoRecommendList', 'edit'));
            editSearchEl.addEventListener('focus', () => window.showZohoRecommendations('edit'));
        }

        document.getElementById('editProductForm').onsubmit = async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());

            try {
                const token = localStorage.getItem('token');
                const res = await fetch(`${window.API_URL}/products/${id}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                if (res.ok) {
                    window.hideModal();
                    refreshAll();
                }
            } catch (err) { alert('Error updating product'); }
        };
    };

    window.editCategory = (id) => {
        // Find category in the nested structure
        const findCat = (cats, cid) => {
            for (let c of cats) {
                if (c.category_id === cid) return c;
                if (c.children.length) {
                    const found = findCat(c.children, cid);
                    if (found) return found;
                }
            }
            return null;
        };
        const cat = findCat(state.categories, id);
        if (!cat) return;

        const catOptions = flattenCategories(state.categories)
            .filter(c => c.category_id !== id) // Prevent setting self as parent
            .map(c => `
                <option value="${c.category_id}" ${c.category_id === cat.parent_id ? 'selected' : ''}>${c.name}</option>
            `).join('');

        const content = `
            <form id="editCategoryForm" style="padding:0.5rem; display:flex; flex-direction:column; gap:1rem;">
                <div>
                    <label class="premium-label">Category Name</label>
                    <input type="text" name="name" class="form-control-premium" required value="${cat.name}">
                </div>
                <div>
                    <label class="premium-label">Parent Category</label>
                    <select name="parent_id" class="form-control-premium">
                        <option value="">None (Top Level)</option>
                        ${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">Description</label>
                    <textarea name="description" class="form-control-premium" rows="2">${cat.description || ''}</textarea>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:1rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--primary-color); color:white;">Update Category</button>
                </div>
            </form>
        `;
        window.showModal({ title: 'Edit Category', content, hideFooter: true });

        document.getElementById('editCategoryForm').onsubmit = async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = Object.fromEntries(formData.entries());

            try {
                const token = localStorage.getItem('token');
                const res = await fetch(`${window.API_URL}/categories/${id}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                if (res.ok) {
                    window.hideModal();
                    refreshAll();
                }
            } catch (err) { alert('Error updating category'); }
        };
    };

    window.deleteCategory = async (id) => {
        if (!confirm('Are you sure you want to delete this category? Products in this category will be unassigned.')) return;
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/categories/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) refreshAll();
        } catch (e) { alert('Failed to delete category'); }
    };

    window.deleteProduct = async (id) => {
        if (!confirm('Are you sure you want to delete this product? All inventory records will be lost.')) return;
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/products/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) refreshAll();
        } catch (e) { alert('Failed to delete product'); }
    };

    function renderFullSets() {
        const container = document.createElement('div');
        container.className = 'inv-table-container premium-card';

        const header = `
            <div style="padding:1.25rem 1.5rem; border-bottom:1px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center; background:#f8fafc;">
                <div>
                    <h3 style="font-size:1rem; font-weight:700; color:#1e293b; margin:0;">Full Sets (Presets)</h3>
                    <p style="font-size:0.8rem; color:#64748b; margin:2px 0 0 0;">Create bundles with customized individual product prices and preset totals</p>
                </div>
                <button class="btn" onclick="openAddFullSetModal()" style="height:34px; font-size:0.8rem; background:var(--primary-color); color:white; padding:0 1.25rem; display:inline-flex; align-items:center; gap:6px; font-weight:600; border-radius:6px;">
                    <i class="fas fa-plus"></i> New Full Set
                </button>
            </div>
        `;

        const listHTML = state.productSets.map(set => {
            let setTotal = 0;
            const itemsHTML = (set.items || []).map(item => {
                const itemPrice = (item.price !== null && item.price !== undefined)
                    ? parseFloat(item.price)
                    : parseFloat(item.selling_price || item.default_selling_price || 0);
                const basePrice = parseFloat(item.base_price || item.default_selling_price || 0);
                const totalItemPrice = itemPrice * (item.quantity || 1);
                setTotal += totalItemPrice;

                const hasDiff = basePrice > 0 && Math.abs(itemPrice - basePrice) > 0.01;
                const basePriceTag = hasDiff
                    ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:0.7rem; margin-left:3px;">₹${basePrice.toLocaleString('en-IN')}</span>`
                    : '';

                return `
                    <span class="item-tag" style="background:#f1f5f9; color:#1e293b; padding:5px 10px; border-radius:6px; font-size:0.78rem; margin-right:6px; display:inline-flex; align-items:center; gap:4px; margin-bottom:6px; border:1px solid #e2e8f0;">
                        <span style="font-weight:600;">${item.product_name}</span>
                        <span style="color:#64748b; font-size:0.72rem;">x${item.quantity || 1}</span>
                        <span style="font-weight:700; color:var(--primary-color); margin-left:2px;">₹${itemPrice.toLocaleString('en-IN')}</span>
                        ${basePriceTag}
                    </span>
                `;
            }).join('');

            return `
                <div class="cat-tree-item" style="padding:1.25rem 1.5rem; border-bottom:1px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center; gap:1.5rem;">
                    <div style="flex:1; min-width:0;">
                        <div style="display:flex; align-items:center; gap:8px; margin-bottom:0.25rem;">
                            <span style="background:#dbeafe; color:#1e40af; font-size:0.65rem; font-weight:800; text-transform:uppercase; padding:2px 6px; border-radius:4px;">BUNDLE</span>
                            <h4 style="font-weight:700; color:#1e293b; margin:0; font-size:1rem;">${set.name}</h4>
                        </div>
                        <p style="font-size:0.8rem; color:#64748b; margin:0 0 0.5rem 0;">${set.description || 'No description provided'}</p>
                        <div style="display:flex; flex-wrap:wrap; gap:4px;">
                            ${itemsHTML || '<span style="color:#94a3b8; font-size:0.78rem;">No products in this set</span>'}
                        </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:1.25rem; flex-shrink:0;">
                        <div style="text-align:right;">
                            <span style="font-size:0.7rem; color:#94a3b8; font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">Total Set Value</span>
                            <div style="font-weight:800; color:var(--primary-color); font-size:1.25rem;">₹${setTotal.toLocaleString('en-IN')}</div>
                        </div>
                        <div style="display:flex; gap:0.5rem;">
                            <button onclick="editProductSet(${set.set_id})" class="btn-action" style="color:var(--primary-color); background:#f1f5f9; border-radius:6px; width:32px; height:32px; display:inline-flex; align-items:center; justify-content:center; border:none; cursor:pointer;" title="Edit Full Set">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button onclick="deleteProductSet(${set.set_id})" class="btn-action" style="color:#ef4444; background:#fef2f2; border-radius:6px; width:32px; height:32px; display:inline-flex; align-items:center; justify-content:center; border:none; cursor:pointer;" title="Delete Set">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = header + (state.productSets.length ? listHTML : '<div style="padding:3rem 1rem;text-align:center;color:#94a3b8;"><i class="fas fa-cubes" style="font-size:2rem; margin-bottom:0.75rem; display:block; opacity:0.5;"></i>No full sets defined yet. Click "New Full Set" above to create a bundle.</div>');
        contentArea.appendChild(container);
    }

    function openAddFullSetModal(setToEdit = null) {
        const isEdit = !!setToEdit;
        const editItemsMap = {};
        if (isEdit && Array.isArray(setToEdit.items)) {
            setToEdit.items.forEach(it => {
                const itemPrice = (it.price !== null && it.price !== undefined)
                    ? parseFloat(it.price)
                    : parseFloat(it.selling_price || it.default_selling_price || 0);
                editItemsMap[it.product_id] = {
                    quantity: it.quantity || 1,
                    price: itemPrice
                };
            });
        }

        const productRows = state.products.map(p => {
            const editData = editItemsMap[p.product_id];
            const isChecked = !!editData;
            const currentPrice = editData ? editData.price : (parseFloat(p.selling_price) || 0);
            const currentQty = editData ? editData.quantity : 1;
            const subtotal = currentPrice * currentQty;

            return `
                <div class="set-product-row" data-id="${p.product_id}" style="display:grid; grid-template-columns: minmax(170px, 1fr) 130px 75px 110px; gap:0.75rem; align-items:center; padding:0.65rem 0.85rem; border-bottom:1px solid #f1f5f9; background:${isChecked ? '#f8fafc' : '#ffffff'}; transition:background 0.15s ease;">
                    <label style="display:flex; align-items:center; gap:0.65rem; font-weight:600; font-size:0.85rem; cursor:pointer; margin:0; min-width:0; user-select:none;">
                        <input type="checkbox" class="set-product-check" data-id="${p.product_id}" ${isChecked ? 'checked' : ''} onchange="onSetProductCheckChange(${p.product_id})" style="width:16px; height:16px; cursor:pointer; accent-color:var(--primary-color);">
                        <div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                            <div style="color:#1e293b; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${p.name}">${p.name}</div>
                            <div style="font-size:0.72rem; color:#64748b; font-weight:500;">Base: ₹${(parseFloat(p.selling_price) || 0).toLocaleString('en-IN')}</div>
                        </div>
                    </label>
                    <div>
                        <input type="number" 
                               step="any" 
                               min="0" 
                               class="set-product-price form-control-premium" 
                               data-id="${p.product_id}" 
                               data-base="${p.selling_price || 0}" 
                               value="${currentPrice}" 
                               placeholder="${p.selling_price || 0}"
                               style="width:100%; height:32px; padding:4px 8px; font-weight:700; text-align:right; font-size:0.85rem;" 
                               oninput="onSetProductInputChange(${p.product_id})">
                    </div>
                    <div>
                        <input type="number" 
                               class="set-product-qty form-control-premium" 
                               data-id="${p.product_id}" 
                               value="${currentQty}" 
                               min="1" 
                               style="width:100%; height:32px; padding:4px 6px; text-align:center; font-weight:700; font-size:0.85rem;" 
                               oninput="onSetProductInputChange(${p.product_id})">
                    </div>
                    <div style="text-align:right;">
                        <div class="set-product-subtotal" data-id="${p.product_id}" style="font-weight:800; font-size:0.875rem; color:${isChecked ? 'var(--primary-color)' : '#94a3b8'};">
                            ₹${subtotal.toLocaleString('en-IN')}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        const content = `
            <form id="fullSetForm" style="padding:0.25rem; display:flex; flex-direction:column; gap:1.15rem; min-width:580px; max-width:100%;">
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:1rem;">
                    <div>
                        <label class="premium-label" style="font-weight:700; margin-bottom:4px; display:block;">Full Set Name <span style="color:#ef4444;">*</span></label>
                        <input type="text" name="name" class="form-control-premium" required placeholder="e.g. Brush Cutter + Trolley Set" value="${isEdit ? (setToEdit.name || '') : ''}">
                    </div>
                    <div>
                        <label class="premium-label" style="font-weight:700; margin-bottom:4px; display:block;">Description</label>
                        <input type="text" name="description" class="form-control-premium" placeholder="Brief set description..." value="${isEdit ? (setToEdit.description || '') : ''}">
                    </div>
                </div>

                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                        <label class="premium-label" style="font-weight:700; margin:0;">Select Products & Set Custom Prices</label>
                        <span style="font-size:0.75rem; color:#64748b;">Specify individual price & quantity for each item</span>
                    </div>

                    <div style="border:1px solid #e2e8f0; border-radius:8px; overflow:hidden; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,0.03);">
                        <div style="display:grid; grid-template-columns: minmax(170px, 1fr) 130px 75px 110px; gap:0.75rem; padding:0.6rem 0.85rem; background:#f8fafc; border-bottom:2px solid #e2e8f0; font-size:0.72rem; font-weight:800; color:#475569; text-transform:uppercase; letter-spacing:0.04em;">
                            <div>Product</div>
                            <div style="text-align:right;">Set Price (₹)</div>
                            <div style="text-align:center;">Qty</div>
                            <div style="text-align:right;">Subtotal</div>
                        </div>
                        <div style="max-height:250px; overflow-y:auto;">
                            ${productRows || '<div style="padding:2rem; text-align:center; color:#94a3b8;">No products available. Add products to inventory first.</div>'}
                        </div>
                    </div>
                </div>

                <div style="background:#f8fafc; padding:0.85rem 1.25rem; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <span style="font-weight:700; color:#334155; font-size:0.925rem;">Total Set Value:</span>
                        <span id="set-selected-count" style="font-size:0.75rem; color:#64748b; margin-left:0.5rem;">(0 products selected)</span>
                    </div>
                    <span id="set-total-price" style="font-weight:800; color:var(--primary-color); font-size:1.35rem;">₹0</span>
                </div>

                <div style="display:flex; justify-content:flex-end; gap:0.75rem; margin-top:0.25rem;">
                    <button type="button" class="btn btn-outline" onclick="window.hideModal()">Cancel</button>
                    <button type="submit" class="btn" style="background:var(--primary-color); color:white; padding:0 2rem; font-weight:700;">
                        ${isEdit ? 'Update Set' : 'Create Set'}
                    </button>
                </div>
            </form>
        `;

        window.showModal({ 
            title: isEdit ? 'Edit Full Set Preset' : 'Create Full Set Presets', 
            content, 
            hideFooter: true 
        });

        // Calculate initial total
        calculateSetTotal();

        const form = document.getElementById('fullSetForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = form.name.value.trim();
                const description = form.description.value.trim();

                const items = [];
                let calculatedTotal = 0;

                document.querySelectorAll('.set-product-check:checked').forEach(cb => {
                    const pid = parseInt(cb.getAttribute('data-id'));
                    const priceInput = document.querySelector(`.set-product-price[data-id="${pid}"]`);
                    const qtyInput = document.querySelector(`.set-product-qty[data-id="${pid}"]`);

                    let priceVal = priceInput && priceInput.value !== '' ? parseFloat(priceInput.value) : null;
                    if (priceVal === null || isNaN(priceVal)) {
                        priceVal = parseFloat(priceInput?.getAttribute('data-base')) || 0;
                    }
                    const qtyVal = parseInt(qtyInput ? qtyInput.value : 1) || 1;

                    calculatedTotal += priceVal * qtyVal;
                    items.push({
                        product_id: pid,
                        quantity: qtyVal,
                        price: priceVal
                    });
                });

                if (items.length === 0) {
                    alert('Please select at least one product for the full set.');
                    return;
                }

                try {
                    const token = localStorage.getItem('token');
                    const url = isEdit 
                        ? `${window.API_URL}/product-sets/${setToEdit.set_id}`
                        : `${window.API_URL}/product-sets`;
                    const method = isEdit ? 'PUT' : 'POST';

                    const res = await fetch(url, {
                        method,
                        headers: { 
                            'Authorization': `Bearer ${token}`, 
                            'Content-Type': 'application/json' 
                        },
                        body: JSON.stringify({ 
                            name, 
                            description, 
                            items,
                            total_price: calculatedTotal 
                        })
                    });

                    if (res.ok) {
                        window.hideModal();
                        window.showAlert("Success", isEdit ? "Full set preset updated!" : "Full set preset created!", "success");
                        refreshAll();
                    } else {
                        const err = await res.json();
                        window.showAlert("Error", err.message || err.error || "Failed to save full set", "error");
                    }
                } catch (err) {
                    console.error('Error saving full set:', err);
                    window.showAlert("Error", "Network connection failed", "error");
                }
            });
        }
    }

    function onSetProductCheckChange(pid) {
        const row = document.querySelector(`.set-product-row[data-id="${pid}"]`);
        const cb = document.querySelector(`.set-product-check[data-id="${pid}"]`);
        const isChecked = cb && cb.checked;

        if (row) {
            row.style.background = isChecked ? '#f8fafc' : '#ffffff';
        }

        const subtotalEl = document.querySelector(`.set-product-subtotal[data-id="${pid}"]`);
        if (subtotalEl) {
            subtotalEl.style.color = isChecked ? 'var(--primary-color)' : '#94a3b8';
        }

        calculateSetTotal();
    }

    function onSetProductInputChange(pid) {
        const cb = document.querySelector(`.set-product-check[data-id="${pid}"]`);
        const priceInput = document.querySelector(`.set-product-price[data-id="${pid}"]`);
        const qtyInput = document.querySelector(`.set-product-qty[data-id="${pid}"]`);
        const row = document.querySelector(`.set-product-row[data-id="${pid}"]`);

        // Automatically check if user modifies price or qty
        if (cb && !cb.checked) {
            cb.checked = true;
            if (row) row.style.background = '#f8fafc';
        }

        let price = priceInput && priceInput.value !== '' ? parseFloat(priceInput.value) : 0;
        if (isNaN(price)) price = 0;
        let qty = qtyInput && qtyInput.value !== '' ? parseInt(qtyInput.value) : 1;
        if (isNaN(qty) || qty < 1) qty = 1;

        const rowSubtotal = price * qty;
        const subtotalEl = document.querySelector(`.set-product-subtotal[data-id="${pid}"]`);
        if (subtotalEl) {
            subtotalEl.textContent = `₹${rowSubtotal.toLocaleString('en-IN')}`;
            subtotalEl.style.color = (cb && cb.checked) ? 'var(--primary-color)' : '#94a3b8';
        }

        calculateSetTotal();
    }

    function calculateSetTotal() {
        let total = 0;
        let checkedCount = 0;

        document.querySelectorAll('.set-product-check:checked').forEach(cb => {
            checkedCount++;
            const pid = cb.getAttribute('data-id');
            const priceInput = document.querySelector(`.set-product-price[data-id="${pid}"]`);
            const qtyInput = document.querySelector(`.set-product-qty[data-id="${pid}"]`);

            let price = priceInput && priceInput.value !== '' ? parseFloat(priceInput.value) : (parseFloat(priceInput?.getAttribute('data-base')) || 0);
            if (isNaN(price)) price = 0;
            let qty = qtyInput && qtyInput.value !== '' ? parseInt(qtyInput.value) : 1;
            if (isNaN(qty) || qty < 1) qty = 1;

            total += price * qty;
        });

        const totalEl = document.getElementById('set-total-price');
        if (totalEl) totalEl.textContent = `₹${total.toLocaleString('en-IN')}`;

        const countEl = document.getElementById('set-selected-count');
        if (countEl) countEl.textContent = `(${checkedCount} ${checkedCount === 1 ? 'product' : 'products'} selected)`;
    }

    function editProductSet(id) {
        const set = (state.productSets || []).find(s => s.set_id == id);
        if (set) {
            openAddFullSetModal(set);
        } else {
            alert('Full set not found');
        }
    }

    async function deleteProductSet(id) {
        if (!confirm('Are you sure you want to delete this Full Set preset?')) return;
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/product-sets/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                window.showAlert("Success", "Full set preset deleted", "success");
                refreshAll();
            } else {
                window.showAlert("Error", "Failed to delete set", "error");
            }
        } catch (e) { alert('Failed to delete set'); }
    }

    // Expose functions to window
    window.openAddFullSetModal = openAddFullSetModal;
    window.editProductSet = editProductSet;
    window.calculateSetTotal = calculateSetTotal;
    window.onSetProductCheckChange = onSetProductCheckChange;
    window.onSetProductInputChange = onSetProductInputChange;
    window.deleteProductSet = deleteProductSet;

    window.showZohoRecommendations = function(mode) {
        const searchId = mode === 'add' ? 'addZohoItemSearch' : (mode === 'rm' ? 'rmZohoItemSearch' : 'editZohoItemSearch');
        const selectId = mode === 'add' ? 'addZohoItemSelect' : (mode === 'rm' ? 'rmZohoItemSelect' : 'editZohoItemSelect');
        const listId = mode === 'add' ? 'addZohoRecommendList' : (mode === 'rm' ? 'rmZohoRecommendList' : 'editZohoRecommendList');
        window.filterZohoItemOptions(searchId, selectId, listId, mode);
    };

    window.pickZohoRecommendation = function(itemId, mode) {
        const searchEl = document.getElementById(mode === 'add' ? 'addZohoItemSearch' : (mode === 'rm' ? 'rmZohoItemSearch' : 'editZohoItemSearch'));
        const selectEl = document.getElementById(mode === 'add' ? 'addZohoItemSelect' : (mode === 'rm' ? 'rmZohoItemSelect' : 'editZohoItemSelect'));
        const listEl = document.getElementById(mode === 'add' ? 'addZohoRecommendList' : (mode === 'rm' ? 'rmZohoRecommendList' : 'editZohoRecommendList'));
        if (!selectEl) return;
        const z = (state.zohoItems || []).find(i => i.item_id === itemId);
        if (searchEl && z) searchEl.value = `${z.name}${z.sku ? ' [' + z.sku + ']' : ''}`;
        if (listEl) listEl.style.display = 'none';
        selectEl.value = itemId;
        window.onZohoItemSelectChange(selectEl, mode);
    };

    window.filterZohoItemOptions = function(searchInputId, selectId, listId, mode) {
        const searchEl = document.getElementById(searchInputId);
        const selectEl = document.getElementById(selectId);
        const listEl = listId ? document.getElementById(listId) : null;
        if (!searchEl || !selectEl) return;

        if (!state.zohoItems || state.zohoItems.length === 0) {
            if (listEl) {
                listEl.innerHTML = '<div style="padding:0.65rem 0.85rem; color:#64748b; font-size:0.82rem;">Loading Zoho Books items...</div>';
                listEl.style.display = 'block';
            }
            fetchZohoItems().then(() => {
                if (state.zohoItems && state.zohoItems.length > 0) {
                    window.filterZohoItemOptions(searchInputId, selectId, listId, mode);
                } else if (listEl) {
                    listEl.innerHTML = '<div style="padding:0.65rem 0.85rem; color:#dc2626; font-size:0.82rem;">No Zoho Books items available. Check Zoho Books connection.</div>';
                    listEl.style.display = 'block';
                }
            });
            return;
        }

        const q = (searchEl.value || '').trim().toLowerCase();
        const currentVal = selectEl.value;
        const filtered = (state.zohoItems || []).filter(z => {
            if (!q) return true;
            return (
                (z.name || '').toLowerCase().includes(q) ||
                (z.sku || '').toLowerCase().includes(q) ||
                (z.hsn_or_sac || '').toLowerCase().includes(q)
            );
        }).sort((a, b) => {
            if (!q) return (a.name || '').localeCompare(b.name || '');
            const an = (a.name || '').toLowerCase();
            const bn = (b.name || '').toLowerCase();
            const aStarts = an.startsWith(q) ? 0 : 1;
            const bStarts = bn.startsWith(q) ? 0 : 1;
            if (aStarts !== bStarts) return aStarts - bStarts;
            return an.localeCompare(bn);
        });

        const placeholder = q
            ? `-- Select Zoho Books Item (${filtered.length} match${filtered.length === 1 ? '' : 'es'}) --`
            : '-- Select Zoho Books Item to Map --';

        const selectList = filtered.some(z => z.item_id === currentVal) || !currentVal
            ? filtered
            : [...(state.zohoItems || []).filter(z => z.item_id === currentVal), ...filtered];

        selectEl.innerHTML = `<option value="">${placeholder}</option>` + selectList.map(z => {
            const isSel = (currentVal && currentVal === z.item_id);
            return `<option value="${z.item_id}" data-name="${(z.name || '').replace(/"/g, '&quot;')}" data-sku="${(z.sku || '').replace(/"/g, '&quot;')}" data-hsn="${(z.hsn_or_sac || '').replace(/"/g, '&quot;')}" data-gst="${z.gst_rate !== undefined ? z.gst_rate : 5}" data-rate="${z.rate || 0}" ${isSel ? 'selected' : ''}>${z.name} ${z.sku ? '[' + z.sku + ']' : ''} ${z.gst_rate !== undefined ? '(GST ' + z.gst_rate + '%)' : ''}</option>`;
        }).join('');

        if (listEl) {
            if (!q && document.activeElement !== searchEl) {
                listEl.style.display = 'none';
                return;
            }
            const topMatches = filtered.slice(0, 30);
            if (!topMatches.length) {
                listEl.innerHTML = '<div style="padding:0.65rem 0.85rem; color:#64748b; font-size:0.82rem;">No matching Zoho Books items found.</div>';
            } else {
                listEl.innerHTML = topMatches.map(z => `
                    <div onclick="window.pickZohoRecommendation('${String(z.item_id).replace(/'/g, "\\'")}', '${mode}')"
                         style="padding:0.55rem 0.85rem; cursor:pointer; border-bottom:1px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center; font-size:0.82rem;"
                         onmouseover="this.style.background='#f0fdf4'" onmouseout="this.style.background='white'">
                        <div>
                            <div style="font-weight:700; color:#1e293b;">${z.name}</div>
                            <div style="font-size:0.72rem; color:#64748b;">${z.sku ? 'SKU: ' + z.sku : 'No SKU'}${z.hsn_or_sac ? ' · HSN: ' + z.hsn_or_sac : ''}</div>
                        </div>
                        <div style="text-align:right;">
                            <div style="font-weight:700; color:#15803d;">₹${Number(z.rate || 0).toLocaleString('en-IN')}</div>
                            <div style="font-size:0.7rem; color:#64748b;">GST ${z.gst_rate !== undefined ? z.gst_rate : 5}%</div>
                        </div>
                    </div>
                `).join('');
            }
            listEl.style.display = 'block';
        }
    };
});

    window.onZohoItemSelectChange = function(selectEl, mode) {
        const opt = selectEl.options[selectEl.selectedIndex];
        if (!opt || !opt.value) return;
        const zSku = opt.dataset.sku;
        const zName = opt.dataset.name;
        const zHsn = opt.dataset.hsn;
        const zGst = opt.dataset.gst;
        const zRate = parseFloat(opt.dataset.rate) || 0;

        if (mode === 'rm') {
            const rmName = document.getElementById('rmName');
            const rmSku = document.getElementById('rmSku');
            const rmCost = document.getElementById('rmCost');
            if (rmName && zName) rmName.value = zName;
            if (rmSku && zSku) rmSku.value = zSku;
            if (rmCost && zRate > 0) rmCost.value = zRate;
            return;
        }

        const nameInput = document.getElementById(mode === 'add' ? 'addProductNameInput' : 'editProductNameInput');
        const skuInput = document.getElementById(mode === 'add' ? 'addProductSkuInput' : 'editProductSkuInput');
        const hsnInput = document.getElementById(mode === 'add' ? 'addProductHsnInput' : 'editProductHsnInput');
        const gstInput = document.getElementById(mode === 'add' ? 'addProductGstInput' : 'editProductGstInput');

        if (skuInput && zSku) {
            skuInput.value = zSku;
        }
        if (hsnInput && zHsn) {
            hsnInput.value = zHsn;
        }
        if (gstInput && zGst !== undefined && zGst !== '') {
            gstInput.value = String(parseFloat(zGst));
        }
        if (nameInput && mode === 'add' && !nameInput.value.trim()) {
            nameInput.value = zName;
        }
    };

    window.syncLiveZohoStock = async function() {
        const btn = document.getElementById('btnSyncZohoStock');
        const origText = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Syncing Zoho Stock...';
        }

        try {
            const token = localStorage.getItem('token');
            const res = await fetch(`${window.API_URL}/products/sync-zoho-stock`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                if (window.showAlert) {
                    window.showAlert('Stock Synchronized!', data.message, 'success');
                } else {
                    alert('✅ ' + data.message);
                }
                const refreshBtn = document.getElementById('refreshDataBtn');
                if (refreshBtn) refreshBtn.click();
            } else {
                alert('Stock Sync Error: ' + (data.message || 'Failed to sync stock from Zoho'));
            }
        } catch (err) {
            alert('Error syncing stock: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origText;
            }
        }
    };
