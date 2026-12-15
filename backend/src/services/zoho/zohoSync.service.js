const axios = require('axios');
const pool = require('../../config/db');
const zohoAuth = require('./zohoAuth.service');

class ZohoSyncService {
    constructor() {
        this.isSyncRunning = false;
        this.lastSyncAt = null;
        this.lastResult = {
            syncedAt: null,
            missingSalesOrderIds: [],
            missingSalesOrders: [],
            clearedContactsCount: 0,
            error: null
        };
    }

    /**
     * Reconciles CRM orders against Zoho Books Contacts & Sales Orders
     * using bulk list endpoints (rate-limit safe) with a mutex lock.
     */
    async reconcileAll({ force = false } = {}) {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) {
            return { ...this.lastResult, error: 'ZOHO_ORGANIZATION_ID not configured' };
        }

        // Prevent overlapping syncs / race conditions
        if (this.isSyncRunning) {
            return this.lastResult;
        }

        // Throttle to at most once every 10 seconds unless forced
        if (!force && this.lastSyncAt && (Date.now() - this.lastSyncAt) < 10000) {
            return this.lastResult;
        }

        this.isSyncRunning = true;
        try {
            const headers = await zohoAuth.getAuthHeaders();

            const [contactsRes, soRes] = await Promise.all([
                axios.get(`${zohoAuth.apiDomain}/contacts?organization_id=${orgId}&per_page=200`, { headers, timeout: 10000 }),
                axios.get(`${zohoAuth.apiDomain}/salesorders?organization_id=${orgId}&per_page=200`, { headers, timeout: 10000 })
            ]);

            const zohoContactIds = new Set(
                (contactsRes.data?.contacts || []).map(c => String(c.contact_id))
            );
            const zohoSoIds = new Set(
                (soRes.data?.salesorders || []).map(s => String(s.salesorder_id))
            );

            // 1. Clear stale zoho_contact_id if deleted in Zoho Books
            const [contactRows] = await pool.query(
                'SELECT DISTINCT zoho_contact_id FROM orders WHERE zoho_contact_id IS NOT NULL AND zoho_contact_id != ""'
            );
            let clearedContactsCount = 0;
            for (const row of contactRows) {
                if (!zohoContactIds.has(String(row.zoho_contact_id))) {
                    const [upd] = await pool.query(
                        'UPDATE orders SET zoho_contact_id = NULL WHERE zoho_contact_id = ?',
                        [row.zoho_contact_id]
                    );
                    clearedContactsCount += upd.affectedRows || 0;
                }
            }

            // 2. Identify Sales Orders in CRM whose zoho_salesorder_id no longer exists in Zoho Books
            const [soRows] = await pool.query(
                'SELECT order_id, sales_order_number, customer_name, phone, total_amount, zoho_salesorder_id FROM orders WHERE zoho_salesorder_id IS NOT NULL AND zoho_salesorder_id != ""'
            );
            const missingSalesOrders = soRows
                .filter(r => !zohoSoIds.has(String(r.zoho_salesorder_id)))
                .map(r => ({
                    order_id: r.order_id,
                    sales_order_number: r.sales_order_number,
                    customer_name: r.customer_name,
                    phone: r.phone,
                    total_amount: r.total_amount
                }));
            const missingSalesOrderIds = missingSalesOrders.map(r => r.order_id);

            this.lastSyncAt = Date.now();
            this.lastResult = {
                syncedAt: new Date(this.lastSyncAt).toISOString(),
                missingSalesOrderIds,
                missingSalesOrders,
                clearedContactsCount,
                error: null
            };
            return this.lastResult;
        } catch (err) {
            console.warn('[ZOHO SYNC] Reconciliation warning:', err.response?.data?.message || err.message);
            this.lastResult = {
                ...this.lastResult,
                error: err.response?.data?.message || err.message
            };
            return this.lastResult;
        } finally {
            this.isSyncRunning = false;
        }
    }
}

module.exports = new ZohoSyncService();
