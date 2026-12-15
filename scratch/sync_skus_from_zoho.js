const db = require('../backend/src/config/db');
const zohoAuth = require('../backend/src/services/zoho/zohoAuth.service');
const axios = require('../backend/node_modules/axios');

async function syncAllSkus() {
    const orgId = process.env.ZOHO_ORGANIZATION_ID;
    const headers = await zohoAuth.getAuthHeaders();
    let allZoho = [];
    for (let page = 1; page <= 3; page++) {
        const res = await axios.get(zohoAuth.apiDomain + '/items?organization_id=' + orgId + '&page=' + page + '&per_page=200', { headers });
        allZoho = allZoho.concat(res.data?.items || []);
    }
    const zohoMap = {};
    allZoho.forEach(z => {
        zohoMap[z.item_id] = z;
    });

    const [crmProducts] = await db.query('SELECT product_id, name, sku, zoho_item_id FROM products');
    console.log('--- Updating CRM SKUs from Zoho ---');
    for (const p of crmProducts) {
        if (p.zoho_item_id && zohoMap[p.zoho_item_id]) {
            const zItem = zohoMap[p.zoho_item_id];
            if (zItem.sku && zItem.sku.trim() !== '') {
                await db.query('UPDATE products SET sku = ? WHERE product_id = ?', [zItem.sku.trim(), p.product_id]);
                console.log(`Updated product ${p.product_id} (${p.name}): old SKU "${p.sku}" -> new SKU "${zItem.sku.trim()}"`);
            }
        }
    }

    const [updated] = await db.query('SELECT product_id, name, sku, zoho_item_id FROM products ORDER BY product_id ASC');
    console.log('\nFinal CRM Products:');
    console.log(updated);
    process.exit(0);
}

syncAllSkus();
