const pool = require('../config/db');

exports.getInventory = async (req, res) => {
    try {
        const query = `
            SELECT i.*, p.name, p.sku, p.unit, p.min_stock_alert,
                   (i.current_stock - i.reserved_stock) as available_stock
            FROM inventory i
            JOIN products p ON i.product_id = p.product_id
            ORDER BY p.name ASC
        `;
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Error fetching inventory' });
    }
};

exports.adjustStock = async (req, res) => {
    const { product_id, type, quantity, reason } = req.body;
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // 1. Update Inventory
        if (type === 'in') {
            await connection.query(
                'UPDATE inventory SET current_stock = current_stock + ? WHERE product_id = ?',
                [quantity, product_id]
            );
        } else if (type === 'out' || type === 'adjustment') {
            await connection.query(
                'UPDATE inventory SET current_stock = current_stock + ? WHERE product_id = ?',
                [quantity, product_id] // quantity can be negative for reductions
            );
        } else {
            throw new Error('Invalid adjustment type');
        }

        // 2. Log the change
        await connection.query(
            `INSERT INTO inventory_logs (product_id, type, quantity, reference_type, reference_id, created_by) 
             VALUES (?, ?, ?, ?, ?, ?)`,
            [product_id, type, quantity, 'manual', null, req.user.id]
        );

        await connection.commit();
        res.json({ message: 'Stock adjusted successfully' });
    } catch (err) {
        try { if (connection) await connection.rollback(); } catch (re) { }
        res.status(500).json({ message: 'Error adjusting stock: ' + err.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getInventoryLogs = async (req, res) => {
    try {
        const query = `
            SELECT l.*, p.name as product_name, p.sku, u.name as user_name
            FROM inventory_logs l
            JOIN products p ON l.product_id = p.product_id
            LEFT JOIN users u ON l.created_by = u.user_id
            ORDER BY l.created_at DESC
            LIMIT 500
        `;
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Error fetching inventory logs' });
    }
};

exports.getLowStockAlerts = async (req, res) => {
    try {
        const query = `
            SELECT i.*, p.name, p.min_stock_alert
            FROM inventory i
            JOIN products p ON i.product_id = p.product_id
            WHERE i.current_stock < p.min_stock_alert
        `;
        const [rows] = await pool.query(query);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Error fetching low stock alerts' });
    }
};

exports.searchProducts = async (req, res) => {
    const { q } = req.query;
    try {
        const escapedQ = q ? q.replace(/[%_]/g, '\\$&') : '';
        const query = `
            SELECT p.product_id, p.name, p.sku, p.hsn_code, p.selling_price as default_price, 
                   i.current_stock, i.reserved_stock
            FROM products p
            JOIN inventory i ON p.product_id = i.product_id
            WHERE p.name LIKE ? OR p.sku LIKE ?
            LIMIT 10
        `;
        const [rows] = await pool.query(query, [`%${escapedQ}%`, `%${escapedQ}%`]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Error searching products: ' + err.message });
    }
};

let rawMatTablesReady = false;
async function ensureRawMaterialTables() {
    if (rawMatTablesReady) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS raw_materials (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(180) NOT NULL,
            sku VARCHAR(80) NULL,
            category VARCHAR(100) NULL,
            unit VARCHAR(30) DEFAULT 'pcs',
            current_stock DECIMAL(12,2) DEFAULT 0,
            min_stock_alert DECIMAL(12,2) DEFAULT 10,
            unit_cost DECIMAL(12,2) DEFAULT 0,
            supplier VARCHAR(150) NULL,
            image_url TEXT NULL,
            notes VARCHAR(255) NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    try {
        const [cols] = await pool.query("SHOW COLUMNS FROM raw_materials LIKE 'image_url'");
        if (!cols || cols.length === 0) {
            await pool.query("ALTER TABLE raw_materials ADD COLUMN image_url TEXT NULL");
        }
    } catch (e) {}
    await pool.query(`
        CREATE TABLE IF NOT EXISTS raw_material_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            raw_material_id INT NOT NULL,
            type VARCHAR(20) NOT NULL,
            quantity DECIMAL(12,2) NOT NULL,
            note VARCHAR(255) NULL,
            created_by INT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    rawMatTablesReady = true;
}

exports.getRawMaterials = async (req, res) => {
    try {
        await ensureRawMaterialTables();
        const [materials] = await pool.query('SELECT * FROM raw_materials ORDER BY name ASC');
        const [logs] = await pool.query(`
            SELECT l.*, m.name AS material_name, m.sku, m.unit, u.name AS user_name
            FROM raw_material_logs l
            JOIN raw_materials m ON l.raw_material_id = m.id
            LEFT JOIN users u ON l.created_by = u.user_id
            ORDER BY l.created_at DESC
            LIMIT 200
        `);
        res.json({ success: true, materials, logs });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error fetching raw materials: ' + err.message });
    }
};

async function uploadRawMaterialImageToR2(file) {
    if (!file || !file.buffer) return null;
    const path = require('path');
    const storageService = require('../services/storage.service');
    const ext = (path.extname(file.originalname || '.png') || '.png').toLowerCase();
    const r2Key = `rawmaterial/rm_${Date.now()}_${Math.floor(Math.random() * 10000)}${ext}`;
    await storageService.uploadObject({
        key: r2Key,
        body: file.buffer,
        contentType: file.mimetype || 'image/png'
    });
    return `/api/media/${r2Key}`;
}

exports.createRawMaterial = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await ensureRawMaterialTables();
        const { name, sku, category, unit = 'pcs', current_stock = 0, min_stock_alert = 10, unit_cost = 0, supplier = '', notes = '' } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: 'Material name is required' });
        }
        const imageUrl = await uploadRawMaterialImageToR2(req.file);
        await conn.beginTransaction();
        const qty = Math.max(0, Number(current_stock) || 0);
        const [ins] = await conn.query(
            `INSERT INTO raw_materials (name, sku, category, unit, current_stock, min_stock_alert, unit_cost, supplier, image_url, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [String(name).trim(), sku ? String(sku).trim() : null, category ? String(category).trim() : 'General', String(unit || 'pcs').trim(), qty, Math.max(0, Number(min_stock_alert) || 0), Math.max(0, Number(unit_cost) || 0), supplier ? String(supplier).trim() : null, imageUrl, notes ? String(notes).trim() : null]
        );
        if (qty > 0) {
            await conn.query(
                `INSERT INTO raw_material_logs (raw_material_id, type, quantity, note, created_by) VALUES (?, 'in', ?, 'Opening stock', ?)`,
                [ins.insertId, qty, req.user?.id || req.user?.user_id || null]
            );
        }
        await conn.commit();
        res.json({ success: true, id: ins.insertId, image_url: imageUrl, message: 'Raw material added' });
    } catch (err) {
        try { await conn.rollback(); } catch (e) {}
        res.status(500).json({ success: false, message: 'Error creating raw material: ' + err.message });
    } finally {
        conn.release();
    }
};

exports.updateRawMaterial = async (req, res) => {
    try {
        await ensureRawMaterialTables();
        const id = Number(req.params.id);
        const { name, sku, category, unit = 'pcs', min_stock_alert = 10, unit_cost = 0, supplier = '', notes = '' } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: 'Material name is required' });
        }
        const newImageUrl = await uploadRawMaterialImageToR2(req.file);
        if (newImageUrl) {
            await pool.query(
                `UPDATE raw_materials SET name = ?, sku = ?, category = ?, unit = ?, min_stock_alert = ?, unit_cost = ?, supplier = ?, image_url = ?, notes = ? WHERE id = ?`,
                [String(name).trim(), sku ? String(sku).trim() : null, category ? String(category).trim() : 'General', String(unit || 'pcs').trim(), Math.max(0, Number(min_stock_alert) || 0), Math.max(0, Number(unit_cost) || 0), supplier ? String(supplier).trim() : null, newImageUrl, notes ? String(notes).trim() : null, id]
            );
        } else {
            await pool.query(
                `UPDATE raw_materials SET name = ?, sku = ?, category = ?, unit = ?, min_stock_alert = ?, unit_cost = ?, supplier = ?, notes = ? WHERE id = ?`,
                [String(name).trim(), sku ? String(sku).trim() : null, category ? String(category).trim() : 'General', String(unit || 'pcs').trim(), Math.max(0, Number(min_stock_alert) || 0), Math.max(0, Number(unit_cost) || 0), supplier ? String(supplier).trim() : null, notes ? String(notes).trim() : null, id]
            );
        }
        res.json({ success: true, image_url: newImageUrl || null, message: 'Raw material updated' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error updating raw material: ' + err.message });
    }
};

exports.adjustRawMaterialStock = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await ensureRawMaterialTables();
        const id = Number(req.params.id);
        const { type = 'in', quantity = 0, note = '' } = req.body || {};
        const qty = Math.abs(Number(quantity) || 0);
        if (qty <= 0) return res.status(400).json({ success: false, message: 'Quantity must be greater than 0' });
        const delta = type === 'out' ? -qty : qty;

        await conn.beginTransaction();
        await conn.query('UPDATE raw_materials SET current_stock = GREATEST(0, current_stock + ?) WHERE id = ?', [delta, id]);
        await conn.query(
            `INSERT INTO raw_material_logs (raw_material_id, type, quantity, note, created_by) VALUES (?, ?, ?, ?, ?)`,
            [id, type, delta, note ? String(note).trim() : (type === 'in' ? 'Stock In' : 'Stock Out'), req.user?.id || req.user?.user_id || null]
        );
        await conn.commit();
        res.json({ success: true, message: 'Raw material stock updated' });
    } catch (err) {
        try { await conn.rollback(); } catch (e) {}
        res.status(500).json({ success: false, message: 'Error adjusting raw material stock: ' + err.message });
    } finally {
        conn.release();
    }
};

exports.deleteRawMaterial = async (req, res) => {
    try {
        await ensureRawMaterialTables();
        const id = Number(req.params.id);
        await pool.query('DELETE FROM raw_material_logs WHERE raw_material_id = ?', [id]);
        await pool.query('DELETE FROM raw_materials WHERE id = ?', [id]);
        res.json({ success: true, message: 'Raw material deleted' });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Error deleting raw material: ' + err.message });
    }
};
