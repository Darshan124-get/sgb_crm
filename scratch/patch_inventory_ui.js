const fs = require('fs');

let code = fs.readFileSync('./frontend/modules/admin/js/inventory.js', 'utf8');

// Normalize line endings to \r\n to ensure consistency
code = code.replace(/\r?\n/g, '\r\n');

// 1. Ensure zohoItems in state
if (!code.includes('zohoItems: []')) {
    code = code.replace(
        'logs: [],',
        'logs: [],\r\n        zohoItems: [],'
    );
}

// 2. Ensure fetchZohoItems in refreshAll
if (!code.includes('fetchZohoItems()')) {
    code = code.replace(
        'checkLowStock()',
        'fetchZohoItems(),\r\n            checkLowStock()'
    );
}

// 3. Ensure fetchZohoItems definition
if (!code.includes('async function fetchZohoItems()')) {
    const fetchFunc = `\r\n    async function fetchZohoItems() {\r\n        try {\r\n            const token = localStorage.getItem('token');\r\n            const res = await fetch(\`\${window.API_URL}/products/zoho-items\`, {\r\n                headers: { 'Authorization': \`Bearer \${token}\` }\r\n            });\r\n            const data = await res.json();\r\n            if (data.success) {\r\n                state.zohoItems = data.items || [];\r\n            }\r\n        } catch (e) { console.error('Error fetching Zoho items:', e); }\r\n    }\r\n`;
    code = code.replace(
        'async function fetchProducts() {',
        fetchFunc + '\r\n    async function fetchProducts() {'
    );
}

// 4. Update product cards to display Zoho Linked pill
const oldCardBlock = `<p style="font-size:0.75rem; color:#64748b; margin-top:-2px;">#\${p.sku || 'No SKU'}</p>`;
const newCardBlock = `<div style="display:flex; align-items:center; gap:6px; margin-top:-2px;">\r\n                                <p style="font-size:0.75rem; color:#64748b; margin:0;">#\${p.sku || 'No SKU'}</p>\r\n                                \${p.zoho_item_id ? '<span style="font-size:0.65rem; background:#dcfce7; color:#166534; padding:1px 6px; border-radius:4px; font-weight:700;">Zoho Linked</span>' : '<span style="font-size:0.65rem; background:#fee2e2; color:#991b1b; padding:1px 6px; border-radius:4px; font-weight:700;">No Zoho</span>'}\r\n                            </div>`;

if (code.includes(oldCardBlock)) {
    code = code.replace(oldCardBlock, newCardBlock);
}

// 5. Replace add product form fields
const addTarget = `            <form id="productForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">\r\n                <div style="grid-column:1 / -1;">\r\n                    <label class="premium-label">Product Name</label>\r\n                    <input type="text" name="name" class="form-control-premium" required placeholder="e.g. Battery Sprayer 16L">\r\n                </div>\r\n                \r\n                <div>\r\n                    <label class="premium-label">Category</label>\r\n                    <select name="category_id" class="form-control-premium">\r\n                        <option value="">Choose Category...</option>\r\n                        \${catOptions}\r\n                    </select>\r\n                </div>\r\n                <div>\r\n                    <label class="premium-label">SKU (Auto-generated if empty)</label>\r\n                    <input type="text" name="sku" class="form-control-premium" placeholder="Leave empty for auto">\r\n                </div>`;

const addReplacement = `            <form id="productForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">\r\n                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem;">\r\n                    <label class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.5rem;">\r\n                        <span>🔗 Link with Zoho Item (Auto-fills Name & SKU)</span>\r\n                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">Optional</span>\r\n                    </label>\r\n                    <select id="addZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'add')" style="background:white; border-color:#86efac; font-weight:600;">\r\n                        <option value="">-- Select Zoho Books Item to Map --</option>\r\n                        \${(state.zohoItems || []).map(z => \`<option value="\${z.item_id}" data-name="\${z.name.replace(/"/g, '&quot;')}" data-sku="\${(z.sku || '').replace(/"/g, '&quot;')}" data-rate="\${z.rate || 0}">\${z.name} \${z.sku ? '[' + z.sku + ']' : ''}</option>\`).join('')}\r\n                    </select>\r\n                </div>\r\n\r\n                <div style="grid-column:1 / -1;">\r\n                    <label class="premium-label">Product Name</label>\r\n                    <input type="text" id="addProductNameInput" name="name" class="form-control-premium" required placeholder="e.g. Battery Sprayer 16L">\r\n                </div>\r\n                \r\n                <div>\r\n                    <label class="premium-label">Category</label>\r\n                    <select name="category_id" class="form-control-premium">\r\n                        <option value="">Choose Category...</option>\r\n                        \${catOptions}\r\n                    </select>\r\n                </div>\r\n                <div>\r\n                    <label class="premium-label">SKU (Zoho SKU)</label>\r\n                    <input type="text" id="addProductSkuInput" name="sku" class="form-control-premium" placeholder="Leave empty for auto">\r\n                </div>`;

if (code.includes(addTarget)) {
    code = code.replace(addTarget, addReplacement);
    console.log('✅ Add product modal replaced successfully');
} else {
    console.log('❌ Add product target not found');
}

// 6. Replace edit product form fields
const editTarget = `            <form id="editProductForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">\r\n                <div style="grid-column:1 / -1;">\r\n                    <label class="premium-label">Product Name</label>\r\n                    <input type="text" name="name" class="form-control-premium" required value="\${p.name}">\r\n                </div>\r\n                \r\n                <div>\r\n                    <label class="premium-label">Category</label>\r\n                    <select name="category_id" class="form-control-premium">\r\n                        <option value="">Choose Category...</option>\r\n                        \${catOptions}\r\n                    </select>\r\n                </div>\r\n                <div>\r\n                    <label class="premium-label">SKU</label>\r\n                    <input type="text" name="sku" class="form-control-premium" value="\${p.sku || ''}">\r\n                </div>`;

const editReplacement = `            <form id="editProductForm" style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; padding:0.5rem;">\r\n                <div style="grid-column:1 / -1; background:#f0fdf4; border:1.5px solid #86efac; border-radius:10px; padding:1rem;">\r\n                    <label class="premium-label" style="color:#166534; font-weight:800; display:flex; justify-content:space-between; margin-bottom:0.5rem;">\r\n                        <span>🔗 Linked Zoho Item (Auto-maps to Zoho Books)</span>\r\n                        <span style="font-size:0.75rem; color:#15803d; font-weight:600;">\${p.zoho_item_id ? '✅ Currently Linked' : '⚠️ Not Linked'}</span>\r\n                    </label>\r\n                    <select id="editZohoItemSelect" name="zoho_item_id" class="form-control-premium" onchange="window.onZohoItemSelectChange(this, 'edit')" style="background:white; border-color:#86efac; font-weight:600;">\r\n                        <option value="">-- Select Zoho Books Item to Map --</option>\r\n                        \${(state.zohoItems || []).map(z => {\r\n                            const isSel = (p.zoho_item_id && p.zoho_item_id === z.item_id);\r\n                            return \`<option value="\${z.item_id}" data-name="\${z.name.replace(/"/g, '&quot;')}" data-sku="\${(z.sku || '').replace(/"/g, '&quot;')}" data-rate="\${z.rate || 0}" \${isSel ? 'selected' : ''}>\${z.name} \${z.sku ? '[' + z.sku + ']' : ''}</option>\`;\r\n                        }).join('')}\r\n                    </select>\r\n                </div>\r\n\r\n                <div style="grid-column:1 / -1;">\r\n                    <label class="premium-label">Product Name</label>\r\n                    <input type="text" id="editProductNameInput" name="name" class="form-control-premium" required value="\${p.name}">\r\n                </div>\r\n                \r\n                <div>\r\n                    <label class="premium-label">Category</label>\r\n                    <select name="category_id" class="form-control-premium">\r\n                        <option value="">Choose Category...</option>\r\n                        \${catOptions}\r\n                    </select>\r\n                </div>\r\n                <div>\r\n                    <label class="premium-label">SKU (Zoho SKU)</label>\r\n                    <input type="text" id="editProductSkuInput" name="sku" class="form-control-premium" value="\${p.sku || ''}">\r\n                </div>`;

if (code.includes(editTarget)) {
    code = code.replace(editTarget, editReplacement);
    console.log('✅ Edit product modal replaced successfully');
} else {
    console.log('❌ Edit product target not found');
}

// 7. Ensure onZohoItemSelectChange handler exists
if (!code.includes('window.onZohoItemSelectChange =')) {
    code += `\r\nwindow.onZohoItemSelectChange = function(selectEl, mode) {\r\n    const opt = selectEl.options[selectEl.selectedIndex];\r\n    if (!opt || !opt.value) return;\r\n    const zSku = opt.dataset.sku;\r\n    const zName = opt.dataset.name;\r\n    const nameInput = document.getElementById(mode === 'add' ? 'addProductNameInput' : 'editProductNameInput');\r\n    const skuInput = document.getElementById(mode === 'add' ? 'addProductSkuInput' : 'editProductSkuInput');\r\n    if (skuInput && zSku) {\r\n        skuInput.value = zSku;\r\n    }\r\n    if (nameInput && mode === 'add' && !nameInput.value.trim()) {\r\n        nameInput.value = zName;\r\n    }\r\n};\r\n`;
}

fs.writeFileSync('./frontend/modules/admin/js/inventory.js', code, 'utf8');
console.log('Finished updating inventory.js');
