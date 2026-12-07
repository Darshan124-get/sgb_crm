/**
 * Zoho Webhook Service
 * Handles processing of real-time inbound webhooks from Zoho Books
 * - payment_created / payment_updated -> Auto updates CRM payments & order balance
 * - invoice_updated / invoice_status_updated -> Syncs invoice payment status
 * - invoice_voided / invoice_deleted -> Resets order in CRM back to pending_invoice
 */

const pool = require('../../config/db');

class ZohoWebhookService {
    /**
     * Main dispatcher for inbound Zoho Books webhook events
     * @param {Object} payload Zoho Webhook Body
     */
    async processWebhook(payload) {
        if (!payload || typeof payload !== 'object') {
            console.warn('[ZOHO WEBHOOK] Empty or invalid payload received');
            return { handled: false, reason: 'Invalid payload' };
        }

        console.log('[ZOHO WEBHOOK DISPATCH]', Object.keys(payload));

        // 1. Payment Events (customerpayment or payment object)
        const payment = payload.customerpayment || payload.payment;
        if (payment) {
            return await this.handlePaymentEvent(payment, payload.event_type || payload.action || 'payment_updated');
        }

        // 2. Invoice Events (invoice object)
        const invoice = payload.invoice;
        if (invoice) {
            return await this.handleInvoiceEvent(invoice, payload.event_type || payload.action || 'invoice_updated');
        }

        // 3. Fallback for generic JSON structure
        console.log('[ZOHO WEBHOOK UNHANDLED]', JSON.stringify(payload).substring(0, 200));
        return { handled: false, reason: 'No recognized entity in webhook payload' };
    }

    /**
     * Handle Customer Payment events from Zoho Books
     */
    async handlePaymentEvent(payment, eventType) {
        const paymentId = String(payment.payment_id || '');
        const paymentNumber = payment.payment_number || '';
        const amount = parseFloat(payment.amount || 0);
        const customerId = String(payment.customer_id || '');
        const paymentMode = payment.payment_mode || 'SBI Bank';
        const referenceNumber = payment.reference_number || payment.description || '';
        const paymentDate = payment.date || new Date().toISOString().split('T')[0];

        console.log(`[ZOHO WEBHOOK PAYMENT] ID: ${paymentId}, Number: ${paymentNumber}, Amount: ₹${amount}, Customer: ${customerId}`);

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Locate matching order(s) via invoice_id, reference, or customer_id
            let orderId = null;
            let appliedInvoiceId = null;

            if (Array.isArray(payment.invoices) && payment.invoices.length > 0) {
                appliedInvoiceId = payment.invoices[0].invoice_id;
            }

            if (appliedInvoiceId) {
                // Find order by zoho_invoice_id or zoho_bill_number
                const [orderRows] = await connection.query(`
                    SELECT o.order_id, o.total_amount, o.advance_amount, o.balance_amount
                    FROM orders o
                    LEFT JOIN invoices i ON o.order_id = i.order_id
                    WHERE i.zoho_invoice_id = ? OR o.zoho_bill_number = ?
                    LIMIT 1
                `, [appliedInvoiceId, appliedInvoiceId]);

                if (orderRows.length > 0) {
                    orderId = orderRows[0].order_id;
                }
            }

            // If not found via invoice, try matching by reference number (e.g. "CRM-PAY-123" or order_id)
            if (!orderId && referenceNumber) {
                const matchCrm = referenceNumber.match(/CRM-PAY-(\d+)/i) || referenceNumber.match(/Order\s*#?(\d+)/i);
                if (matchCrm) {
                    orderId = parseInt(matchCrm[1], 10);
                }
            }

            // Fallback: match most recent active order for this zoho_contact_id
            if (!orderId && customerId) {
                const [custOrder] = await connection.query(`
                    SELECT order_id FROM orders 
                    WHERE zoho_contact_id = ? 
                    ORDER BY order_id DESC LIMIT 1
                `, [customerId]);
                if (custOrder.length > 0) {
                    orderId = custOrder[0].order_id;
                }
            }

            if (!orderId) {
                console.warn(`[ZOHO WEBHOOK PAYMENT] No matching CRM order found for customer ${customerId}`);
                await connection.commit();
                return { handled: true, matched_order: false };
            }

            // Check if this payment already exists in CRM payments table
            const [existingPay] = await connection.query(`
                SELECT payment_id FROM payments 
                WHERE zoho_payment_id = ? OR (order_id = ? AND transaction_id = ?)
                LIMIT 1
            `, [paymentId, orderId, paymentNumber]);

            if (existingPay.length === 0 && amount > 0) {
                // Insert newly discovered payment from Zoho into CRM payments table
                await connection.query(`
                    INSERT INTO payments (
                        order_id, amount, payment_mode, payment_type, 
                        transaction_id, zoho_payment_id, payment_status, 
                        verified_by, verified_at, created_at
                    ) VALUES (?, ?, ?, 'direct_zoho_sync', ?, ?, 'verified', 1, CURRENT_TIMESTAMP, ?)
                `, [orderId, amount, paymentMode, paymentNumber || referenceNumber, paymentId, paymentDate]);

                console.log(`[ZOHO WEBHOOK PAYMENT] Inserted new payment record for Order #${orderId}`);
            }

            // Recalculate order total verified payments & balance_amount
            const [paySum] = await connection.query(`
                SELECT COALESCE(SUM(amount), 0) as total_verified 
                FROM payments 
                WHERE order_id = ? AND payment_status = 'verified'
            `, [orderId]);

            const [ordRow] = await connection.query(`
                SELECT total_amount, advance_amount FROM orders WHERE order_id = ?
            `, [orderId]);

            if (ordRow.length > 0) {
                const totalAmt = parseFloat(ordRow[0].total_amount || 0);
                const totalVerified = parseFloat(paySum[0].total_verified || 0);
                const newBalance = Math.max(0, totalAmt - totalVerified);

                await connection.query(`
                    UPDATE orders 
                    SET balance_amount = ?
                    WHERE order_id = ?
                `, [newBalance, orderId]);

                // Also update balance_due in invoices table if invoice exists
                await connection.query(`
                    UPDATE invoices 
                    SET balance_due = ?
                    WHERE order_id = ?
                `, [newBalance, orderId]);

                console.log(`[ZOHO WEBHOOK PAYMENT] Updated Order #${orderId}: Balance ₹${newBalance}`);
            }

            await connection.commit();
            return { handled: true, order_id: orderId, updated: true };
        } catch (err) {
            await connection.rollback();
            console.error('[ZOHO WEBHOOK PAYMENT ERROR]', err);
            throw err;
        } finally {
            connection.release();
        }
    }

    /**
     * Handle Invoice status changes, voiding, or deletion
     */
    async handleInvoiceEvent(invoice, eventType) {
        const invoiceId = String(invoice.invoice_id || '');
        const invoiceNumber = invoice.invoice_number || '';
        const invoiceStatus = (invoice.status || '').toLowerCase(); // paid, partially_paid, sent, void, overdue
        const balance = parseFloat(invoice.balance || 0);
        const total = parseFloat(invoice.total || 0);

        console.log(`[ZOHO WEBHOOK INVOICE] ID: ${invoiceId}, Number: ${invoiceNumber}, Status: ${invoiceStatus}, Balance: ₹${balance}`);

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Locate order by zoho_bill_number or zoho_invoice_id
            const [orderRows] = await connection.query(`
                SELECT o.order_id, o.order_status, o.total_amount 
                FROM orders o
                LEFT JOIN invoices i ON o.order_id = i.order_id
                WHERE o.zoho_bill_number = ? OR i.zoho_invoice_id = ?
                LIMIT 1
            `, [invoiceNumber, invoiceId]);

            if (orderRows.length === 0) {
                console.warn(`[ZOHO WEBHOOK INVOICE] No matching CRM order found for invoice ${invoiceNumber}`);
                await connection.commit();
                return { handled: true, matched_order: false };
            }

            const order = orderRows[0];
            const orderId = order.order_id;

            // Handle Void or Deleted Invoices
            if (invoiceStatus === 'void' || eventType.includes('delete') || eventType.includes('void')) {
                console.log(`[ZOHO WEBHOOK INVOICE VOIDED] Reverting CRM Order #${orderId} to pending_invoice...`);
                
                await connection.query(`
                    UPDATE orders 
                    SET order_status = 'approved',
                        zoho_bill_number = NULL
                    WHERE order_id = ?
                `, [orderId]);

                await connection.query(`
                    UPDATE invoices 
                    SET invoice_status = 'cancelled'
                    WHERE order_id = ? OR zoho_invoice_id = ?
                `, [orderId, invoiceId]);

                await connection.query(`
                    INSERT INTO invoice_logs (order_id, action, old_value, new_value, changed_by)
                    VALUES (?, 'ZOHO_INVOICE_VOIDED', ?, 'cancelled', 1)
                `, [orderId, invoiceNumber]);

            } else {
                // Update Invoice balance and order balance
                await connection.query(`
                    UPDATE orders 
                    SET balance_amount = ?
                    WHERE order_id = ?
                `, [balance, orderId]);

                await connection.query(`
                    UPDATE invoices 
                    SET balance_due = ?,
                        invoice_status = ?
                    WHERE order_id = ? OR zoho_invoice_id = ?
                `, [balance, invoiceStatus === 'paid' ? 'finalized' : 'finalized', orderId, invoiceId]);

                console.log(`[ZOHO WEBHOOK INVOICE UPDATED] Order #${orderId} Balance ₹${balance}`);
            }

            await connection.commit();
            return { handled: true, order_id: orderId, status: invoiceStatus };
        } catch (err) {
            await connection.rollback();
            console.error('[ZOHO WEBHOOK INVOICE ERROR]', err);
            throw err;
        } finally {
            connection.release();
        }
    }
}

module.exports = new ZohoWebhookService();
