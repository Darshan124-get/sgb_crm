const db = require('../config/db');
const bcrypt = require('bcryptjs');
const { sendWelcomeEmail, sendOtpEmail } = require('../services/email.service');
const zohoAuth = require('../services/zoho/zohoAuth.service');
const axios = require('axios');

// In-Memory OTP Store: key = userId, value = { otp, expiresAt, attempts, lockedUntil, lastSentAt }
const otpStore = new Map();

exports.getAllUsers = async (req, res) => {
    const { role, status } = req.query;
    try {
        // Ensure address and avatar_url columns exist
        try { await db.execute("ALTER TABLE users ADD COLUMN address VARCHAR(255) NULL"); } catch(e){}
        await ensureAvatarColumn();

        let query = `
            SELECT 
                u.user_id, u.name, 
                SUBSTRING_INDEX(u.name, ' ', 1) as first_name,
                SUBSTRING_INDEX(u.name, ' ', -1) as last_name,
                u.email, u.phone, u.employee_id, u.address, u.avatar_url, u.language, u.status, u.permissions, u.role_id, u.department_id, u.created_at, 
                r.name as role_name,
                (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.user_id) as leads_handled,
                (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.user_id AND l.status = 'converted') as conversions
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.role_id
            WHERE 1=1
        `;
        let params = [];
        
        // PBAC: If requester is a Manager, restrict to their department only (unless all_departments=true is requested for cross-department transfers)
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin' && req.query.all_departments !== 'true') {
            query += ' AND u.department_id = ?';
            params.push(req.user.department_id);
        }

        if (role) {
            query += ' AND r.name = ?';
            params.push(role);
        }
        if (status) {
            query += ' AND u.status = ?';
            params.push(status);
        }

        query += ' ORDER BY u.created_at DESC';

        const [users] = await db.execute(query, params);
        res.json(users);
    } catch (err) {
        console.error('getAllUsers Error:', err);
        res.status(500).json({ message: err.message });
    }
};

async function ensureAvatarColumn() {
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM users LIKE 'avatar_url'");
        if (!cols || cols.length === 0) {
            await db.query("ALTER TABLE users ADD COLUMN avatar_url TEXT NULL");
        }
    } catch (e) {
        console.warn('ensureAvatarColumn skipped:', e.message);
    }
}

exports.getUserById = async (req, res) => {
    let { id } = req.params;
    if ((id === 'me' || id === 'self') && req.user) {
        id = req.user.user_id || req.user.id;
    }
    try {
        await ensureAvatarColumn();
        const query = `
            SELECT 
                u.user_id, u.name, u.email, u.phone, u.employee_id, u.address, u.avatar_url, u.language, u.status, u.permissions, u.role_id, u.department_id, u.created_at,
                COALESCE(u.updated_at, u.created_at) as updated_at,
                r.name as role_name,
                d.name as department_name,
                (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.user_id) as leads_assigned,
                (SELECT COUNT(*) FROM leads l WHERE l.assigned_to = u.user_id AND (l.status = 'converted' OR l.status = 'Interested to Converted')) as leads_converted,
                (SELECT COUNT(*) FROM orders o WHERE o.created_by = u.user_id) as orders_created,
                (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.created_by = u.user_id) as total_sales
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.role_id
            LEFT JOIN departments d ON u.department_id = d.id
            WHERE u.user_id = ?
        `;
        const [[user]] = await db.execute(query, [id]);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // PBAC check: Allow if user is viewing their OWN profile or is manager/admin
        const isSelf = req.user && (req.user.user_id == user.user_id || req.user.id == user.user_id);
        if (!isSelf && req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            if (user.department_id !== req.user.department_id) {
                return res.status(403).json({ message: 'Unauthorized to view this user profile' });
            }
        }
        if (!isSelf && req.user && !req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            return res.status(403).json({ message: 'Unauthorized to view other user profiles' });
        }

        // Role-based Stat Cards Calculation
        const roleName = (user.role_name || '').toLowerCase();
        const deptName = (user.department_name || '').toLowerCase();

        let roleCategory = 'sales';
        if (roleName.includes('billing') || deptName.includes('billing') || roleName.includes('invoice')) {
            roleCategory = 'billing';
        } else if (roleName.includes('pack') || deptName.includes('pack')) {
            roleCategory = 'packing';
        } else if (roleName.includes('ship') || deptName.includes('ship') || roleName.includes('logistics')) {
            roleCategory = 'shipping';
        } else if (roleName.includes('support') || deptName.includes('support')) {
            roleCategory = 'support';
        }

        let statCards = [];

        if (roleCategory === 'billing') {
            let bStats = { total_invoices: 0, finalized_invoices: 0, draft_invoices: 0, total_revenue: 0 };
            try {
                const [[resStats]] = await db.execute(`
                    SELECT 
                        (SELECT COUNT(*) FROM invoices WHERE created_by = ?) as total_invoices,
                        (SELECT COUNT(*) FROM invoices WHERE created_by = ? AND invoice_status = 'finalized') as finalized_invoices,
                        (SELECT COUNT(*) FROM invoices WHERE created_by = ? AND invoice_status = 'draft') as draft_invoices,
                        (SELECT COALESCE(SUM(total_amount), 0) FROM invoices WHERE created_by = ?) as total_revenue
                `, [id, id, id, id]);
                if (resStats) bStats = resStats;
            } catch (e) {
                console.error('Billing stats query fallback:', e.message);
            }

            const handled = Number(bStats.total_invoices || 0);
            const finalized = Number(bStats.finalized_invoices || 0);
            const clearanceRate = handled > 0 ? ((finalized / handled) * 100).toFixed(2) : '0.00';

            statCards = [
                { label: 'Invoices Generated', value: handled, icon: 'fa-file-invoice', bg: '#eff6ff', color: '#3b82f6' },
                { label: 'Finalized Invoices', value: finalized, icon: 'fa-circle-check', bg: '#f0fdf4', color: '#10b981' },
                { label: 'Draft Invoices', value: Number(bStats.draft_invoices || 0), icon: 'fa-file-pen', bg: '#fff7ed', color: '#f97316' },
                { label: 'Total Billed Amount', value: `₹${Number(bStats.total_revenue || 0).toLocaleString('en-IN')}`, icon: 'fa-indian-rupee-sign', bg: '#faf5ff', color: '#a855f7' },
                { label: 'Finalization Rate', value: `${clearanceRate}%`, icon: 'fa-chart-line', bg: '#f0fdfa', color: '#14b8a6' }
            ];
        } else if (roleCategory === 'packing') {
            let pStats = { assigned_orders: 0, packed_count: 0, pending_count: 0, items_packed: 0 };
            try {
                const [[resStats]] = await db.execute(`
                    SELECT 
                        (SELECT COUNT(*) FROM orders WHERE order_status IN ('billed', 'packed')) as assigned_orders,
                        (SELECT COUNT(*) FROM packing WHERE packed_by = ? AND status = 'packed') as packed_count,
                        (SELECT COUNT(*) FROM packing WHERE packed_by = ? AND status = 'pending') as pending_count,
                        (SELECT COALESCE(SUM(oi.quantity), 0) FROM packing p JOIN order_items oi ON p.order_id = oi.order_id WHERE p.packed_by = ?) as items_packed
                `, [id, id, id]);
                if (resStats) pStats = resStats;
            } catch (e) {
                console.error('Packing stats query fallback:', e.message);
            }

            const assigned = Number(pStats.assigned_orders || 0);
            const packed = Number(pStats.packed_count || 0);
            const completionRate = assigned > 0 ? ((packed / assigned) * 100).toFixed(2) : '0.00';

            statCards = [
                { label: 'Orders Assigned', value: assigned, icon: 'fa-box-archive', bg: '#eff6ff', color: '#3b82f6' },
                { label: 'Orders Packed', value: packed, icon: 'fa-box', bg: '#f0fdf4', color: '#10b981' },
                { label: 'Pending Packing', value: Number(pStats.pending_count || 0), icon: 'fa-clock', bg: '#fff7ed', color: '#f97316' },
                { label: 'Total Units Packed', value: Number(pStats.items_packed || 0), icon: 'fa-boxes-stacked', bg: '#faf5ff', color: '#a855f7' },
                { label: 'Completion Rate', value: `${completionRate}%`, icon: 'fa-chart-line', bg: '#f0fdfa', color: '#14b8a6' }
            ];
        } else if (roleCategory === 'shipping') {
            let sStats = { total_shipments: 0, shipped_count: 0, delivered_count: 0, transit_count: 0 };
            try {
                const [[resStats]] = await db.execute(`
                    SELECT 
                        (SELECT COUNT(*) FROM shipments WHERE shipped_by = ?) as total_shipments,
                        (SELECT COUNT(*) FROM shipments WHERE shipped_by = ? AND status = 'shipped') as shipped_count,
                        (SELECT COUNT(*) FROM shipments WHERE shipped_by = ? AND status = 'delivered') as delivered_count,
                        (SELECT COUNT(*) FROM shipments WHERE shipped_by = ? AND status = 'in_transit') as transit_count
                `, [id, id, id, id]);
                if (resStats) sStats = resStats;
            } catch (e) {
                console.error('Shipping stats query fallback:', e.message);
            }

            const handled = Number(sStats.total_shipments || 0);
            const delivered = Number(sStats.delivered_count || 0);
            const successRate = handled > 0 ? ((delivered / handled) * 100).toFixed(2) : '0.00';

            statCards = [
                { label: 'Shipments Handled', value: handled, icon: 'fa-truck-fast', bg: '#eff6ff', color: '#3b82f6' },
                { label: 'Dispatched Orders', value: Number(sStats.shipped_count || 0), icon: 'fa-paper-plane', bg: '#f0fdf4', color: '#10b981' },
                { label: 'Delivered Orders', value: delivered, icon: 'fa-house-circle-check', bg: '#fff7ed', color: '#f97316' },
                { label: 'In-Transit Orders', value: Number(sStats.transit_count || 0), icon: 'fa-route', bg: '#faf5ff', color: '#a855f7' },
                { label: 'Delivery Success Rate', value: `${successRate}%`, icon: 'fa-chart-line', bg: '#f0fdfa', color: '#14b8a6' }
            ];
        } else if (roleCategory === 'support') {
            statCards = [
                { label: 'Tickets Handled', value: 0, icon: 'fa-ticket', bg: '#eff6ff', color: '#3b82f6' },
                { label: 'Tickets Resolved', value: 0, icon: 'fa-circle-check', bg: '#f0fdf4', color: '#10b981' },
                { label: 'Pending Queries', value: 0, icon: 'fa-clock', bg: '#fff7ed', color: '#f97316' },
                { label: 'Customer Rating', value: '5.0 ★', icon: 'fa-star', bg: '#faf5ff', color: '#a855f7' },
                { label: 'Resolution Rate', value: '100%', icon: 'fa-chart-line', bg: '#f0fdfa', color: '#14b8a6' }
            ];
        } else {
            // Default Sales / Telecaller / Admin
            const leadsAssigned = Number(user.leads_assigned || 0);
            const leadsConverted = Number(user.leads_converted || 0);
            const conversionRate = leadsAssigned > 0 ? ((leadsConverted / leadsAssigned) * 100).toFixed(2) : '0.00';

            statCards = [
                { label: 'Leads Assigned', value: leadsAssigned, icon: 'fa-user-group', bg: '#eff6ff', color: '#3b82f6' },
                { label: 'Leads Converted', value: leadsConverted, icon: 'fa-circle-check', bg: '#f0fdf4', color: '#10b981' },
                { label: 'Orders Created', value: Number(user.orders_created || 0), icon: 'fa-shopping-cart', bg: '#fff7ed', color: '#f97316' },
                { label: 'Total Sales', value: `₹${Number(user.total_sales || 0).toLocaleString('en-IN')}`, icon: 'fa-indian-rupee-sign', bg: '#faf5ff', color: '#a855f7' },
                { label: 'Conversion Rate', value: `${conversionRate}%`, icon: 'fa-chart-line', bg: '#f0fdfa', color: '#14b8a6' }
            ];
        }

        user.role_category = roleCategory;
        user.stat_cards = statCards;

        // Fetch recent activities for this user
        let activities = [];
        try {
            const activityQuery = `
                SELECT * FROM (
                    SELECT 
                        CONCAT('sys_', l.log_id) as id,
                        l.created_at,
                        'system' as type,
                        l.action as title,
                        COALESCE(l.details, 'Logged in to system') as description
                    FROM system_logs l
                    WHERE l.user_id = ?
                    
                    UNION ALL
                    
                    SELECT 
                        CONCAT('lead_', ln.note_id) as id,
                        ln.created_at,
                        'lead' as type,
                        'Updated lead status' as title,
                        CONCAT('Lead Note: ', LEFT(ln.note, 120)) as description
                    FROM lead_notes ln
                    WHERE ln.user_id = ?
                    
                    UNION ALL
                    
                    SELECT 
                        CONCAT('ord_', o.order_id) as id,
                        o.created_at,
                        'order' as type,
                        CONCAT('Created Order #', o.order_id) as title,
                        CONCAT('Amount: ₹', o.total_amount) as description
                    FROM orders o
                    WHERE o.created_by = ?
                ) AS combined
                ORDER BY created_at DESC
                LIMIT 15
            `;
            const [logs] = await db.execute(activityQuery, [id, id, id]);
            activities = logs;
        } catch (actErr) {
            console.error('Error fetching user activity logs:', actErr.message);
        }

        user.recent_activity = activities;

        // Fetch Login History & System Overview
        try {
            const [loginRows] = await db.execute(
                `SELECT log_id, action, module, details, ip_address, created_at
                 FROM system_logs
                 WHERE user_id = ? AND (LOWER(action) LIKE '%login%' OR LOWER(module) = 'auth')
                 ORDER BY created_at DESC LIMIT 10`,
                [id]
            );
            user.login_history = loginRows;
            user.last_login = loginRows[0]?.created_at || null;
        } catch (lhErr) {
            user.login_history = [];
        }

        try {
            const [[uCnt]] = await db.query('SELECT COUNT(*) AS c FROM users');
            const [[rCnt]] = await db.query('SELECT COUNT(*) AS c FROM roles');
            const [[dCnt]] = await db.query('SELECT COUNT(*) AS c FROM departments');
            user.system_overview = {
                users_count: Number(uCnt?.c) || 0,
                roles_count: Number(rCnt?.c) || 0,
                departments_count: Number(dCnt?.c) || 0
            };
        } catch (ovErr) {
            user.system_overview = { users_count: 0, roles_count: 0, departments_count: 0 };
        }

        res.json(user);
    } catch (err) {
        console.error('getUserById Error:', err);
        res.status(500).json({ message: err.message });
    }
};

exports.uploadMyAvatar = async (req, res) => {
    try {
        await ensureAvatarColumn();
        const userId = req.user?.user_id || req.user?.id;
        if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
        if (!req.file || !req.file.buffer) return res.status(400).json({ success: false, message: 'No image file uploaded' });

        const path = require('path');
        const storageService = require('../services/storage.service');
        const ext = (path.extname(req.file.originalname || '.png') || '.png').toLowerCase();
        const r2Key = `profile/avatar_${userId}_${Date.now()}${ext}`;

        await storageService.uploadObject({
            key: r2Key,
            body: req.file.buffer,
            contentType: req.file.mimetype || 'image/png',
            metadata: { userId: String(userId) }
        });

        const avatarUrl = `/api/media/${r2Key}`;
        await db.execute('UPDATE users SET avatar_url = ? WHERE user_id = ?', [avatarUrl, userId]);
        res.json({ success: true, avatar_url: avatarUrl, r2_key: r2Key });
    } catch (err) {
        console.error('uploadMyAvatar Error:', err);
        res.status(500).json({ success: false, message: 'Failed to update profile picture: ' + err.message });
    }
};

exports.updateMyProfile = async (req, res) => {
    try {
        const userId = req.user?.user_id || req.user?.id;
        if (!userId) return res.status(401).json({ success: false, message: 'Unauthorized' });
        const { name, phone, address } = req.body || {};
        if (!name || !String(name).trim()) {
            return res.status(400).json({ success: false, message: 'Name is required' });
        }
        await db.execute(
            'UPDATE users SET name = ?, phone = ?, address = ? WHERE user_id = ?',
            [String(name).trim(), phone ? String(phone).trim() : null, address ? String(address).trim() : null, userId]
        );
        res.json({ success: true, message: 'Profile updated successfully' });
    } catch (err) {
        console.error('updateMyProfile Error:', err);
        res.status(500).json({ success: false, message: 'Failed to update profile' });
    }
};

exports.getSalesTeam = async (req, res) => {
    try {
        const query = `
            SELECT u.user_id, u.name, u.email, u.phone, r.name as role_name, u.language
            FROM users u
            JOIN roles r ON u.role_id = r.role_id
            WHERE (r.name LIKE '%telecaller%' OR r.name LIKE '%sales%' OR r.name LIKE '%manager%' OR r.name LIKE '%viewer%' OR r.name LIKE '%executive%' OR r.name LIKE '%dealer%') 
            AND LOWER(COALESCE(u.status, 'active')) = 'active'
            ORDER BY u.name ASC
        `;
        const [users] = await db.execute(query);
        res.json(users);
    } catch (err) {
        console.error('getSalesTeam Error:', err);
        res.status(500).json({ message: err.message });
    }
};

exports.getRoles = async (req, res) => {
    try {
        let query = 'SELECT * FROM roles ';
        let params = [];
        
        // PBAC: Managers only see roles assigned to their department
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            query += 'WHERE department_id = ? ';
            params.push(req.user.department_id);
        }
        
        query += 'ORDER BY name ASC';
        
        const [roles] = await db.execute(query, params);
        res.json(roles);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.createRole = async (req, res) => {
    const { name, description, status, default_permissions } = req.body;
    try {
        if (!name) return res.status(400).json({ success: false, message: 'Role name is required' });
        const [result] = await db.execute(
            'INSERT INTO roles (name, description, status, default_permissions) VALUES (?, ?, ?, ?)',
            [name.toLowerCase().replace(/\s+/g, '-'), description || null, status || 'active', default_permissions ? JSON.stringify(default_permissions) : null]
        );
        res.status(201).json({ success: true, message: 'Role created successfully', role_id: result.insertId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Role already exists' });
        }
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.updateRole = async (req, res) => {
    const { id } = req.params;
    const { name, description, status, default_permissions } = req.body;
    try {
        if (!name) return res.status(400).json({ success: false, message: 'Role name is required' });
        await db.execute(
            'UPDATE roles SET name = ?, description = ?, status = ?, default_permissions = ? WHERE role_id = ?',
            [name.toLowerCase().replace(/\s+/g, '-'), description || null, status || 'active', default_permissions ? JSON.stringify(default_permissions) : null, id]
        );
        res.json({ success: true, message: 'Role updated successfully' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Role name already exists' });
        }
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.deleteRole = async (req, res) => {
    const { id } = req.params;
    try {
        // Optional: Check if users exist with this role
        const [[userCount]] = await db.execute('SELECT COUNT(*) as count FROM users WHERE role_id = ?', [id]);
        if (userCount.count > 0) {
            return res.status(400).json({ success: false, message: 'Cannot delete role assigned to users.' });
        }

        await db.execute('DELETE FROM roles WHERE role_id = ?', [id]);
        res.json({ success: true, message: 'Role deleted successfully' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.createUser = async (req, res) => {
    let { name, email, phone, employee_id, address, password, role_id, department_id, language, permissions } = req.body;
    try {
        // Ensure address column exists
        try { await db.execute("ALTER TABLE users ADD COLUMN address VARCHAR(255) NULL"); } catch(e){}

        // PBAC: If requester is a Manager, force department_id to be their own
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            department_id = req.user.department_id;
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const userAddress = (address && address.trim()) ? address.trim() : 'SGB Industries Office, Koppa Rural, KOPPA 577126';

        const [result] = await db.execute(
            'INSERT INTO users (name, email, phone, employee_id, address, password_hash, role_id, department_id, language, permissions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, email, phone || null, employee_id || null, userAddress, hashedPassword, role_id, department_id || null, language || 'EN', permissions ? JSON.stringify(permissions) : null]
        );
        const newUserId = result.insertId;

        // Auto-assign department manager if user's role is Manager and a department is specified
        let roleName = 'CRM Staff';
        try {
            const [[roleRow]] = await db.execute('SELECT name FROM roles WHERE role_id = ?', [role_id]);
            if (roleRow && roleRow.name) {
                roleName = roleRow.name;
                if ((roleRow.name.toLowerCase().includes('manager') || role_id === 'manager') && department_id) {
                    await db.execute('UPDATE departments SET manager_id = ? WHERE id = ?', [newUserId, department_id]);
                }
            }
        } catch(e) {}

        // Send Welcome Email with Credentials (Asynchronous & Non-blocking)
        if (email) {
            sendWelcomeEmail({
                email,
                name,
                roleName,
                password,
                phone,
                portalUrl: process.env.APP_PORTAL_URL || 'https://sgbcrm.crafzio.in/'
            }).catch(emailErr => {
                console.error('Welcome email dispatch notice:', emailErr.message);
            });
        }

        res.status(201).json({ message: 'User created successfully', user_id: newUserId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            let field = 'A unique field';
            if (err.message.includes('email')) field = 'Email';
            else if (err.message.includes('phone')) field = 'Phone';
            else if (err.message.includes('employee_id')) field = 'Employee ID';
            return res.status(400).json({ success: false, message: `${field} already exists.` });
        }
        res.status(500).json({ message: err.message });
    }
};

exports.updateUser = async (req, res) => {
    const { id } = req.params;
    let { name, email, phone, employee_id, address, role_id, department_id, language, status, permissions, password } = req.body;
    try {
        // Fetch current row
        const [[current]] = await db.execute(
            'SELECT language, status, department_id, role_id, address FROM users WHERE user_id = ?', [id]
        );

        if (!current) return res.status(404).json({ message: 'User not found' });

        // PBAC: If requester is a Manager, ensure they are only editing a user in their department
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            if (current.department_id !== req.user.department_id) {
                return res.status(403).json({ message: 'Unauthorized to edit this user' });
            }
            // Prevent changing department
            department_id = req.user.department_id;
        }

        const safeLang   = (language != null && language !== '') ? language : (current?.language ?? null);
        const safeStatus = (status   != null && status   !== '') ? status   : (current?.status ?? 'active');
        const userAddress = (address && address.trim()) ? address.trim() : (current?.address || 'SGB Industries Office, Koppa Rural, KOPPA 577126');

        if (password && password !== '********') {
            const hashedPassword = await bcrypt.hash(password, 10);
            await db.execute(
                'UPDATE users SET name = ?, email = ?, phone = ?, employee_id = ?, address = ?, role_id = ?, department_id = ?, language = ?, status = ?, permissions = ?, password_hash = ? WHERE user_id = ?',
                [name, email, phone || null, employee_id || null, userAddress, role_id, department_id || null, safeLang, safeStatus, permissions ? JSON.stringify(permissions) : null, hashedPassword, id]
            );
        } else {
            await db.execute(
                'UPDATE users SET name = ?, email = ?, phone = ?, employee_id = ?, address = ?, role_id = ?, department_id = ?, language = ?, status = ?, permissions = ? WHERE user_id = ?',
                [name, email, phone || null, employee_id || null, userAddress, role_id, department_id || null, safeLang, safeStatus, permissions ? JSON.stringify(permissions) : null, id]
            );
        }

        // Auto-assign department manager if user's role is Manager and department is specified
        const finalRoleId = role_id || current.role_id;
        const finalDeptId = (department_id !== undefined && department_id !== '') ? department_id : current.department_id;

        if (finalRoleId) {
            const [[roleRow]] = await db.execute('SELECT name FROM roles WHERE role_id = ?', [finalRoleId]);
            const isManager = roleRow && (roleRow.name.toLowerCase().includes('manager') || finalRoleId === 'manager');
            if (isManager && finalDeptId) {
                await db.execute('UPDATE departments SET manager_id = ? WHERE id = ?', [id, finalDeptId]);
            } else if (!isManager) {
                await db.execute('UPDATE departments SET manager_id = NULL WHERE manager_id = ?', [id]);
            }
        }

        res.json({ message: 'User updated successfully' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            let field = 'A unique field';
            if (err.message.includes('email')) field = 'Email';
            else if (err.message.includes('phone')) field = 'Phone';
            else if (err.message.includes('employee_id')) field = 'Employee ID';
            return res.status(400).json({ success: false, message: `${field} already exists.` });
        }
        res.status(500).json({ message: err.message });
    }
};

exports.resetPassword = async (req, res) => {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 6) {
        return res.status(400).json({ message: 'New password must be at least 6 characters long' });
    }

    try {
        // PBAC constraint for managers
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            const [[targetUser]] = await db.execute('SELECT department_id FROM users WHERE user_id = ?', [id]);
            if (targetUser && targetUser.department_id !== req.user.department_id) {
                return res.status(403).json({ message: 'Unauthorized to reset password for user in another department' });
            }
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await db.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashedPassword, id]);
        res.json({ message: 'Password reset successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

/**
 * Request OTP for Password Reset / Change Password
 */
exports.requestPasswordResetOtp = async (req, res) => {
    const rawTargetId = req.body.target_user_id || req.params.id || (req.user ? (req.user.id || req.user.user_id) : null);
    const targetUserId = parseInt(rawTargetId, 10);

    if (!targetUserId || isNaN(targetUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing user ID for password reset.' });
    }

    try {
        const [[targetUser]] = await db.execute(
            'SELECT user_id, name, email, phone, department_id FROM users WHERE user_id = ?', 
            [targetUserId]
        );

        if (!targetUser) {
            return res.status(404).json({ success: false, message: 'User account not found.' });
        }

        if (!targetUser.email) {
            return res.status(400).json({ success: false, message: 'User does not have a registered email address for OTP delivery.' });
        }

        // PBAC constraint for managers
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            if (targetUser.department_id !== req.user.department_id) {
                return res.status(403).json({ success: false, message: 'Unauthorized to reset password for user in another department' });
            }
        }

        const existing = otpStore.get(targetUser.user_id);
        const now = Date.now();

        // Check 2-minute lock out penalty if failed attempts >= 4
        if (existing && existing.lockedUntil && now < existing.lockedUntil) {
            const remainingSec = Math.ceil((existing.lockedUntil - now) / 1000);
            return res.status(429).json({
                success: false,
                locked: true,
                message: `Too many failed attempts. Please wait ${remainingSec} seconds before trying again.`
            });
        }

        // Check resend cooldown (30 seconds)
        if (existing && existing.lastSentAt && (now - existing.lastSentAt < 30000)) {
            const waitSec = Math.ceil((30000 - (now - existing.lastSentAt)) / 1000);
            return res.status(429).json({
                success: false,
                message: `Please wait ${waitSec} seconds before resending OTP.`
            });
        }

        // Generate random 4-digit numeric OTP
        const otpCode = String(Math.floor(1000 + Math.random() * 9000));
        const expiresAt = now + (10 * 60 * 1000); // 10 minutes

        otpStore.set(targetUser.user_id, {
            otp: otpCode,
            expiresAt,
            attempts: 0,
            lockedUntil: null,
            lastSentAt: now
        });

        // Send OTP email
        await sendOtpEmail({
            email: targetUser.email,
            name: targetUser.name,
            otp: otpCode
        });

        const maskedEmail = targetUser.email.replace(/^(.{2})(.*)(@.*)$/, (_, a, b, c) => a + '*'.repeat(Math.max(b.length, 3)) + c);

        res.json({
            success: true,
            message: `4-digit OTP sent successfully to ${maskedEmail}`,
            user_id: targetUser.user_id,
            email: targetUser.email,
            masked_email: maskedEmail
        });
    } catch (err) {
        console.error('Error in requestPasswordResetOtp:', err);
        res.status(500).json({ success: false, message: 'Failed to send OTP email: ' + err.message });
    }
};

/**
 * Verify OTP and Update Password (Maximum 4 attempts, 2-min lock)
 */
exports.verifyOtpAndUpdatePassword = async (req, res) => {
    const rawTargetId = req.body.target_user_id || req.params.id || (req.user ? (req.user.id || req.user.user_id) : null);
    const targetUserId = parseInt(rawTargetId, 10);
    const { otp, newPassword } = req.body;

    if (!targetUserId || isNaN(targetUserId)) {
        return res.status(400).json({ success: false, message: 'Invalid or missing user ID for password reset.' });
    }

    if (!newPassword || typeof newPassword !== 'string' || newPassword.trim().length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long' });
    }

    if (!otp || String(otp).trim().length !== 4) {
        return res.status(400).json({ success: false, message: 'Please enter a valid 4-digit OTP code' });
    }

    const now = Date.now();
    const targetIdNum = parseInt(targetUserId);
    const otpRecord = otpStore.get(targetIdNum);

    if (!otpRecord) {
        return res.status(400).json({ success: false, message: 'No OTP session found. Please click "Send OTP" first.' });
    }

    // Check Lockout
    if (otpRecord.lockedUntil && now < otpRecord.lockedUntil) {
        const remainingSec = Math.ceil((otpRecord.lockedUntil - now) / 1000);
        return res.status(429).json({
            success: false,
            locked: true,
            message: `Account verification locked due to failed attempts. Try again in ${remainingSec} seconds.`
        });
    }

    // Check Expiration
    if (now > otpRecord.expiresAt) {
        otpStore.delete(targetIdNum);
        return res.status(400).json({ success: false, message: 'OTP has expired. Please click "Resend OTP" for a new code.' });
    }

    // Verify 4-Digit OTP
    if (String(otpRecord.otp).trim() !== String(otp).trim()) {
        otpRecord.attempts += 1;

        if (otpRecord.attempts >= 4) {
            // Lock for 2 minutes (120,000 ms) after 4 failed attempts
            otpRecord.lockedUntil = now + (2 * 60 * 1000);
            return res.status(429).json({
                success: false,
                locked: true,
                attempts: otpRecord.attempts,
                message: 'Maximum 4 OTP attempts exceeded. Locked for 2 minutes before trying again.'
            });
        }

        const remainingAttempts = 4 - otpRecord.attempts;
        return res.status(400).json({
            success: false,
            attempts: otpRecord.attempts,
            remainingAttempts,
            message: `Invalid OTP code. You have ${remainingAttempts} attempt(s) remaining.`
        });
    }

    // OTP Correct! Hash and Update Password
    try {
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await db.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [hashedPassword, targetIdNum]);

        // Clear OTP Store for this user
        otpStore.delete(targetIdNum);

        res.json({
            success: true,
            message: 'Password updated successfully!'
        });
    } catch (err) {
        console.error('Error updating password via OTP:', err);
        res.status(500).json({ success: false, message: 'Failed to update password: ' + err.message });
    }
};

exports.deleteUser = async (req, res) => {
    const { id } = req.params;
    try {
        // PBAC constraint
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            const [[current]] = await db.execute('SELECT department_id FROM users WHERE user_id = ?', [id]);
            if (current && current.department_id !== req.user.department_id) {
                return res.status(403).json({ message: 'Unauthorized to delete this user' });
            }
        }
        
        await db.execute('DELETE FROM users WHERE user_id = ?', [id]);
        res.json({ message: 'Staff deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.registerFcmToken = async (req, res) => {
    const { token, device_type } = req.body;
    const userId = req.user.id;

    if (!token) {
        return res.status(400).json({ message: 'Token is required' });
    }

    try {
        await db.execute(
            `INSERT INTO user_fcm_tokens (user_id, fcm_token, device_type) 
             VALUES (?, ?, ?) 
             ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
            [userId, token, device_type || 'web']
        );
        res.status(200).json({ message: 'FCM token registered successfully' });
    } catch (err) {
        console.error('Error registering FCM token:', err);
        res.status(500).json({ message: 'Error registering FCM token' });
    }
};

exports.deleteFcmToken = async (req, res) => {
    const { token } = req.query;
    const userId = req.user.id;

    if (!token) {
        return res.status(400).json({ message: 'Token is required' });
    }

    try {
        await db.execute(
            'DELETE FROM user_fcm_tokens WHERE fcm_token = ? AND user_id = ?',
            [token, userId]
        );
        res.status(200).json({ message: 'FCM token deleted successfully' });
    } catch (err) {
        console.error('Error deleting FCM token:', err);
        res.status(500).json({ message: 'Error deleting FCM token' });
    }
};

exports.toggleUserStatus = async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    
    if (!status || (status !== 'active' && status !== 'inactive')) {
        return res.status(400).json({ success: false, message: 'Invalid status value. Must be active or inactive.' });
    }

    try {
        // Fetch current row
        const [[current]] = await db.execute(
            'SELECT department_id FROM users WHERE user_id = ?', [id]
        );

        if (!current) return res.status(404).json({ success: false, message: 'User not found' });

        // PBAC: If requester is a Manager, ensure they are only editing a user in their department
        if (req.user && req.user.is_manager && req.user.role !== 'admin' && req.user.role !== 'super-admin') {
            if (current.department_id !== req.user.department_id) {
                return res.status(403).json({ success: false, message: 'Unauthorized to edit this user' });
            }
        }

        await db.execute('UPDATE users SET status = ? WHERE user_id = ?', [status, id]);
        res.json({ success: true, message: `User status updated to ${status}` });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Fetch all users from Zoho Books organization for mapping dropdown
 */
exports.getZohoUsers = async (req, res) => {
    try {
        const orgId = process.env.ZOHO_ORGANIZATION_ID;
        if (!orgId) return res.json({ success: true, users: [] });

        const headers = await zohoAuth.getAuthHeaders();
        const response = await axios.get(
            `${zohoAuth.apiDomain}/users?organization_id=${orgId}`,
            { headers }
        );

        const zohoUsers = (response.data?.users || []).map(u => ({
            zoho_user_id: u.user_id,
            name: u.name,
            email: u.email,
            role_name: u.role_name,
            status: u.status
        }));

        res.json({ success: true, users: zohoUsers });
    } catch (err) {
        console.error('getZohoUsers Error:', err.response?.data || err.message);
        res.status(500).json({ success: false, message: 'Failed to fetch Zoho users: ' + (err.response?.data?.message || err.message) });
    }
};

/**
 * Get all existing CRM -> Zoho user mappings
 */
exports.getZohoUserMappings = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT m.*, u.name as crm_user_name, u.email as crm_user_email
            FROM zoho_user_mapping m
            JOIN users u ON m.crm_user_id = u.user_id
        `);
        res.json({ success: true, mappings: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Save or update CRM User -> Zoho Books User Mapping
 */
exports.saveZohoUserMapping = async (req, res) => {
    const { id } = req.params;
    const { zoho_user_id, zoho_user_name, zoho_user_email } = req.body;

    if (!zoho_user_id) {
        // If empty, remove mapping
        try {
            await db.query('DELETE FROM zoho_user_mapping WHERE crm_user_id = ?', [id]);
            return res.json({ success: true, message: 'Zoho mapping removed successfully' });
        } catch (err) {
            return res.status(500).json({ success: false, message: err.message });
        }
    }

    try {
        await db.query(`
            INSERT INTO zoho_user_mapping (crm_user_id, zoho_user_id, zoho_user_name, zoho_user_email)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                zoho_user_id = VALUES(zoho_user_id),
                zoho_user_name = VALUES(zoho_user_name),
                zoho_user_email = VALUES(zoho_user_email),
                updated_at = NOW()
        `, [id, zoho_user_id, zoho_user_name || '', zoho_user_email || '']);

        res.json({
            success: true,
            message: `User successfully mapped to Zoho Books user "${zoho_user_name || zoho_user_id}"`
        });
    } catch (err) {
        console.error('saveZohoUserMapping Error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Generate per-user Zoho OAuth URL so each Billing employee can connect their own Zoho account
 */
exports.getZohoConnectStatus = async (req, res) => {
    try {
        const crmUserId = req.user.id || req.user.user_id;
        const [rows] = await db.query(
            'SELECT zoho_refresh_token FROM zoho_user_mapping WHERE crm_user_id = ? LIMIT 1',
            [crmUserId]
        );
        const connected = Boolean(rows[0]?.zoho_refresh_token);
        res.json({ success: true, connected });
    } catch (err) {
        res.status(500).json({ success: false, connected: false, message: err.message });
    }
};

exports.getZohoConnectUrl = async (req, res) => {
    try {
        const crmUserId = req.user.id || req.user.user_id;
        const callbackUrl = `${req.protocol}://${req.get('host')}/api/users/zoho-callback`;
        const scopes = [
            'ZohoBooks.salesorders.ALL',
            'ZohoBooks.invoices.ALL',
            'ZohoBooks.customerpayments.ALL',
            'ZohoBooks.contacts.ALL',
            'ZohoBooks.settings.READ',
            'ZohoBooks.reports.READ'
        ].join(',');
        const accountsUrl = process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
        const clientId = process.env.ZOHO_CLIENT_ID || '';
        const url = `${accountsUrl}/oauth/v2/auth?scope=${scopes}&client_id=${clientId}&response_type=code&access_type=offline&redirect_uri=${encodeURIComponent(callbackUrl)}&prompt=consent&state=${crmUserId}`;
        res.json({ success: true, url });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * Handle Zoho OAuth callback and save per-user refresh_token in zoho_user_mapping
 */
exports.handleZohoConnectCallback = async (req, res) => {
    try {
        const { code, state } = req.query;
        const crmUserId = parseInt(state, 10);
        if (!code || !crmUserId) {
            return res.status(400).send('<h3>Invalid Zoho OAuth callback</h3>');
        }
        const callbackUrl = `${req.protocol}://${req.get('host')}/api/users/zoho-callback`;
        const accountsUrl = process.env.ZOHO_ACCOUNTS_URL || 'https://accounts.zoho.in';
        const params = new URLSearchParams({
            code,
            client_id: process.env.ZOHO_CLIENT_ID || '',
            client_secret: process.env.ZOHO_CLIENT_SECRET || '',
            redirect_uri: callbackUrl,
            grant_type: 'authorization_code'
        });
        const tokenRes = await axios.post(`${accountsUrl}/oauth/v2/token`, params.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        const refreshToken = tokenRes.data?.refresh_token;
        if (!refreshToken) {
            return res.status(400).send('<h3>No refresh token returned by Zoho. Please revoke &amp; retry.</h3>');
        }

        await db.query(`
            INSERT INTO zoho_user_mapping (crm_user_id, zoho_user_id, zoho_refresh_token)
            VALUES (?, '', ?)
            ON DUPLICATE KEY UPDATE zoho_refresh_token = VALUES(zoho_refresh_token)
        `, [crmUserId, refreshToken]);

        res.send('<html><body style="font-family:sans-serif;text-align:center;padding:48px;"><h2 style="color:#059669;">&#10004; Zoho Books Account Connected!</h2><p>Your Zoho Books actions will now appear under your own name. You can close this tab.</p></body></html>');
    } catch (err) {
        res.status(500).send(`<h3>Zoho Connection Error: ${err.message}</h3>`);
    }
};


