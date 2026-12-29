/**
 * Zoho Payment Service
 * Handles two-way recording and sync of Customer Payments with Zoho Books
 */

const axios = require('axios');
const zohoAuth = require('./zohoAuth.service');
const pool = require('../../config/db');

class ZohoPaymentService {
    constructor() {
        // Default deposit bank account (State Bank of India OD-8435 or primary account)
        this.defaultAccountId = '3580403000000076099';
    }

    /**
     * Map CRM payment modes to standard Zoho Books payment modes
     */
    mapPaymentMode(crmMode) {
        if (!crmMode) return 'Cash';
        const modeLower = String(crmMode).toLowerCase();
        if (modeLower.includes('upi') || modeLower.includes('gpay') || modeLower.includes('phonepe') || modeLower.includes('paytm')) {
            return 'SBI Bank';
        }
        if (modeLower.includes('bank') || modeLower.includes('neft') || modeLower.includes('rtgs') || modeLower.includes('transfer')) {
            return 'SBI Bank';
        }
        if (modeLower.includes('cheque') || modeLower.includes('check')) {
            return 'Cheque';
        }
        return 'Cash';
    }

    /**
     * Record a customer payment in Zoho Books for an invoice
     * @param {Object} paymentData
     * @param {string|number} paymentData.customer_id Zoho Contact ID
     * @param {number} paymentData.amount
     * @param {string} [paymentData.payment_mode]
     * @param {string} [paymentData.reference_number]
     * @param {string} [paymentData.date] YYYY-MM-DD
     * @param {string} [paymentData.description]
     * @param {string|number} [paymentData.invoice_id] Zoho Invoice ID
     */
    async recordPayment(paymentData) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');

        const headers = await zohoAuth.getAuthHeaders();
        const date = paymentData.date || new Date().toISOString().split('T')[0];
        const amount = parseFloat(paymentData.amount) || 0;

        if (!paymentData.customer_id) {
            throw new Error('customer_id is required to record payment in Zoho Books');
        }
        if (amount <= 0) {
            throw new Error('Payment amount must be greater than zero');
        }

        const payload = {
            customer_id: String(paymentData.customer_id),
            payment_mode: this.mapPaymentMode(paymentData.payment_mode),
            amount: amount,
            date: date,
            reference_number: (paymentData.reference_number || '').trim(),
            description: (paymentData.description || 'Payment recorded via SGB CRM').trim(),
            account_id: paymentData.account_id || this.defaultAccountId
        };

        // If specific Zoho Invoice ID is linked, apply payment to invoice
        if (paymentData.invoice_id) {
            payload.invoices = [
                {
                    invoice_id: String(paymentData.invoice_id),
                    amount_applied: amount
                }
            ];
        }

        console.log(`[ZOHO PAYMENT] Recording payment of ₹${amount} for Customer ${paymentData.customer_id}...`);

        try {
            const response = await axios.post(
                `${zohoAuth.apiDomain}/customerpayments?organization_id=${orgId}`,
                payload,
                { headers }
            );

            if (response.data?.code === 0 && response.data?.payment) {
                console.log(`[ZOHO PAYMENT SUCCESS] Payment #${response.data.payment.payment_number} created (ID: ${response.data.payment.payment_id})`);
                return {
                    success: true,
                    payment: response.data.payment
                };
            } else {
                throw new Error(response.data?.message || 'Unknown response from Zoho Books Payments API');
            }
        } catch (err) {
            const errMsg = err.response?.data?.message || err.message;
            console.error('[ZOHO PAYMENT ERROR]', errMsg);
            throw new Error(`Zoho Books Payment Error: ${errMsg}`);
        }
    }

    /**
     * Record payment automatically upon verification in CRM
     * @param {number} paymentId Local CRM payment_id from `payments` table
     */
    async syncVerifiedPaymentToZoho(paymentId) {
        try {
            const [rows] = await pool.query(`
                SELECT p.*, o.zoho_contact_id, o.zoho_bill_number, i.zoho_invoice_id
                FROM payments p
                JOIN orders o ON p.order_id = o.order_id
                LEFT JOIN invoices i ON o.order_id = i.order_id AND i.invoice_status = 'finalized'
                WHERE p.payment_id = ?
            `, [paymentId]);

            if (rows.length === 0) {
                console.warn(`[ZOHO PAYMENT SYNC] Payment #${paymentId} not found`);
                return null;
            }

            const rec = rows[0];
            if (!rec.zoho_contact_id) {
                console.warn(`[ZOHO PAYMENT SYNC] Order #${rec.order_id} has no zoho_contact_id yet. Skipping Zoho payment sync.`);
                return null;
            }

            const paymentData = {
                customer_id: rec.zoho_contact_id,
                amount: parseFloat(rec.amount),
                payment_mode: rec.payment_mode || 'Cash',
                reference_number: rec.transaction_id || rec.reference_no || `CRM-PAY-${paymentId}`,
                description: `SGB CRM Order #${rec.order_id} Payment (Ref: ${rec.payment_id})`,
                invoice_id: rec.zoho_invoice_id || null
            };

            const result = await this.recordPayment(paymentData);

            if (result && result.payment) {
                // Save zoho_payment_id back to CRM payments table
                try {
                    await pool.query(
                        'UPDATE payments SET zoho_payment_id = ? WHERE payment_id = ?',
                        [result.payment.payment_id, paymentId]
                    );
                } catch (colErr) {
                    // Column might not exist yet; silently continue
                }
            }

            return result;
        } catch (err) {
            console.error(`[ZOHO PAYMENT SYNC ERROR] Failed for payment #${paymentId}:`, err.message);
            // Non-blocking: log but don't fail CRM verification
            return { success: false, error: err.message };
        }
    }

    /**
     * Get cached metadata for Payments Received (Deposit To accounts, Payment Modes, TDS accounts, Next Payment #)
     */
    async getMeta() {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');

        const now = Date.now();
        if (this._metaCache && (now - this._metaCacheTime < 5 * 60 * 1000)) {
            return this._metaCache;
        }

        const headers = await zohoAuth.getAuthHeaders();
        const [accountsRes, paymentsRes] = await Promise.allSettled([
            axios.get(`${zohoAuth.apiDomain}/chartofaccounts?organization_id=${orgId}&filter_by=AccountType.All`, { headers }),
            axios.get(`${zohoAuth.apiDomain}/customerpayments?organization_id=${orgId}&per_page=1&sort_column=created_time&sort_order=D`, { headers })
        ]);

        let depositAccounts = [];
        let tdsAccounts = [];
        if (accountsRes.status === 'fulfilled' && accountsRes.value.data?.chartofaccounts) {
            const allAccounts = accountsRes.value.data.chartofaccounts;
            depositAccounts = allAccounts
                .filter(a => ['bank', 'cash', 'other_current_asset'].includes(a.account_type) && a.is_active)
                .map(a => ({ account_id: a.account_id, account_name: a.account_name, account_type: a.account_type }));
            tdsAccounts = allAccounts
                .filter(a => ['other_current_liability', 'tax', 'other_current_asset'].includes(a.account_type) && a.is_active && /tds|tax/i.test(a.account_name))
                .map(a => ({ account_id: a.account_id, account_name: a.account_name }));
        }

        if (depositAccounts.length === 0) {
            depositAccounts = [
                { account_id: this.defaultAccountId, account_name: 'SBI Investment A/c-3273', account_type: 'bank' },
                { account_id: 'petty_cash', account_name: 'Petty Cash', account_type: 'cash' }
            ];
        }

        let nextPaymentNumber = '5775';
        if (paymentsRes.status === 'fulfilled' && paymentsRes.value.data?.customerpayments?.length > 0) {
            const lastNum = paymentsRes.value.data.customerpayments[0].payment_number;
            const parsed = parseInt(String(lastNum).replace(/\D/g, ''), 10);
            if (!isNaN(parsed)) nextPaymentNumber = String(parsed + 1);
        }

        const paymentModes = ['SBI Bank', 'Cash', 'Cheque', 'Bank Transfer', 'UPI / QR', 'Credit Card', 'Bank Remittance'];

        this._metaCache = { depositAccounts, tdsAccounts, paymentModes, nextPaymentNumber };
        this._metaCacheTime = now;
        return this._metaCache;
    }

    /**
     * List customer payments from Zoho Books
     */
    async listPayments(params = {}) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const query = new URLSearchParams({
            organization_id: orgId,
            page: params.page || 1,
            per_page: params.per_page || 50
        });
        if (params.customer_id) query.append('customer_id', params.customer_id);
        if (params.search_text) query.append('search_text', params.search_text);

        const response = await axios.get(`${zohoAuth.apiDomain}/customerpayments?${query.toString()}`, { headers });
        return response.data?.customerpayments || [];
    }

    /**
     * Get unpaid / sent invoices for a customer
     */
    async getUnpaidInvoices(customerId, dateFrom = '', dateTo = '') {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const query = new URLSearchParams({
            organization_id: orgId,
            customer_id: String(customerId),
            status: 'unpaid',
            per_page: 200
        });
        if (dateFrom) query.append('date_start', dateFrom);
        if (dateTo) query.append('date_end', dateTo);

        const response = await axios.get(`${zohoAuth.apiDomain}/invoices?${query.toString()}`, { headers });
        return (response.data?.invoices || []).map(inv => ({
            invoice_id: inv.invoice_id,
            invoice_number: inv.invoice_number,
            date: inv.date,
            total: parseFloat(inv.total || 0),
            balance: parseFloat(inv.balance || 0),
            status: inv.status
        }));
    }

    /**
     * Create a full Zoho Books Customer Payment (Invoice Payment or Customer Advance)
     */
    async createFullPayment(data) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const payload = {
            customer_id: String(data.customer_id),
            payment_mode: data.payment_mode || 'SBI Bank',
            amount: parseFloat(data.amount) || 0,
            date: data.payment_date || new Date().toISOString().split('T')[0],
            reference_number: (data.reference_number || '').trim(),
            description: (data.notes || '').trim(),
            account_id: data.deposit_to_account_id || this.defaultAccountId
        };

        if (data.payment_number) payload.payment_number = String(data.payment_number);
        if (parseFloat(data.bank_charges) > 0) payload.bank_charges = parseFloat(data.bank_charges);

        if (data.tds_deducted && parseFloat(data.tds_amount) > 0) {
            payload.tax_account_id = data.tds_tax_account_id || undefined;
            payload.tds_amount = parseFloat(data.tds_amount);
        }

        if (data.payment_type === 'customer_advance') {
            payload.is_advance_payment = true;
            if (data.place_of_supply) payload.place_of_supply = data.place_of_supply;
            if (data.description_of_supply) payload.description_of_supply = data.description_of_supply;
            if (data.tax_id) payload.tax_id = data.tax_id;
        } else if (Array.isArray(data.invoices) && data.invoices.length > 0) {
            payload.invoices = data.invoices
                .filter(inv => parseFloat(inv.amount_applied) > 0)
                .map(inv => ({
                    invoice_id: String(inv.invoice_id),
                    amount_applied: parseFloat(inv.amount_applied)
                }));
        }

        const response = await axios.post(
            `${zohoAuth.apiDomain}/customerpayments?organization_id=${orgId}`,
            payload,
            { headers }
        );

        if (response.data?.code === 0 && response.data?.payment) {
            this._metaCache = null; // invalidate next payment # cache
            return response.data.payment;
        }
        throw new Error(response.data?.message || 'Zoho Books Payment creation failed');
    }

    /**
     * Update an existing Zoho Books Customer Payment
     */
    async updatePayment(zohoPaymentId, data) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const payload = {
            customer_id: String(data.customer_id),
            payment_mode: data.payment_mode || 'SBI Bank',
            amount: parseFloat(data.amount) || 0,
            date: data.payment_date || new Date().toISOString().split('T')[0],
            reference_number: (data.reference_number || '').trim(),
            description: (data.notes || '').trim(),
            account_id: data.deposit_to_account_id || this.defaultAccountId
        };
        if (parseFloat(data.bank_charges) > 0) payload.bank_charges = parseFloat(data.bank_charges);
        if (Array.isArray(data.invoices) && data.invoices.length > 0) {
            payload.invoices = data.invoices
                .filter(inv => parseFloat(inv.amount_applied) > 0)
                .map(inv => ({
                    invoice_id: String(inv.invoice_id),
                    amount_applied: parseFloat(inv.amount_applied)
                }));
        }

        const response = await axios.put(
            `${zohoAuth.apiDomain}/customerpayments/${zohoPaymentId}?organization_id=${orgId}`,
            payload,
            { headers }
        );
        if (response.data?.code === 0 && response.data?.payment) {
            return response.data.payment;
        }
        throw new Error(response.data?.message || 'Zoho Books Payment update failed');
    }

    /**
     * Delete a Zoho Books Customer Payment
     */
    async deletePayment(zohoPaymentId) {
        const orgId = zohoAuth.organizationId || process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) throw new Error('ZOHO_ORGANIZATION_ID is not configured');
        const headers = await zohoAuth.getAuthHeaders();

        const response = await axios.delete(
            `${zohoAuth.apiDomain}/customerpayments/${zohoPaymentId}?organization_id=${orgId}`,
            { headers }
        );
        if (response.data?.code === 0) {
            return true;
        }
        throw new Error(response.data?.message || 'Zoho Books Payment deletion failed');
    }
}

module.exports = new ZohoPaymentService();
