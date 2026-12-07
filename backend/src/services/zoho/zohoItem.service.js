const axios = require('axios');
const zohoAuth = require('./zohoAuth.service');
const pool = require('../../config/db');

class ZohoItemService {
    /**
     * Fetch all active items from Zoho Books (paginated)
     */
    async fetchZohoItems() {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is missing');

        const headers = await zohoAuth.getAuthHeaders();
        let page = 1;
        let hasMore = true;
        const allItems = [];

        while (hasMore && page <= 10) { // Safety cap of 10 pages (2000 items)
            const res = await axios.get(
                `${zohoAuth.apiDomain}/items?organization_id=${orgId}&page=${page}&per_page=200`,
                { headers }
            );

            const items = res.data?.items || [];
            allItems.push(...items);

            hasMore = res.data?.page_context?.has_more_page || false;
            page++;
        }

        return allItems;
    }

    /**
     * Normalize string for fuzzy matching (remove dashes, spaces, casing)
     */
    cleanStr(str) {
        if (!str) return '';
        return str.toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    /**
     * Sync Zoho Items catalogue into local products table
     */
    async syncCatalogueWithZoho() {
        console.log('[ZOHO ITEMS] Starting catalogue sync...');
        const zohoItems = await this.fetchZohoItems();
        console.log(`[ZOHO ITEMS] Retrieved ${zohoItems.length} items from Zoho Books.`);

        const [localProducts] = await pool.query('SELECT product_id, name, sku, hsn_code, zoho_item_id, gst_rate FROM products');
        
        let updatedCount = 0;
        let matchedCount = 0;

        for (const p of localProducts) {
            const pCleanName = this.cleanStr(p.name);
            const pCleanSku = this.cleanStr(p.sku);

            // Match against zohoItems
            const match = zohoItems.find(z => {
                if (p.zoho_item_id && p.zoho_item_id === z.item_id) return true;
                const zCleanName = this.cleanStr(z.name);
                const zCleanSku = this.cleanStr(z.sku);

                if (zCleanSku && pCleanSku && (zCleanSku === pCleanSku || pCleanSku.includes(zCleanSku) || zCleanSku.includes(pCleanSku))) {
                    return true;
                }
                if (zCleanName && pCleanName && (zCleanName === pCleanName || zCleanName.includes(pCleanName) || pCleanName.includes(zCleanName))) {
                    return true;
                }
                return false;
            });

            if (match) {
                matchedCount++;
                const zItemId = match.item_id;
                const hsn = match.hsn_or_sac || '';
                const taxPct = parseFloat(match.tax_percentage) || 5;

                const needsUpdate = 
                    p.zoho_item_id !== zItemId ||
                    (!p.hsn_code && hsn) ||
                    (p.gst_rate !== taxPct);

                if (needsUpdate) {
                    await pool.query(
                        `UPDATE products 
                         SET zoho_item_id = ?, 
                             hsn_code = COALESCE(NULLIF(hsn_code, ''), ?), 
                             gst_rate = ?
                         WHERE product_id = ?`,
                        [zItemId, hsn, taxPct, p.product_id]
                    );
                    updatedCount++;
                    console.log(`[ZOHO ITEMS] Linked Product "${p.name}" (ID ${p.product_id}) -> Zoho Item "${match.name}" (${zItemId})`);
                }
            }
        }

        console.log(`[ZOHO ITEMS] Sync complete. Matched: ${matchedCount}, Updated: ${updatedCount}`);
        return {
            total_zoho_items: zohoItems.length,
            matched: matchedCount,
            updated: updatedCount
        };
    }

    /**
     * Pull live stock levels from Zoho Books for all mapped products and update CRM inventory
     */
    async syncLiveStockFromZoho() {
        console.log('[ZOHO ITEMS] Pulling live stock from Zoho Books...');
        const zohoItems = await this.fetchZohoItems();
        const zohoStockMap = {};

        zohoItems.forEach(item => {
            if (item.item_id) {
                // actual_available_stock or available_stock or stock_on_hand
                const stock = item.actual_available_stock !== undefined ? parseFloat(item.actual_available_stock) :
                              (item.available_stock !== undefined ? parseFloat(item.available_stock) : parseFloat(item.stock_on_hand || 0));
                zohoStockMap[item.item_id] = {
                    stock_on_hand: parseFloat(item.stock_on_hand || 0),
                    available_stock: isNaN(stock) ? 0 : stock
                };
            }
        });

        const [products] = await pool.query('SELECT product_id, name, zoho_item_id FROM products WHERE zoho_item_id IS NOT NULL');
        let updatedCount = 0;

        for (const p of products) {
            const zohoStock = zohoStockMap[p.zoho_item_id];
            if (zohoStock !== undefined) {
                // Update or Insert into CRM inventory table
                await pool.query(`
                    INSERT INTO inventory (product_id, current_stock, reserved_stock, last_updated)
                    VALUES (?, ?, 0, NOW())
                    ON DUPLICATE KEY UPDATE 
                        current_stock = ?,
                        last_updated = NOW()
                `, [p.product_id, zohoStock.available_stock, zohoStock.available_stock]);
                updatedCount++;
            }
        }

        console.log(`[ZOHO ITEMS] Live stock sync finished. Updated ${updatedCount} products.`);
        return {
            success: true,
            total_zoho_items: zohoItems.length,
            synced_products: updatedCount
        };
    }
}

module.exports = new ZohoItemService();
