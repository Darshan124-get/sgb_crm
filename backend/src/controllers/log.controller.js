const pool = require('../config/db');

exports.getSystemLogs = async (req, res) => {
    try {
        // ─── Step 1: Ensure system_logs table exists ───
        await pool.execute(`
            CREATE TABLE IF NOT EXISTS system_logs (
                log_id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NULL,
                action VARCHAR(255) NOT NULL,
                module VARCHAR(100) NULL,
                details TEXT NULL,
                ip_address VARCHAR(45) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
            )
        `);

        // ─── Step 2: Auto-Cleanup (Delete logs older than 72 hours) ───
        // This keeps the system_logs table lean.
        await pool.execute(`
            DELETE FROM system_logs 
            WHERE created_at < NOW() - INTERVAL 72 HOUR
        `);

        // ─── Step 3: Aggregate logs from the last 72 hours across all modules ───
        const queries = [
            pool.execute(`
                SELECT 
                    CAST(l.log_id AS CHAR) as id,
                    l.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    COALESCE(NULLIF(TRIM(l.module), ''), 'System') as module,
                    l.action,
                    l.details,
                    l.ip_address
                FROM system_logs l
                LEFT JOIN users u ON l.user_id = u.user_id
                WHERE l.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY l.created_at DESC LIMIT 200
            `),
            pool.execute(`
                SELECT 
                    CONCAT('ln_', ln.note_id) as id,
                    ln.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Leads' as module,
                    CASE
                        WHEN LOWER(ln.note) LIKE '%transferred%' THEN 'Lead Transfer'
                        WHEN LOWER(ln.note) LIKE '%assigned%' THEN 'Lead Assigned'
                        WHEN LOWER(ln.note) LIKE '%status%' THEN 'Status Update'
                        WHEN LOWER(ln.note) LIKE '%follow%' OR LOWER(ln.note) LIKE '%callback%' THEN 'Follow-up'
                        WHEN LOWER(ln.note) LIKE '%call%' THEN 'Call Activity'
                        ELSE 'Note/Activity'
                    END as action,
                    CONCAT('Lead #', ln.lead_id, ': ', LEFT(ln.note, 220)) as details,
                    NULL as ip_address
                FROM lead_notes ln
                LEFT JOIN users u ON ln.user_id = u.user_id
                WHERE ln.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY ln.created_at DESC LIMIT 200
            `),
            pool.execute(`
                SELECT 
                    CONCAT('inv_', il.log_id) as id,
                    il.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Inventory' as module,
                    CONCAT(UPPER(il.type), ' - ', COALESCE(p.name, 'Product')) as action,
                    CONCAT('Qty: ', il.quantity, ' | ', COALESCE(il.reference_type, 'Stock')) as details,
                    NULL as ip_address
                FROM inventory_logs il
                LEFT JOIN users u ON il.created_by = u.user_id
                LEFT JOIN products p ON il.product_id = p.product_id
                WHERE il.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY il.created_at DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('rm_', rml.id) as id,
                    rml.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Raw Material' as module,
                    CONCAT(UPPER(rml.type), ' - ', COALESCE(rm.name, 'Material')) as action,
                    CONCAT('Qty: ', rml.quantity, COALESCE(CONCAT(' | ', rml.note), '')) as details,
                    NULL as ip_address
                FROM raw_material_logs rml
                LEFT JOIN users u ON rml.created_by = u.user_id
                LEFT JOIN raw_materials rm ON rml.raw_material_id = rm.id
                WHERE rml.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY rml.created_at DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('bill_', bl.log_id) as id,
                    bl.timestamp as created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Billing' as module,
                    bl.action,
                    CONCAT('Order #', COALESCE(bl.order_id, 'N/A'), ' | ', COALESCE(bl.new_value, '')) as details,
                    NULL as ip_address
                FROM invoice_logs bl
                LEFT JOIN users u ON bl.changed_by = u.user_id
                WHERE bl.timestamp >= NOW() - INTERVAL 72 HOUR
                ORDER BY bl.timestamp DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('dlr_', dal.log_id) as id,
                    dal.created_at,
                    COALESCE(dal.user_name, u.name, 'Dealer') as user_name,
                    CASE
                        WHEN dal.module IS NOT NULL AND TRIM(dal.module) != '' THEN CONCAT('Dealer · ', dal.module)
                        ELSE 'Dealer'
                    END as module,
                    dal.action,
                    dal.details,
                    dal.ip_address
                FROM dealer_activity_logs dal
                LEFT JOIN users u ON dal.user_id = u.user_id
                WHERE dal.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY dal.created_at DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('cb_', cal.id) as id,
                    cal.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Chatbot' as module,
                    cal.action,
                    CONCAT('Flow #', COALESCE(cal.flow_id, 'N/A'), COALESCE(CONCAT(' | v', cal.version_id), '')) as details,
                    NULL as ip_address
                FROM chatbot_audit_logs cal
                LEFT JOIN users u ON cal.user_id = u.user_id
                WHERE cal.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY cal.created_at DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('tel_', tal.id) as id,
                    tal.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Telephony' as module,
                    tal.action,
                    CONCAT(COALESCE(tal.entity_type, 'Call'), ' #', COALESCE(tal.entity_id, '-'), ' (', COALESCE(tal.sync_source, 'Acefone'), ')') as details,
                    tal.ip_address
                FROM telephony_audit_logs tal
                LEFT JOIN users u ON tal.admin_user_id = u.user_id
                WHERE tal.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY tal.created_at DESC LIMIT 150
            `),
            pool.execute(`
                SELECT 
                    CONCAT('cs_', csl.log_id) as id,
                    csl.created_at,
                    COALESCE(u.name, 'System') as user_name,
                    'Customer Support' as module,
                    csl.action,
                    CONCAT('Job Card #', csl.job_card_id, ': ', COALESCE(csl.previous_status, ''), ' → ', COALESCE(csl.new_status, ''), COALESCE(CONCAT(' | ', csl.notes), '')) as details,
                    NULL as ip_address
                FROM customer_support_job_card_logs csl
                LEFT JOIN users u ON csl.performed_by = u.user_id
                WHERE csl.created_at >= NOW() - INTERVAL 72 HOUR
                ORDER BY csl.created_at DESC LIMIT 150
            `)
        ];

        const results = await Promise.allSettled(queries);
        const logs = [];
        for (const r of results) {
            if (r.status === 'fulfilled' && Array.isArray(r.value[0])) {
                logs.push(...r.value[0]);
            }
        }
        logs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        res.json(logs.slice(0, 600));
    } catch (error) {
        console.error('Error fetching logs:', error);
        res.status(500).json({ 
            error: 'Internal server error',
            message: error.message
        });
    }
};
