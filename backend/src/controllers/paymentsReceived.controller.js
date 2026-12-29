const pool = require('../config/db');
const zohoPaymentService = require('../services/zoho/zohoPayment.service');

/**
 * Get metadata for Payments Received form (Deposit To accounts, Payment Modes, TDS accounts, Next Payment #)
 */
const getMeta = async (req, res) => {
    try {
        const meta = await zohoPaymentService.getMeta();
        res.json({ success: true, ...meta });
    } catch (err) {
        console.error('[PAYMENTS RECEIVED META ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Get unpaid/sent invoices for a Zoho customer
 */
const getUnpaidInvoices = async (req, res) => {
    try {
        const { customerId } = req.params;
        const { dateFrom, dateTo } = req.query;
        const invoices = await zohoPaymentService.getUnpaidInvoices(customerId, dateFrom, dateTo);
        res.json({ success: true, invoices });
    } catch (err) {
        console.error('[UNPAID INVOICES ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * List all Payments Received from local DB (with optional search & status filter)
 */
const listPaymentsReceived = async (req, res) => {
    try {
        const { status, search, payment_type } = req.query;
        let sql = 'SELECT * FROM zoho_payments_received WHERE 1=1';
        const params = [];

        if (status && status !== 'all') {
            sql += ' AND status = ?';
            params.push(status);
        }
        if (payment_type && payment_type !== 'all') {
            sql += ' AND payment_type = ?';
            params.push(payment_type);
        }
        if (search) {
            sql += ' AND (customer_name LIKE ? OR payment_number LIKE ? OR reference_number LIKE ?)';
            const term = `%${search}%`;
            params.push(term, term, term);
        }
        sql += ' ORDER BY payment_date DESC, id DESC LIMIT 200';

        const [rows] = await pool.query(sql, params);
        res.json({ success: true, payments: rows });
    } catch (err) {
        console.error('[LIST PAYMENTS RECEIVED ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Get single Payment Received by ID
 */
const getPaymentReceivedById = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM zoho_payments_received WHERE id = ?', [req.params.id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Payment record not found' });
        }
        res.json({ success: true, payment: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Create Payment Received (Save as Draft or Save as Paid + Sync to Zoho Books)
 */
const createPaymentReceived = async (req, res) => {
    try {
        const data = req.body;
        const isDraft = data.status === 'draft';
        const paymentType = data.payment_type === 'customer_advance' ? 'customer_advance' : 'invoice_payment';
        const amount = parseFloat(data.amount) || 0;

        if (!data.customer_id) {
            return res.status(400).json({ success: false, message: 'Customer Name is required' });
        }
        if (!isDraft && amount <= 0) {
            return res.status(400).json({ success: false, message: 'Amount Received must be greater than 0' });
        }
        if (!isDraft && paymentType === 'customer_advance' && !data.place_of_supply) {
            return res.status(400).json({ success: false, message: 'Place of Supply is required for Customer Advance' });
        }

        const invoices = Array.isArray(data.invoices) ? data.invoices : [];
        const amountUsed = invoices.reduce((sum, inv) => sum + (parseFloat(inv.amount_applied) || 0), 0);
        if (paymentType === 'invoice_payment' && amountUsed > amount + 0.01) {
            return res.status(400).json({ success: false, message: 'Total applied invoice amount cannot exceed Amount Received' });
        }
        const amountRefunded = parseFloat(data.amount_refunded) || 0;
        const amountInExcess = Math.max(0, amount - amountUsed - amountRefunded);

        let zohoPaymentId = null;
        let paymentNumber = data.payment_number || '';
        let syncStatus = isDraft ? 'draft' : 'pending';
        let syncError = null;

        if (!isDraft) {
            try {
                const zohoRes = await zohoPaymentService.createFullPayment(data);
                zohoPaymentId = zohoRes.payment_id;
                paymentNumber = zohoRes.payment_number || paymentNumber;
                syncStatus = 'synced';
            } catch (zohoErr) {
                syncStatus = 'failed';
                syncError = zohoErr.message;
                console.error('[ZOHO CREATE PAYMENT SYNC FAILED]', zohoErr.message);
            }
        }

        const [result] = await pool.query(
            `INSERT INTO zoho_payments_received (
                zoho_payment_id, payment_number, customer_id, customer_name, payment_type, status,
                amount, bank_charges, payment_date, payment_mode, deposit_to_account_id, deposit_to_account_name,
                reference_number, advance_received, tds_deducted, tds_tax_account_id, tds_amount,
                place_of_supply, gst_treatment, description_of_supply, tax_id,
                invoices_json, amount_used_for_payments, amount_refunded, amount_in_excess,
                notes, attachments_json, sync_status, sync_error, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                zohoPaymentId,
                paymentNumber,
                String(data.customer_id),
                data.customer_name || '',
                paymentType,
                isDraft ? 'draft' : 'paid',
                amount,
                parseFloat(data.bank_charges) || 0,
                data.payment_date || new Date().toISOString().split('T')[0],
                data.payment_mode || 'SBI Bank',
                data.deposit_to_account_id || null,
                data.deposit_to_account_name || null,
                data.reference_number || null,
                parseFloat(data.advance_received) || 0,
                data.tds_deducted ? 1 : 0,
                data.tds_tax_account_id || null,
                parseFloat(data.tds_amount) || 0,
                data.place_of_supply || null,
                data.gst_treatment || 'Consumer',
                data.description_of_supply || null,
                data.tax_id || null,
                JSON.stringify(invoices),
                amountUsed,
                amountRefunded,
                amountInExcess,
                data.notes || null,
                JSON.stringify(data.attachments || []),
                syncStatus,
                syncError,
                req.user?.user_id || null
            ]
        );

        res.status(201).json({
            success: true,
            id: result.insertId,
            zoho_payment_id: zohoPaymentId,
            sync_status: syncStatus,
            sync_error: syncError
        });
    } catch (err) {
        console.error('[CREATE PAYMENT RECEIVED ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Update Payment Received (and sync to Zoho if applicable)
 */
const updatePaymentReceived = async (req, res) => {
    try {
        const { id } = req.params;
        const data = req.body;
        const [existingRows] = await pool.query('SELECT * FROM zoho_payments_received WHERE id = ?', [id]);
        if (existingRows.length === 0) {
            return res.status(404).json({ success: false, message: 'Payment record not found' });
        }
        const existing = existingRows[0];
        const isDraft = data.status === 'draft';
        const amount = parseFloat(data.amount) || 0;
        const invoices = Array.isArray(data.invoices) ? data.invoices : [];
        const amountUsed = invoices.reduce((sum, inv) => sum + (parseFloat(inv.amount_applied) || 0), 0);
        const amountRefunded = parseFloat(data.amount_refunded) || 0;
        const amountInExcess = Math.max(0, amount - amountUsed - amountRefunded);

        let zohoPaymentId = existing.zoho_payment_id;
        let syncStatus = isDraft ? 'draft' : existing.sync_status;
        let syncError = null;

        if (!isDraft) {
            try {
                if (zohoPaymentId) {
                    await zohoPaymentService.updatePayment(zohoPaymentId, data);
                } else {
                    const zohoRes = await zohoPaymentService.createFullPayment(data);
                    zohoPaymentId = zohoRes.payment_id;
                }
                syncStatus = 'synced';
            } catch (zohoErr) {
                syncStatus = 'failed';
                syncError = zohoErr.message;
            }
        }

        await pool.query(
            `UPDATE zoho_payments_received SET
                zoho_payment_id = ?, payment_number = ?, customer_id = ?, customer_name = ?, payment_type = ?, status = ?,
                amount = ?, bank_charges = ?, payment_date = ?, payment_mode = ?, deposit_to_account_id = ?, deposit_to_account_name = ?,
                reference_number = ?, advance_received = ?, tds_deducted = ?, tds_tax_account_id = ?, tds_amount = ?,
                place_of_supply = ?, invoices_json = ?, amount_used_for_payments = ?, amount_refunded = ?, amount_in_excess = ?,
                notes = ?, sync_status = ?, sync_error = ?
            WHERE id = ?`,
            [
                zohoPaymentId,
                data.payment_number || existing.payment_number,
                String(data.customer_id),
                data.customer_name || existing.customer_name,
                data.payment_type || existing.payment_type,
                isDraft ? 'draft' : 'paid',
                amount,
                parseFloat(data.bank_charges) || 0,
                data.payment_date || existing.payment_date,
                data.payment_mode || existing.payment_mode,
                data.deposit_to_account_id || existing.deposit_to_account_id,
                data.deposit_to_account_name || existing.deposit_to_account_name,
                data.reference_number || null,
                parseFloat(data.advance_received) || 0,
                data.tds_deducted ? 1 : 0,
                data.tds_tax_account_id || null,
                parseFloat(data.tds_amount) || 0,
                data.place_of_supply || null,
                JSON.stringify(invoices),
                amountUsed,
                amountRefunded,
                amountInExcess,
                data.notes || null,
                syncStatus,
                syncError,
                id
            ]
        );

        res.json({ success: true, zoho_payment_id: zohoPaymentId, sync_status: syncStatus, sync_error: syncError });
    } catch (err) {
        console.error('[UPDATE PAYMENT RECEIVED ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Delete Payment Received (and delete from Zoho Books if synced)
 */
const deletePaymentReceived = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query('SELECT zoho_payment_id FROM zoho_payments_received WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Payment record not found' });
        }

        if (rows[0].zoho_payment_id) {
            try {
                await zohoPaymentService.deletePayment(rows[0].zoho_payment_id);
            } catch (zohoErr) {
                console.warn('[ZOHO DELETE PAYMENT WARNING]', zohoErr.message);
            }
        }

        await pool.query('DELETE FROM zoho_payments_received WHERE id = ?', [id]);
        res.json({ success: true, message: 'Payment deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Sync recent payments from Zoho Books into local DB
 */
const syncFromZoho = async (req, res) => {
    try {
        const zohoPayments = await zohoPaymentService.listPayments({ per_page: 50 });
        let syncedCount = 0;

        for (const zp of zohoPayments) {
            await pool.query(
                `INSERT INTO zoho_payments_received (
                    zoho_payment_id, payment_number, customer_id, customer_name, payment_type, status,
                    amount, bank_charges, payment_date, payment_mode, deposit_to_account_id, deposit_to_account_name,
                    reference_number, amount_used_for_payments, amount_in_excess, notes, sync_status
                ) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
                ON DUPLICATE KEY UPDATE
                    payment_number = VALUES(payment_number),
                    amount = VALUES(amount),
                    payment_date = VALUES(payment_date),
                    payment_mode = VALUES(payment_mode),
                    reference_number = VALUES(reference_number),
                    sync_status = 'synced'`,
                [
                    zp.payment_id,
                    zp.payment_number,
                    zp.customer_id,
                    zp.customer_name || '',
                    zp.is_advance_payment ? 'customer_advance' : 'invoice_payment',
                    parseFloat(zp.amount || 0),
                    parseFloat(zp.bank_charges || 0),
                    zp.date,
                    zp.payment_mode || 'Cash',
                    zp.account_id || null,
                    zp.account_name || null,
                    zp.reference_number || null,
                    parseFloat(zp.amount || 0) - parseFloat(zp.unused_amount || 0),
                    parseFloat(zp.unused_amount || 0),
                    zp.description || null
                ]
            );
            syncedCount++;
        }

        res.json({ success: true, syncedCount });
    } catch (err) {
        console.error('[SYNC FROM ZOHO ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = {
    getMeta,
    getUnpaidInvoices,
    listPaymentsReceived,
    getPaymentReceivedById,
    createPaymentReceived,
    updatePaymentReceived,
    deletePaymentReceived,
    syncFromZoho
};
