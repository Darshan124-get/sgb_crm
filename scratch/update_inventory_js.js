const fs = require('fs');

let code = fs.readFileSync('./frontend/modules/admin/js/inventory.js', 'utf8');

// 1. Add zohoItems to state
if (!code.includes('zohoItems: []')) {
    code = code.replace(
        'logs: [],',
        'logs: [],\r\n        zohoItems: [],'
    );
}

// 2. Add fetchZohoItems to refreshAll
if (!code.includes('fetchZohoItems()')) {
    code = code.replace(
        'checkLowStock()',
        'fetchZohoItems(),\r\n            checkLowStock()'
    );
}

// 3. Add fetchZohoItems definition
if (!code.includes('async function fetchZohoItems()')) {
    const fetchFunc = `
    async function fetchZohoItems() {
        try {
            const token = localStorage.getItem('token');
            const res = await fetch(\`\${window.API_URL}/products/zoho-items\`, {
                headers: { 'Authorization': \`Bearer \${token}\` }
            });
            const data = await res.json();
            if (data.success) {
                state.zohoItems = data.items || [];
            }
        } catch (e) { console.error('Error fetching Zoho items:', e); }
    }
`;
    code = code.replace(
        'async function fetchProducts() {',
        fetchFunc + '\r\n    async function fetchProducts() {'
    );
}

// 4. Update product card in renderProducts to show Zoho item name or link status
const oldCardHtml = `                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <div>
                            <span style="font-size:0.65rem; font-weight:700; color:#94a3b8; text-transform:uppercase;">\${p.category_name || 'No Category'}</span>
                            <h3 style="font-size:1rem; font-weight:700; margin:0.25rem 0;">\${p.name}</h3>
                            <p style="font-size:0.75rem; color:#64748b; margin-top:-2px;">#\${p.sku || 'No SKU'}</p>
                        </div>
                        <span class="stock-badge \${stockStatus}">\${stockLabel}</span>
                    </div>`;

const newCardHtml = `                    <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                        <div>
                            <span style="font-size:0.65rem; font-weight:700; color:#94a3b8; text-transform:uppercase;">\${p.category_name || 'No Category'}</span>
                            <h3 style="font-size:1rem; font-weight:700; margin:0.25rem 0;">\${p.name}</h3>
                            <div style="display:flex; align-items:center; gap:6px; margin-top:-2px;">
                                <p style="font-size:0.75rem; color:#64748b; margin:0;">#\${p.sku || 'No SKU'}</p>
                                \${p.zoho_item_id ? '<span style="font-size:0.65rem; background:#dcfce7; color:#166534; padding:1px 5px; border-radius:4px; font-weight:700;" title="Linked with Zoho Books">Zoho Linked</span>' : '<span style="font-size:0.65rem; background:#fee2e2; color:#991b1b; padding:1px 5px; border-radius:4px; font-weight:700;">No Zoho</span>'}
                            </div>
                        </div>
                        <span class="stock-badge \${stockStatus}">\${stockLabel}</span>
                    </div>`;

code = code.replace(oldCardHtml, newCardHtml);

// 5. Update addProductBtn.onclick modal to include Zoho Item selector
const oldAddFormTop = `                <div style="grid-column:1 / -1;">
                    <label class="premium-label">Product Name</label>
                    <input type="text" name="name" class="form-control-premium" required placeholder="e.g. Battery Sprayer 16L">
                </div>
                
                <div>
                    <label class="premium-label">Category</label>
                    <select name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        \${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">SKU (Auto-generated if empty)</label>
                    <input type="text" name="sku" class="form-control-premium" placeholder="Leave empty for auto">
                </div>`;

const newAddFormTop = `                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem;">
                    <label class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between;">
                        <span>🔗 Link with Zoho Item (Auto-fills Name & SKU)</span>
                        <span style="font-size:0.72rem; color:#15803d; font-weight:600;">Optional</span>
                    </label>
                    <select id="addZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'add')" style="background:white; border-color:#86efac;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        \${(state.zohoItems || []).map(z => \`<option value="\${z.item_id}" data-name="\${z.name}" data-sku="\${z.sku || ''}" data-rate="\${z.rate || 0}">\${z.name} \${z.sku ? '[' + z.sku + ']' : ''}</option>\`).join('')}
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label class="premium-label">Product Name</label>
                    <input type="text" id="addProductNameInput" name="name" class="form-control-premium" required placeholder="e.g. Battery Sprayer 16L">
                </div>
                
                <div>
                    <label class="premium-label">Category</label>
                    <select name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        \${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">SKU (Zoho SKU)</label>
                    <input type="text" id="addProductSkuInput" name="sku" class="form-control-premium" placeholder="Leave empty for auto">
                </div>`;

code = code.replace(oldAddFormTop, newAddFormTop);

// 6. Update window.editProduct modal to include Zoho Item selector
const oldEditFormTop = `                <div style="grid-column:1 / -1;">
                    <label class="premium-label">Product Name</label>
                    <input type="text" name="name" class="form-control-premium" required value="\${p.name}">
                </div>
                
                <div>
                    <label class="premium-label">Category</label>
                    <select name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        \${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">SKU</label>
                    <input type="text" name="sku" class="form-control-premium" value="\${p.sku || ''}">
                </div>`;

const newEditFormTop = `                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem;">
                    <label class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between;">
                        <span>🔗 Linked Zoho Item (Auto-maps to Zoho Books)</span>
                        <span style="font-size:0.72rem; color:#15803d; font-weight:600;">\${p.zoho_item_id ? '✅ Currently Linked' : '⚠️ Not Linked'}</span>
                    </label>
                    <select id="editZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'edit')" style="background:white; border-color:#86efac;">
                        <option value="">-- Select Zoho Books Item to Map --</option>
                        \${(state.zohoItems || []).map(z => {
                            const isSel = (p.zoho_item_id && p.zoho_item_id === z.item_id);
                            return \`<option value="\${z.item_id}" data-name="\${z.name}" data-sku="\${z.sku || ''}" data-rate="\${z.rate || 0}" \${isSel ? 'selected' : ''}>\${z.name} \${z.sku ? '[' + z.sku + ']' : ''}</option>\`;
                        }).join('')}
                    </select>
                </div>

                <div style="grid-column:1 / -1;">
                    <label class="premium-label">Product Name</label>
                    <input type="text" id="editProductNameInput" name="name" class="form-control-premium" required value="\${p.name}">
                </div>
                
                <div>
                    <label class="premium-label">Category</label>
                    <select name="category_id" class="form-control-premium">
                        <option value="">Choose Category...</option>
                        \${catOptions}
                    </select>
                </div>
                <div>
                    <label class="premium-label">SKU (Zoho SKU)</label>
                    <input type="text" id="editProductSkuInput" name="sku" class="form-control-premium" value="\${p.sku || ''}">
                </div>`;

code = code.replace(oldEditFormTop, newEditFormTop);

// 7. Add helper window.onZohoItemSelectChange
if (!code.includes('window.onZohoItemSelectChange')) {
    const helperFunc = `
    window.onZohoItemSelectChange = function(selectEl, mode) {
        const opt = selectEl.options[selectEl.selectedIndex];
        if (!opt || !opt.value) return;
        const zSku = opt.dataset.sku;
        const zName = opt.dataset.name;
        const zRate = parseFloat(opt.dataset.rate) || 0;

        const nameInput = document.getElementById(mode === 'add' ? 'addProductNameInput' : 'editProductNameInput');
        const skuInput = document.getElementById(mode === 'add' ? 'addProductSkuInput' : 'editProductSkuInput');

        if (skuInput && zSku) {
            skuInput.value = zSku;
        }
        if (nameInput && mode === 'add' && !nameInput.value.trim()) {
            nameInput.value = zName;
        }
    };
`;
    code += '\r\n' + helperFunc;
}

fs.writeFileSync('./frontend/modules/admin/js/inventory.js', code, 'utf8');
console.log('Successfully updated inventory.js');
