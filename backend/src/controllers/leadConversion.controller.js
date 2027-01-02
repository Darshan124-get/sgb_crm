const pool = require('../config/db');
const whatsappService = require('../services/whatsapp.service');

/**
 * Auto-save Quick Order Conversion draft state
 */
const saveConversionDraft = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            decision_engine_state,
            score,
            customer_name,
            village,
            interested_product,
            requirement_details
        } = req.body;

        const updates = ['decision_engine_state = ?'];
        const params = [JSON.stringify(decision_engine_state || {})];

        if (score && ['hot', 'warm', 'cold'].includes(score.toLowerCase())) {
            updates.push('score = ?');
            params.push(score.toLowerCase());
        }
        if (customer_name !== undefined && customer_name !== '') {
            updates.push('customer_name = ?');
            params.push(customer_name);
        }
        if (village !== undefined && village !== '') {
            updates.push('village = ?');
            params.push(village);
        }
        if (interested_product !== undefined && interested_product !== '') {
            updates.push('interested_product = ?');
            params.push(interested_product);
        }
        if (requirement_details !== undefined && requirement_details !== '') {
            updates.push('requirement_details = ?');
            params.push(requirement_details);
        }

        params.push(id);
        await pool.query(`UPDATE leads SET ${updates.join(', ')} WHERE lead_id = ?`, params);
        res.json({ success: true });
    } catch (err) {
        console.error('[SAVE CONVERSION DRAFT ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Schedule Follow-up from Quick Order Conversion
 */
const scheduleConversionFollowup = async (req, res) => {
    try {
        const { id } = req.params;
        const { next_followup_date, notes, decision_engine_state } = req.body;
        if (!next_followup_date) {
            return res.status(400).json({ success: false, message: 'Follow-up date & time is required' });
        }

        await pool.query(
            `UPDATE leads SET status = 'followup', next_followup_date = ?, reminders_enabled = 1, lost_notes = ?, decision_engine_state = ? WHERE lead_id = ?`,
            [next_followup_date.replace('T', ' '), notes || null, JSON.stringify(decision_engine_state || {}), id]
        );
        res.json({ success: true, message: 'Follow-up scheduled' });
    } catch (err) {
        console.error('[SCHEDULE FOLLOWUP ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Close Lead as Not Interested
 */
const closeConversionLead = async (req, res) => {
    try {
        const { id } = req.params;
        const { remarks, decision_engine_state } = req.body;
        if (!remarks) {
            return res.status(400).json({ success: false, message: 'Remark note is required' });
        }

        await pool.query(
            `UPDATE leads SET status = 'not_interested', score = 'cold', lost_reason = ?, lost_notes = ?, decision_engine_state = ? WHERE lead_id = ?`,
            [remarks.slice(0, 250), remarks, JSON.stringify(decision_engine_state || {}), id]
        );
        res.json({ success: true, message: 'Lead closed as Not Interested' });
    } catch (err) {
        console.error('[CLOSE LEAD ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Confirm & Create Order from Quick Order Conversion
 */
const createConversionOrder = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id } = req.params;
        const {
            customer_name,
            phone,
            street,
            area,
            landmark,
            taluk,
            district,
            state,
            pincode,
            delivery_type,
            items,
            total_amount,
            discount,
            advance_amount,
            balance_amount,
            interested_product,
            requirement_details,
            decision_engine_state
        } = req.body;

        if (!Array.isArray(items) || items.length === 0) {
            conn.release();
            return res.status(400).json({ success: false, message: 'At least one product is required' });
        }

        await conn.beginTransaction();

        const fullAddress = [street, area, landmark, taluk].filter(Boolean).join(', ');
        const [orderRes] = await conn.query(
            `INSERT INTO orders (
                order_source, lead_id, customer_name, phone, address, street, area, landmark,
                taluk, district, state, pincode, delivery_type, order_status, created_by,
                total_amount, discount, advance_amount, balance_amount
            ) VALUES ('lead', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ordered', ?, ?, ?, ?, ?)`,
            [
                id,
                customer_name || 'Customer',
                phone || '',
                fullAddress,
                street || null,
                area || null,
                landmark || null,
                taluk || null,
                district || null,
                state || 'Karnataka',
                pincode || null,
                delivery_type || 'Post',
                req.user?.user_id || req.user?.id || null,
                parseFloat(total_amount) || 0,
                parseFloat(discount) || 0,
                parseFloat(advance_amount) || 0,
                parseFloat(balance_amount) || 0
            ]
        );

        const orderId = orderRes.insertId;
        for (const item of items) {
            await conn.query(
                `INSERT INTO order_items (order_id, product_id, quantity, price, total_price) VALUES (?, ?, ?, ?, ?)`,
                [
                    orderId,
                    item.product_id,
                    parseInt(item.qty, 10) || 1,
                    parseFloat(item.price) || 0,
                    Math.max(0, (parseInt(item.qty, 10) || 1) * (parseFloat(item.price) || 0) - (parseFloat(item.discount) || 0))
                ]
            );
        }

        await conn.query(
            `UPDATE lead_advances SET used_in_order_id = ? WHERE lead_id = ? AND used_in_order_id IS NULL AND status != 'rejected'`,
            [orderId, id]
        );

        await conn.query(
            `UPDATE leads SET status = 'converted', customer_name = COALESCE(NULLIF(?, ''), customer_name),
             interested_product = COALESCE(NULLIF(?, ''), interested_product),
             requirement_details = COALESCE(NULLIF(?, ''), requirement_details),
             decision_engine_state = ? WHERE lead_id = ?`,
            [customer_name || '', interested_product || '', requirement_details || '', JSON.stringify(decision_engine_state || {}), id]
        );

        await conn.commit();
        res.status(201).json({ success: true, order_id: orderId });
    } catch (err) {
        await conn.rollback();
        console.error('[CREATE CONVERSION ORDER ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    } finally {
        conn.release();
    }
};

/**
 * Get latest verified WhatsApp OCR advance payment for a lead
 */
const getConversionPayment = async (req, res) => {
    try {
        const { id } = req.params;
        // 0. Check lead_advances for unused, non-rejected payment proofs
        const [advRows] = await pool.query(
            `SELECT advance_id, amount, utr_number, screenshot_url, created_at, status
             FROM lead_advances
             WHERE lead_id = ? AND used_in_order_id IS NULL AND status != 'rejected'
             ORDER BY advance_id DESC LIMIT 1`,
            [id]
        ).catch(() => [[]]);

        if (advRows && advRows.length > 0) {
            const a = advRows[0];
            return res.json({
                success: true,
                verified: true,
                amount: parseFloat(a.amount || 0),
                utr: a.utr_number || 'Pending',
                date: a.created_at,
                screenshot_url: a.screenshot_url || ''
            });
        }

        // 1. Check payments table (via orders or lead_id) for real UTR & Amount
        const [payRows] = await pool.query(
            `SELECT p.amount, p.transaction_id, p.proof_url, p.created_at, p.payment_status
             FROM payments p
             LEFT JOIN orders o ON p.order_id = o.order_id
             WHERE (o.lead_id = ? OR p.order_id IN (SELECT order_id FROM orders WHERE lead_id = ?))
             ORDER BY (p.payment_status = 'verified') DESC, p.payment_id DESC LIMIT 1`,
            [id, id]
        ).catch(() => [[]]);

        if (payRows && payRows.length > 0 && payRows[0].transaction_id) {
            const p = payRows[0];
            return res.json({
                success: true,
                verified: true,
                amount: parseFloat(p.amount || 0),
                utr: p.transaction_id,
                date: p.created_at,
                screenshot_url: p.proof_url || ''
            });
        }

        // 2. Fallback: lead_advance_payments
        const [rows] = await pool.query(
            `SELECT advance_id, amount, payment_mode, screenshot_url, payment_date, verified
             FROM lead_advance_payments
             WHERE lead_id = ? AND verified = 1
             ORDER BY advance_id DESC LIMIT 1`,
            [id]
        );
        if (rows.length > 0) {
            const p = rows[0];
            return res.json({
                success: true,
                verified: true,
                amount: parseFloat(p.amount || 0),
                utr: p.payment_mode || 'Verified',
                date: p.payment_date,
                screenshot_url: p.screenshot_url || ''
            });
        }

        res.json({ success: true, verified: false });
    } catch (err) {
        console.error('[GET CONVERSION PAYMENT ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Send 1-Click WhatsApp Address Collection Form to Customer
 */
const sendAddressWhatsAppForm = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query('SELECT phone_number, customer_name FROM leads WHERE lead_id = ?', [id]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: 'Lead not found' });

        const phone = req.body.phone || rows[0].phone_number;
        if (!phone) return res.status(400).json({ success: false, message: 'Customer phone number is missing' });

        const last10 = String(phone).replace(/\D/g, '').slice(-10);
        const [inboundRows] = await pool.query(
            `SELECT timestamp FROM chat_messages
             WHERE phone_number LIKE ? AND direction = 'inbound'
             ORDER BY chat_id DESC LIMIT 1`,
            [`%${last10}`]
        ).catch(() => [[]]);
        const lastInbound = inboundRows[0]?.timestamp ? new Date(inboundRows[0].timestamp) : null;
        const windowOpen = lastInbound && (Date.now() - lastInbound.getTime()) < 24 * 60 * 60 * 1000;

        const flowId = process.env.WHATSAPP_ADDRESS_FLOW_ID || process.env.WHATSAPP_FLOW_ID;
        if (windowOpen && flowId && typeof whatsappService.sendFlow === 'function') {
            const flowRes = await whatsappService.sendFlow(
                phone,
                'Delivery Address',
                'Please fill in your billing & delivery address details below.',
                'Fill Address',
                flowId,
                'DELIVERY_DETAILS',
                `lead_${id}`,
                req.user?.user_id || null
            );
            if (!flowRes || flowRes.error || flowRes.success === false) {
                // Fallback: 24h window closed -> send approved Template Message with Flow button
                if (typeof whatsappService.sendTemplateMessage === 'function') {
                    await whatsappService.sendTemplateMessage(
                        phone,
                        process.env.WHATSAPP_ADDRESS_TEMPLATE_NAME || 'sgb_delivery_address',
                        'en',
                        [{
                            type: 'button',
                            sub_type: 'flow',
                            index: '0',
                            parameters: [{ type: 'action', action: { flow_token: `lead_${id}` } }]
                        }],
                        req.user?.user_id || null
                    );
                } else if (!windowOpen && flowId && typeof whatsappService.sendTemplateMessage === 'function') {
            const tmplRes = await whatsappService.sendTemplateMessage(
                phone,
                process.env.WHATSAPP_ADDRESS_TEMPLATE_NAME || 'sgb_delivery_address',
                'en',
                [{
                    type: 'button',
                    sub_type: 'flow',
                    index: '0',
                    parameters: [{ type: 'action', action: { flow_token: `lead_${id}` } }]
                }],
                req.user?.user_id || null
            );
            if (!tmplRes || tmplRes.error || tmplRes.success === false) {
                return res.status(400).json({
                    success: false,
                    message: tmplRes?.error?.message || 'WhatsApp 24h window is closed and template send failed.'
                });
            }
        } else {
                    return res.status(400).json({
                        success: false,
                        message: flowRes?.error?.message || 'WhatsApp 24h window is closed and template fallback failed.'
                    });
                }
            }
        } else if (!windowOpen && flowId && typeof whatsappService.sendTemplateMessage === 'function') {
            const tmplRes = await whatsappService.sendTemplateMessage(
                phone,
                process.env.WHATSAPP_ADDRESS_TEMPLATE_NAME || 'sgb_delivery_address',
                'en',
                [{
                    type: 'button',
                    sub_type: 'flow',
                    index: '0',
                    parameters: [{ type: 'action', action: { flow_token: `lead_${id}` } }]
                }],
                req.user?.user_id || null
            );
            if (!tmplRes || tmplRes.error || tmplRes.success === false) {
                return res.status(400).json({
                    success: false,
                    message: tmplRes?.error?.message || 'WhatsApp 24h window is closed and template send failed.'
                });
            }
        } else {
            const msgText = `Please reply with your delivery address in this format:\n\nName - \nStreet - \nArea - \nNearest Landmark - \nTaluk - \nDistrict - \nState - \nPincode - \nMobile Number - `;
            if (typeof whatsappService.sendMessage === 'function') {
                await whatsappService.sendMessage(phone, msgText);
            } else if (typeof whatsappService.sendTextMessage === 'function') {
                await whatsappService.sendTextMessage(phone, msgText);
            } else if (!windowOpen && flowId && typeof whatsappService.sendTemplateMessage === 'function') {
            const tmplRes = await whatsappService.sendTemplateMessage(
                phone,
                process.env.WHATSAPP_ADDRESS_TEMPLATE_NAME || 'sgb_delivery_address',
                'en',
                [{
                    type: 'button',
                    sub_type: 'flow',
                    index: '0',
                    parameters: [{ type: 'action', action: { flow_token: `lead_${id}` } }]
                }],
                req.user?.user_id || null
            );
            if (!tmplRes || tmplRes.error || tmplRes.success === false) {
                return res.status(400).json({
                    success: false,
                    message: tmplRes?.error?.message || 'WhatsApp 24h window is closed and template send failed.'
                });
            }
        } else {
                throw new Error('WhatsApp send method not available');
            }
        }

        res.json({ success: true, message: 'Address form sent on WhatsApp' });
    } catch (err) {
        console.error('[SEND ADDRESS WHATSAPP ERROR]', err.message);
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = {
    saveConversionDraft,
    scheduleConversionFollowup,
    closeConversionLead,
    createConversionOrder,
    getConversionPayment,
    sendAddressWhatsAppForm
};
