/**
 * temp-order-report.controller.js
 * ─────────────────────────────────────────────────────────────
 * CRUD + monthly summary for the Sales Manager's manual
 * telecaller sales tracking (temp_order_report table).
 * ─────────────────────────────────────────────────────────────
 */

const pool = require('../config/db');

// ── Helper: safe integer parse ────────────────────────────────
const toInt = (v) => parseInt(v, 10) || null;
const toFloat = (v) => parseFloat(v) || 0;

// Helper: retrieve target from settings with 35,00,000 default
async function getMonthlyTargetFromDb(year, month) {
    try {
        const key = `sales_target_${year}_${month}`;
        const [rows] = await pool.query(
            'SELECT setting_value FROM settings WHERE setting_key = ?',
            [key]
        );
        if (rows.length && rows[0].setting_value !== null && rows[0].setting_value !== '') {
            return parseFloat(rows[0].setting_value) || 0;
        }
    } catch (e) {
        console.error('[TOR] Error reading target from settings:', e);
    }
    // Default November 2026 or fallback: 35,00,000
    return 3500000;
}

// ─────────────────────────────────────────────────────────────
// GET /api/temp-order-report
// Query params: date, month, year, telecaller_id, page, limit
// ─────────────────────────────────────────────────────────────
exports.getRecords = async (req, res) => {
    try {
        const { date, month, year, telecaller_id } = req.query;

        let whereClause = 'WHERE 1=1';
        const params = [];

        if (date) {
            whereClause += ' AND record_date = ?';
            params.push(date);
        } else {
            if (month) {
                whereClause += ' AND MONTH(record_date) = ?';
                params.push(toInt(month));
            }
            if (year) {
                whereClause += ' AND YEAR(record_date) = ?';
                params.push(toInt(year));
            }
        }

        if (telecaller_id) {
            whereClause += ' AND telecaller_id = ?';
            params.push(toInt(telecaller_id));
        }

        const query = `
            SELECT
                id,
                DATE_FORMAT(record_date, '%Y-%m-%d') AS record_date,
                telecaller_id,
                telecaller_name,
                order_source,
                product_id,
                product_name,
                unit_price,
                quantity,
                final_amount,
                notes,
                recorded_by,
                created_at,
                updated_at
            FROM temp_order_report
            ${whereClause}
            ORDER BY record_date DESC, created_at DESC
        `;

        const [rows] = await pool.query(query, params);

        // Compute totals for the filtered result set
        const totalQty    = rows.reduce((s, r) => s + (r.quantity || 0), 0);
        const totalAmount = rows.reduce((s, r) => s + parseFloat(r.final_amount || 0), 0);

        // Resolve month and year for monthly target
        const now = new Date();
        let resolvedMonth = month ? toInt(month) : null;
        let resolvedYear  = year  ? toInt(year)  : null;
        if (!resolvedMonth && date) {
            const parts = String(date).split('-');
            if (parts.length >= 2) {
                resolvedYear  = parseInt(parts[0], 10) || now.getFullYear();
                resolvedMonth = parseInt(parts[1], 10) || (now.getMonth() + 1);
            }
        }
        if (!resolvedMonth) resolvedMonth = now.getMonth() + 1;
        if (!resolvedYear)  resolvedYear  = now.getFullYear();

        // Calculate total sales for this month across all orders in temp_order_report
        const [monthTotalRows] = await pool.query(
            `SELECT COALESCE(SUM(final_amount), 0) AS monthTotalAmount
             FROM temp_order_report
             WHERE MONTH(record_date) = ? AND YEAR(record_date) = ?`,
            [resolvedMonth, resolvedYear]
        );
        const monthTotalAmount = parseFloat(monthTotalRows[0]?.monthTotalAmount || 0);
        const monthlyTarget = await getMonthlyTargetFromDb(resolvedYear, resolvedMonth);
        const remainingTarget = Math.max(0, monthlyTarget - monthTotalAmount);

        return res.json({
            success: true,
            count: rows.length,
            totalQty,
            totalAmount: totalAmount.toFixed(2),
            monthTotalAmount: monthTotalAmount.toFixed(2),
            monthlyTarget,
            remainingTarget: remainingTarget.toFixed(2),
            targetMonth: resolvedMonth,
            targetYear: resolvedYear,
            records: rows,
        });
    } catch (err) {
        console.error('[TOR] getRecords error:', err);
        return res.status(500).json({ success: false, error: 'Failed to fetch records' });
    }
};

// ─────────────────────────────────────────────────────────────
// POST /api/temp-order-report
// Body: record_date, telecaller_id, product_id, unit_price,
//       quantity, final_amount, notes
// ─────────────────────────────────────────────────────────────
exports.createRecord = async (req, res) => {
    try {
        const {
            record_date,
            telecaller_id,
            order_source,
            product_id,
            unit_price,
            quantity,
            final_amount,
            notes,
        } = req.body;

        // Validate required fields
        if (!record_date)     return res.status(400).json({ success: false, error: 'record_date is required' });
        if (!telecaller_id)   return res.status(400).json({ success: false, error: 'telecaller_id is required' });
        if (!product_id)      return res.status(400).json({ success: false, error: 'product_id is required' });

        // Resolve telecaller name
        const [tcRows] = await pool.query(
            'SELECT name FROM users WHERE user_id = ?',
            [toInt(telecaller_id)]
        );
        if (!tcRows.length) return res.status(400).json({ success: false, error: 'Telecaller not found' });
        const telecaller_name = tcRows[0].name;

        // Resolve product name (and fallback price if not provided)
        const [pRows] = await pool.query(
            'SELECT name, selling_price FROM products WHERE product_id = ?',
            [toInt(product_id)]
        );
        if (!pRows.length) return res.status(400).json({ success: false, error: 'Product not found' });
        const product_name = pRows[0].name;
        const resolvedUnitPrice = toFloat(unit_price) || toFloat(pRows[0].selling_price);

        const qty = toInt(quantity) || 1;
        const resolvedFinalAmount = final_amount !== undefined && final_amount !== ''
            ? toFloat(final_amount)
            : resolvedUnitPrice * qty;

        const [result] = await pool.query(
            `INSERT INTO temp_order_report
                (record_date, telecaller_id, telecaller_name, order_source, product_id, product_name,
                 unit_price, quantity, final_amount, notes, recorded_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                record_date,
                toInt(telecaller_id),
                telecaller_name,
                order_source || null,
                toInt(product_id),
                product_name,
                resolvedUnitPrice,
                qty,
                resolvedFinalAmount,
                notes || null,
                req.user.id,
            ]
        );

        return res.status(201).json({
            success: true,
            message: 'Record saved successfully',
            id: result.insertId,
        });
    } catch (err) {
        console.error('[TOR] createRecord error:', err);
        return res.status(500).json({ success: false, error: 'Failed to create record' });
    }
};

// ─────────────────────────────────────────────────────────────
// PUT /api/temp-order-report/:id
// Body: any subset of record fields
// ─────────────────────────────────────────────────────────────
exports.updateRecord = async (req, res) => {
    try {
        const recordId = toInt(req.params.id);
        if (!recordId) return res.status(400).json({ success: false, error: 'Invalid record ID' });

        const {
            record_date,
            telecaller_id,
            order_source,
            product_id,
            unit_price,
            quantity,
            final_amount,
            notes,
        } = req.body;

        // Fetch existing record
        const [existing] = await pool.query(
            'SELECT * FROM temp_order_report WHERE id = ?',
            [recordId]
        );
        if (!existing.length) return res.status(404).json({ success: false, error: 'Record not found' });
        const rec = existing[0];

        // Resolve telecaller name if telecaller_id changed
        let telecaller_name = rec.telecaller_name;
        const tcId = telecaller_id ? toInt(telecaller_id) : rec.telecaller_id;
        if (telecaller_id && toInt(telecaller_id) !== rec.telecaller_id) {
            const [tcRows] = await pool.query('SELECT name FROM users WHERE user_id = ?', [tcId]);
            if (tcRows.length) telecaller_name = tcRows[0].name;
        }

        // Resolve product name if product_id changed
        let product_name = rec.product_name;
        let resolvedUnitPrice = toFloat(unit_price !== undefined ? unit_price : rec.unit_price);
        const pId = product_id ? toInt(product_id) : rec.product_id;
        if (product_id && toInt(product_id) !== rec.product_id) {
            const [pRows] = await pool.query(
                'SELECT name, selling_price FROM products WHERE product_id = ?',
                [pId]
            );
            if (pRows.length) {
                product_name = pRows[0].name;
                if (unit_price === undefined) resolvedUnitPrice = toFloat(pRows[0].selling_price);
            }
        }

        const qty = quantity !== undefined ? (toInt(quantity) || 1) : rec.quantity;
        const resolvedFinalAmount = final_amount !== undefined && final_amount !== ''
            ? toFloat(final_amount)
            : rec.final_amount;

        await pool.query(
            `UPDATE temp_order_report SET
                record_date     = ?,
                telecaller_id   = ?,
                telecaller_name = ?,
                product_id      = ?,
                product_name    = ?,
                unit_price      = ?,
                quantity        = ?,
                final_amount    = ?,
                notes           = ?
             WHERE id = ?`,
            [
                record_date  || rec.record_date,
                tcId,
                telecaller_name,
                pId,
                product_name,
                resolvedUnitPrice,
                qty,
                resolvedFinalAmount,
                notes !== undefined ? (notes || null) : rec.notes,
                recordId,
            ]
        );

        return res.json({ success: true, message: 'Record updated successfully' });
    } catch (err) {
        console.error('[TOR] updateRecord error:', err);
        return res.status(500).json({ success: false, error: 'Failed to update record' });
    }
};

// ─────────────────────────────────────────────────────────────
// DELETE /api/temp-order-report/:id
// ─────────────────────────────────────────────────────────────
exports.deleteRecord = async (req, res) => {
    try {
        const recordId = toInt(req.params.id);
        if (!recordId) return res.status(400).json({ success: false, error: 'Invalid record ID' });

        const [result] = await pool.query(
            'DELETE FROM temp_order_report WHERE id = ?',
            [recordId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, error: 'Record not found' });
        }

        return res.json({ success: true, message: 'Record deleted successfully' });
    } catch (err) {
        console.error('[TOR] deleteRecord error:', err);
        return res.status(500).json({ success: false, error: 'Failed to delete record' });
    }
};

// ─────────────────────────────────────────────────────────────
// GET /api/temp-order-report/summary
// Query params: telecaller_id (optional), month, year
// Returns: per-product totals + grand total for the given
//          telecaller in the given month/year
// ─────────────────────────────────────────────────────────────
exports.getSummary = async (req, res) => {
    try {
        const { telecaller_id, month, year, from_date, to_date } = req.query;

        // Default to current month/year if not provided
        const now = new Date();
        const resolvedMonth = month ? toInt(month) : now.getMonth() + 1;
        const resolvedYear  = year  ? toInt(year)  : now.getFullYear();

        let whereClause = '';
        let params = [];

        if (from_date && to_date) {
            whereClause = 'WHERE record_date >= ? AND record_date <= ?';
            params = [from_date, to_date];
        } else {
            whereClause = 'WHERE MONTH(record_date) = ? AND YEAR(record_date) = ?';
            params = [resolvedMonth, resolvedYear];
        }

        if (telecaller_id) {
            whereClause += ' AND telecaller_id = ?';
            params.push(toInt(telecaller_id));
        }

        // Product-wise totals
        const [productRows] = await pool.query(
            `SELECT
                product_id,
                product_name,
                SUM(quantity) AS total_qty,
                SUM(final_amount) AS total_amount
             FROM temp_order_report
             ${whereClause}
             GROUP BY product_id, product_name
             ORDER BY total_amount DESC`,
            params
        );

        // Telecaller-wise totals (if no specific telecaller, show all)
        const [telecallerRows] = await pool.query(
            `SELECT
                telecaller_id,
                telecaller_name,
                SUM(quantity)    AS total_qty,
                SUM(final_amount) AS total_amount,
                COUNT(*) AS record_count
             FROM temp_order_report
             ${whereClause}
             GROUP BY telecaller_id, telecaller_name
             ORDER BY total_amount DESC`,
            params
        );

        const [tcProdRows] = await pool.query(
            `SELECT telecaller_id, product_name, SUM(quantity) AS total_qty
             FROM temp_order_report
             ${whereClause}
             GROUP BY telecaller_id, product_name
             ORDER BY total_qty DESC`,
            params
        );
        const tcProdMap = new Map();
        for (const p of tcProdRows) {
            if (!tcProdMap.has(p.telecaller_id)) tcProdMap.set(p.telecaller_id, []);
            tcProdMap.get(p.telecaller_id).push({ product_name: p.product_name, total_qty: parseInt(p.total_qty || 0, 10) });
        }

        // Grand totals
        const grandQty    = productRows.reduce((s, r) => s + (parseInt(r.total_qty) || 0), 0);
        const grandAmount = productRows.reduce((s, r) => s + parseFloat(r.total_amount || 0), 0);
        const monthlyTarget = await getMonthlyTargetFromDb(resolvedYear, resolvedMonth);
        const remainingTarget = Math.max(0, monthlyTarget - grandAmount);

        return res.json({
            success: true,
            filters: {
                month: resolvedMonth,
                year: resolvedYear,
                telecaller_id: telecaller_id ? toInt(telecaller_id) : null,
            },
            monthlyTarget,
            remainingTarget: remainingTarget.toFixed(2),
            grandTotal: {
                qty: grandQty,
                amount: grandAmount.toFixed(2),
            },
            byProduct: productRows.map(r => ({
                ...r,
                total_qty:    parseInt(r.total_qty),
                total_amount: parseFloat(r.total_amount || 0).toFixed(2),
            })),
            byTelecaller: telecallerRows.map(r => ({
                ...r,
                total_qty:    parseInt(r.total_qty),
                total_amount: parseFloat(r.total_amount || 0).toFixed(2),
                record_count: parseInt(r.record_count),
                products:     tcProdMap.get(r.telecaller_id) || [],
            })),
        });
    } catch (err) {
        console.error('[TOR] getSummary error:', err);
        return res.status(500).json({ success: false, error: 'Failed to fetch summary' });
    }
};

// ─────────────────────────────────────────────────────────────
// POST /api/temp-order-report/batch
// Body: { record_date, telecaller_id, items: [ { product_id, unit_price, quantity, final_amount, notes } ] }
// Saves multiple product lines for one telecaller in a single request.
// ─────────────────────────────────────────────────────────────
exports.createBatch = async (req, res) => {
    const { record_date, telecaller_id, order_source, items } = req.body;

    if (!record_date)   return res.status(400).json({ success: false, error: 'record_date is required' });
    if (!telecaller_id) return res.status(400).json({ success: false, error: 'telecaller_id is required' });
    if (!Array.isArray(items) || items.length === 0)
        return res.status(400).json({ success: false, error: 'items array must not be empty' });

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // Resolve telecaller
        const [tcRows] = await connection.query('SELECT name FROM users WHERE user_id = ?', [toInt(telecaller_id)]);
        if (!tcRows.length) {
            await connection.rollback();
            return res.status(400).json({ success: false, error: 'Telecaller not found' });
        }
        const telecaller_name = tcRows[0].name;

        const insertedIds = [];

        for (const item of items) {
            const { product_id, unit_price, quantity, final_amount, notes } = item;
            if (!product_id) continue;

            let resolvedProductId = toInt(product_id);
            let product_name = '';
            let defaultPrice = 0;

            if (String(product_id).startsWith('set_')) {
                const setId = toInt(String(product_id).replace('set_', ''));
                const [sRows] = await connection.query(
                    'SELECT name, total_price FROM product_sets WHERE set_id = ?',
                    [setId]
                );
                if (!sRows.length) continue;
                resolvedProductId = 0;
                product_name = `${sRows[0].name} (Full Set)`;
                defaultPrice = toFloat(sRows[0].total_price);
            } else {
                const [pRows] = await connection.query(
                    'SELECT name, selling_price FROM products WHERE product_id = ?',
                    [resolvedProductId]
                );
                if (!pRows.length) continue;
                product_name = pRows[0].name;
                defaultPrice = toFloat(pRows[0].selling_price);
            }

            const resolvedUnitPrice = toFloat(unit_price) || defaultPrice;
            const qty               = toInt(quantity) || 1;
            const resolvedFinal     = (final_amount !== undefined && final_amount !== '')
                ? toFloat(final_amount)
                : resolvedUnitPrice * qty;

            const [result] = await connection.query(
                `INSERT INTO temp_order_report
                    (record_date, telecaller_id, telecaller_name, order_source, product_id, product_name,
                     unit_price, quantity, final_amount, notes, recorded_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    record_date, toInt(telecaller_id), telecaller_name, order_source || null,
                    resolvedProductId, product_name,
                    resolvedUnitPrice, qty, resolvedFinal,
                    notes || null, req.user.id,
                ]
            );
            insertedIds.push(result.insertId);
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: `${insertedIds.length} record(s) saved successfully`,
            savedCount: insertedIds.length,
            ids: insertedIds,
        });
    } catch (err) {
        try { await connection.rollback(); } catch (_) {}
        console.error('[TOR] createBatch error:', err);
        return res.status(500).json({ success: false, error: 'Failed to save batch records' });
    } finally {
        connection.release();
    }
};

// ─────────────────────────────────────────────────────────────
// GET /api/temp-order-report/target
// Query params: month, year
// ─────────────────────────────────────────────────────────────
exports.getTarget = async (req, res) => {
    try {
        const { month, year } = req.query;
        const now = new Date();
        const resolvedMonth = month ? toInt(month) : now.getMonth() + 1;
        const resolvedYear  = year  ? toInt(year)  : now.getFullYear();

        const target = await getMonthlyTargetFromDb(resolvedYear, resolvedMonth);

        const [sumRows] = await pool.query(
            `SELECT COALESCE(SUM(final_amount), 0) AS month_sales
             FROM temp_order_report
             WHERE MONTH(record_date) = ? AND YEAR(record_date) = ?`,
            [resolvedMonth, resolvedYear]
        );
        const monthSales = parseFloat(sumRows[0]?.month_sales || 0);
        const remainingTarget = Math.max(0, target - monthSales);

        return res.json({
            success: true,
            month: resolvedMonth,
            year: resolvedYear,
            target,
            monthSales,
            remainingTarget
        });
    } catch (err) {
        console.error('[TOR] getTarget error:', err);
        return res.status(500).json({ success: false, error: 'Failed to fetch target' });
    }
};

// ─────────────────────────────────────────────────────────────
// POST /api/temp-order-report/target
// Body: { month, year, target }
// ─────────────────────────────────────────────────────────────
exports.setTarget = async (req, res) => {
    try {
        const { month, year, target } = req.body;
        const now = new Date();
        const resolvedMonth = month ? toInt(month) : now.getMonth() + 1;
        const resolvedYear  = year  ? toInt(year)  : now.getFullYear();
        const targetVal = parseFloat(target) || 0;

        const key = `sales_target_${resolvedYear}_${resolvedMonth}`;
        await pool.query(
            `INSERT INTO settings (setting_key, setting_value)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE setting_value = ?`,
            [key, String(targetVal), String(targetVal)]
        );

        const [sumRows] = await pool.query(
            `SELECT COALESCE(SUM(final_amount), 0) AS month_sales
             FROM temp_order_report
             WHERE MONTH(record_date) = ? AND YEAR(record_date) = ?`,
            [resolvedMonth, resolvedYear]
        );
        const monthSales = parseFloat(sumRows[0]?.month_sales || 0);
        const remainingTarget = Math.max(0, targetVal - monthSales);

        return res.json({
            success: true,
            month: resolvedMonth,
            year: resolvedYear,
            target: targetVal,
            monthSales,
            remainingTarget
        });
    } catch (err) {
        console.error('[TOR] setTarget error:', err);
        return res.status(500).json({ success: false, error: 'Failed to update target' });
    }
};
