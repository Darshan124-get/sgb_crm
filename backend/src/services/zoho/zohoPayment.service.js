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
}

module.exports = new ZohoPaymentService();
