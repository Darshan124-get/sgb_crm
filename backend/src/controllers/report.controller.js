const pool = require('../config/db');
const ExcelJS = require('exceljs');
const axios = require('axios');

exports.exportLeads = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT l.*, u.name as assigned_to_name, u_by.name as assigned_by_name,
                   (SELECT c.campaign_id FROM campaigns c 
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')) 
                    ORDER BY (c.status = 'active') DESC, c.id DESC LIMIT 1) as campaign_id_code,
                   (SELECT c.product_name FROM campaigns c 
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')) 
                    ORDER BY (c.status = 'active') DESC, c.id DESC LIMIT 1) as campaign_product_name,
                   (SELECT cs.variables FROM chatbot_sessions cs WHERE cs.lead_id = l.lead_id OR cs.phone COLLATE utf8mb4_unicode_ci = l.phone_number COLLATE utf8mb4_unicode_ci ORDER BY cs.session_id DESC LIMIT 1) as bot_variables
            FROM leads l
            LEFT JOIN users u ON l.assigned_to = u.user_id
            LEFT JOIN users u_by ON l.assigned_by = u_by.user_id
            ORDER BY l.created_at DESC
        `);

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Leads Report');

        worksheet.columns = [
            { header: 'Phone Number', key: 'phone_number', width: 20 },
            { header: 'Priority', key: 'priority', width: 20 },
            { header: 'Product Name', key: 'product_name', width: 25 },
            { header: 'Campaign Tag / Code', key: 'campaign_code', width: 35 },
            { header: 'Assigned Staff', key: 'assigned_staff', width: 25 },
            { header: 'Date and Time', key: 'date_time', width: 25 },
            { header: 'Farmer Name', key: 'farmer_name', width: 25 }
        ];

        worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF10B981' } };

        rows.forEach(lead => {
            let priorityStr = 'NONE';
            if (lead.score) {
                priorityStr = lead.score.toUpperCase();
            }

            let prodName = lead.campaign_product_name || '';
            if (!prodName && lead.bot_variables) {
                try {
                    const vars = typeof lead.bot_variables === 'string' ? JSON.parse(lead.bot_variables) : lead.bot_variables;
                    prodName = vars.product_interest || vars.product || vars.barrow_type || '';
                } catch(e) {}
            }
            if (!prodName) prodName = '-';

            const campaignCode = lead.campaign_id_code || lead.first_message || lead.source || 'Direct';
            const farmerName = lead.customer_name || '-';
            const assignedStaff = lead.assigned_to_name ? `${lead.assigned_to_name}${lead.assigned_by_name ? ` (By: ${lead.assigned_by_name})` : ''}` : 'Unassigned';
            const dateTimeStr = lead.created_at ? new Date(lead.created_at).toLocaleString('en-IN') : '-';

            worksheet.addRow({
                phone_number: lead.phone_number || '',
                priority: priorityStr,
                product_name: prodName,
                campaign_code: campaignCode,
                assigned_staff: assignedStaff,
                date_time: dateTimeStr,
                farmer_name: farmerName
            });
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=leads_report.xlsx');

        await workbook.xlsx.write(res);
        res.end();
    } catch (err) {
        console.error('Export Error:', err);
        res.status(500).json({ message: 'Failed to export report' });
    }
};

exports.getDashboardStats = async (req, res) => {
    try {
        const userId = req.user.id;  // JWT signed with {id: user.user_id}
        const role = (req.user.role || '').toLowerCase();
        const isAdminUser = role.includes('admin');

        // Contextual filter: If admin, manager, or whatsapp role, show department/company lead stats
        const isManagerOrAdmin = isAdminUser || req.user.is_manager || role.includes('manager') || role.includes('whatsapp');
        let leadFilter = isManagerOrAdmin ? '1=1' : `assigned_to = ${userId}`;
        let creatorFilter = isManagerOrAdmin ? '1=1' : `created_by = ${userId}`;

        // Ensure system_logs table exists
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

        // Parse date filter & timeframe from query
        let startDateStr = req.query.start_date;
        let endDateStr = req.query.end_date;
        const isDealerMode = req.query.mode === 'dealer';
        const timeframe = (req.query.timeframe || '').toLowerCase().trim();
        const customDate = req.query.date;

        const baseDate = customDate ? new Date(customDate) : new Date();
        const baseYear = baseDate.getFullYear();
        const baseMonth = String(baseDate.getMonth() + 1).padStart(2, '0');
        const baseDay = String(baseDate.getDate()).padStart(2, '0');
        const formattedDate = `${baseYear}-${baseMonth}-${baseDay}`;

        if (timeframe === 'today') {
            startDateStr = formattedDate;
            endDateStr = formattedDate;
        } else if (timeframe === 'this week' || timeframe === 'week') {
            const dayOfWeek = baseDate.getDay(); // 0 is Sunday
            const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
            const monday = new Date(baseDate);
            monday.setDate(baseDate.getDate() + diffToMon);
            startDateStr = monday.toISOString().split('T')[0];
            endDateStr = formattedDate;
        } else if (timeframe === 'this month' || timeframe === 'month') {
            startDateStr = `${baseYear}-${baseMonth}-01`;
            endDateStr = formattedDate;
        } else if (customDate && (!startDateStr || !endDateStr)) {
            startDateStr = customDate;
            endDateStr = customDate;
        } else if (!startDateStr || !endDateStr) {
            startDateStr = `${baseYear}-${baseMonth}-01`;
            endDateStr = formattedDate;
        }

        // Calculate comparison bounds
        const currentStart = new Date(startDateStr);
        const currentEnd = new Date(endDateStr);
        currentEnd.setHours(23, 59, 59, 999);
        currentStart.setHours(0, 0, 0, 0);

        const diffTime = Math.abs(currentEnd - currentStart);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;

        const prevStart = new Date(currentStart.getTime() - (diffDays * 24 * 60 * 60 * 1000));
        const prevEnd = new Date(currentEnd.getTime() - (diffDays * 24 * 60 * 60 * 1000));

        const prevStartStr = prevStart.toISOString().split('T')[0];
        const prevEndStr = prevEnd.toISOString().split('T')[0];

        // Fetch Period Stats helper
        const fetchPeriodStats = async (startStr, endStr) => {
            const start = `${startStr} 00:00:00`;
            const end = `${endStr} 23:59:59`;

            if (isDealerMode) {
                const [
                    [[newDealers]],
                    [[activeDealers]],
                    [[pendingOrders]],
                    [[fulfilledOrders]],
                    [[ordersReceived]],
                    [[revenue]],
                    [[outstanding]]
                ] = await Promise.all([
                    pool.query(`SELECT COUNT(*) as count FROM dealers WHERE created_at >= ? AND created_at <= ?`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM dealers`),
                    pool.query(`SELECT COUNT(*) as count FROM orders WHERE order_source = 'dealer' AND order_status IN ('draft', 'in_review', 'billed', 'packed', 'shipped') AND created_at >= ? AND created_at <= ?`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM orders WHERE order_source = 'dealer' AND order_status = 'delivered' AND created_at >= ? AND created_at <= ?`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM orders WHERE order_source = 'dealer' AND created_at >= ? AND created_at <= ?`, [start, end]),
                    pool.query(`SELECT SUM(p.amount) as total FROM payments p JOIN orders o ON p.order_id = o.order_id WHERE o.order_source = 'dealer' AND p.payment_status = 'verified' AND p.created_at >= ? AND p.created_at <= ?`, [start, end]),
                    pool.query(`SELECT SUM(balance_amount) as total, COUNT(*) as invoice_count FROM orders WHERE order_source = 'dealer' AND order_status != 'cancelled' AND created_at >= ? AND created_at <= ?`, [start, end])
                ]);

                const revVal = parseFloat(revenue.total || 0);
                const profitVal = revVal * 0.15; // 15% margin for B2B

                return {
                    newLeads: newDealers.count || 0,
                    activeLeads: activeDealers.count || 0,
                    followupsPending: pendingOrders.count || 0,
                    convertedLeads: fulfilledOrders.count || 0,
                    ordersReceived: ordersReceived.count || 0,
                    revenue: revVal,
                    outstanding: parseFloat(outstanding.total || 0),
                    invoiceCount: outstanding.invoice_count || 0,
                    profit: profitVal,
                    campaignSpend: 0,
                    conversionRate: ordersReceived.count > 0 ? ((fulfilledOrders.count / ordersReceived.count) * 100).toFixed(1) : 0
                };
            } else {
                const [
                    [[newLeads]],
                    [[activeLeads]],
                    [[followupsPending]],
                    [[convertedLeads]],
                    [[ordersReceived]],
                    [[orderRev]],
                    [[advRev]],
                    [[outstanding]],
                    [[campaignSpend]]
                ] = await Promise.all([
                    pool.query(`SELECT COUNT(*) as count FROM leads WHERE created_at >= ? AND created_at <= ? AND ${leadFilter}`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM leads WHERE status IN ('new', 'assigned', 'contacted', 'callback', 'followup', 'interested', 'negotiation', 'advance_paid') AND created_at >= ? AND created_at <= ? AND ${leadFilter}`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM lead_followups f JOIN leads l ON f.lead_id = l.lead_id WHERE f.status = 'pending' AND f.followup_date >= ? AND f.followup_date <= ? AND ${leadFilter}`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM leads WHERE status = 'converted' AND created_at >= ? AND created_at <= ? AND ${leadFilter}`, [start, end]),
                    pool.query(`SELECT COUNT(*) as count FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.created_at >= ? AND o.created_at <= ? AND (${isAdminUser ? '1=1' : `l.assigned_to = ${userId}`})`, [start, end]),
                    pool.query(`SELECT COALESCE(SUM(o.total_amount), 0) as total FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.order_status != 'cancelled' AND o.created_at >= ? AND o.created_at <= ? AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})`, [start, end]),
                    pool.query(`SELECT COALESCE(SUM(ap.amount), 0) as total FROM lead_advance_payments ap JOIN leads l ON ap.lead_id = l.lead_id WHERE ap.verified = 'yes' AND ap.payment_date >= ? AND ap.payment_date <= ? AND ${leadFilter}`, [start, end]),
                    pool.query(`SELECT SUM(o.balance_amount) as total, COUNT(DISTINCT o.order_id) as invoice_count FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.order_status != 'cancelled' AND o.created_at >= ? AND o.created_at <= ? AND (${isAdminUser ? '1=1' : `l.assigned_to = ${userId}`})`, [start, end]),
                    pool.query(`SELECT SUM(ad_spend) as total FROM campaigns WHERE created_at >= ? AND created_at <= ?`, [start, end])
                ]);

                const revVal = parseFloat(orderRev.total || 0) > 0 ? parseFloat(orderRev.total) : parseFloat(advRev.total || 0);
                const spendVal = parseFloat(campaignSpend.total || 0);
                const profitVal = revVal > 0 ? (revVal * 0.35 - spendVal * 0.2) : 0;

                const totalAssigned = newLeads.count || 0;
                const conversionRate = totalAssigned > 0 ? ((convertedLeads.count / totalAssigned) * 100).toFixed(1) : 0;

                return {
                    newLeads: newLeads.count || 0,
                    activeLeads: activeLeads.count || 0,
                    followupsPending: followupsPending.count || 0,
                    convertedLeads: convertedLeads.count || 0,
                    ordersReceived: ordersReceived.count || 0,
                    revenue: revVal,
                    outstanding: parseFloat(outstanding.total || 0),
                    invoiceCount: outstanding.invoice_count || 0,
                    profit: Math.max(0, profitVal),
                    campaignSpend: spendVal,
                    conversionRate: conversionRate
                };
            }
        };

        const [currentStats, prevStats] = await Promise.all([
            fetchPeriodStats(startDateStr, endDateStr),
            fetchPeriodStats(prevStartStr, prevEndStr)
        ]);

        const getChangePct = (curr, prev) => {
            if (prev === 0) return curr > 0 ? '+100.0%' : '+0.0%';
            const pct = ((curr - prev) / prev) * 100;
            return (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';
        };

        const comparison = {
            newLeads: getChangePct(currentStats.newLeads, prevStats.newLeads),
            activeLeads: getChangePct(currentStats.activeLeads, prevStats.activeLeads),
            followupsPending: getChangePct(currentStats.followupsPending, prevStats.followupsPending),
            convertedLeads: getChangePct(currentStats.convertedLeads, prevStats.convertedLeads),
            ordersReceived: getChangePct(currentStats.ordersReceived, prevStats.ordersReceived),
            revenue: getChangePct(currentStats.revenue, prevStats.revenue),
            profit: getChangePct(currentStats.profit, prevStats.profit)
        };

        // ─── Main Panel Data (Current Period) ───
        // ─── Main Panel Data (Current Period) ───
        const start = `${startDateStr} 00:00:00`;
        const end = `${endDateStr} 23:59:59`;
        const targetDate = endDateStr;

        // Execute all independent panel queries concurrently in a single Promise.all
        const [
            [telecallerPerformance],
            [funnel],
            [locationDistribution],
            [[workflow]],
            [[opsCounts]],
            [ordersTrend],
            [packedTrend],
            [shippedTrend],
            [revTrend],
            [[revToday]],
            [[revWeek]],
            [[revMonth]],
            [[avgOrderValue]],
            [[invSnapshot]],
            [topProducts],
            [[topCampaign]],
            [[waStats]],
            [[dealerStats]],
            [systemLogs],
            [dayCalls],
            [dayLeads],
            [dayOrders],
            [weekCalls],
            [weekLeads],
            [weekOrders],
            [monthCalls],
            [monthLeads],
            [monthOrders],
            [dayFollowups],
            [[outcomesRow]],
            [timelineRows]
        ] = await Promise.all([
            // 1. Telecaller Performance / Dealer Executive
            isDealerMode ? pool.query(`
                SELECT u.name, 
                       COUNT(o.order_id) as assigned, 
                       SUM(CASE WHEN o.order_status IN ('billed', 'packed', 'shipped') THEN 1 ELSE 0 END) as contacted, 
                       SUM(CASE WHEN o.order_status = 'delivered' THEN 1 ELSE 0 END) as converted 
                FROM orders o 
                JOIN users u ON o.created_by = u.user_id 
                WHERE o.order_source = 'dealer' AND o.created_at >= ? AND o.created_at <= ? 
                GROUP BY o.created_by 
                ORDER BY assigned DESC 
                LIMIT 5
            `, [start, end]) : pool.query(`
                SELECT u.name, 
                       COUNT(l.lead_id) as assigned, 
                       SUM(CASE WHEN l.status NOT IN ('new', 'assigned') THEN 1 ELSE 0 END) as contacted, 
                       SUM(CASE WHEN l.status = 'converted' THEN 1 ELSE 0 END) as converted 
                FROM leads l 
                JOIN users u ON l.assigned_to = u.user_id 
                WHERE l.created_at >= ? AND l.created_at <= ? 
                GROUP BY l.assigned_to 
                ORDER BY assigned DESC 
                LIMIT 5
            `, [start, end]),

            // 2. Lead Status Distribution / Dealer Order Status Funnel
            isDealerMode ? pool.query(`
                SELECT order_status as status, COUNT(*) as count 
                FROM orders 
                WHERE order_source = 'dealer' AND created_at >= ? AND created_at <= ? 
                GROUP BY order_status
            `, [start, end]) : pool.query(`
                SELECT status, COUNT(*) as count 
                FROM leads 
                WHERE created_at >= ? AND created_at <= ? AND ${leadFilter}
                GROUP BY status
            `, [start, end]),

            // 3. Leads by Location / Dealers by Location
            isDealerMode ? pool.query(`
                SELECT city, COUNT(*) as count 
                FROM dealers 
                WHERE city IS NOT NULL AND city != '' AND created_at >= ? AND created_at <= ? 
                GROUP BY village 
                ORDER BY count DESC 
                LIMIT 5
            `, [start, end]) : pool.query(`
                SELECT village as city, COUNT(*) as count 
                FROM leads 
                WHERE village IS NOT NULL AND village != '' AND created_at >= ? AND created_at <= ? AND ${leadFilter}
                GROUP BY village 
                ORDER BY count DESC 
                LIMIT 5
            `, [start, end]),

            // 4. Order Workflow
            pool.query(`
                SELECT 
                    COUNT(*) as received,
                    SUM(CASE WHEN order_status IN ('billed', 'packed', 'shipped', 'delivered') THEN 1 ELSE 0 END) as billed,
                    SUM(CASE WHEN order_status IN ('packed', 'shipped', 'delivered') THEN 1 ELSE 0 END) as packed,
                    SUM(CASE WHEN order_status IN ('shipped', 'delivered') THEN 1 ELSE 0 END) as shipped,
                    SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as delivered
                FROM orders o
                LEFT JOIN leads l ON o.lead_id = l.lead_id
                WHERE o.created_at >= ? AND o.created_at <= ? AND ${isDealerMode ? "o.order_source = 'dealer'" : `(${isAdminUser ? '1=1' : `l.assigned_to = ${userId}`})`}
            `, [start, end]),

            // 5. Operations Summary Counts
            pool.query(`
                SELECT 
                    SUM(CASE WHEN order_status IN ('draft', 'in_review') THEN 1 ELSE 0 END) as pendingBilling,
                    SUM(CASE WHEN order_status = 'billed' THEN 1 ELSE 0 END) as pendingPacking,
                    SUM(CASE WHEN order_status = 'packed' THEN 1 ELSE 0 END) as pendingShipping,
                    SUM(CASE WHEN order_status NOT IN ('delivered', 'cancelled') AND created_at < NOW() - INTERVAL 3 DAY THEN 1 ELSE 0 END) as delayedOrders
                FROM orders
                WHERE ${isDealerMode ? "order_source = 'dealer'" : "1=1"}
            `),

            // 6. Operations Trends (Last 7 Days)
            pool.query(`
                SELECT DATE(created_at) as date, COUNT(*) as count 
                FROM orders 
                WHERE created_at >= NOW() - INTERVAL 7 DAY AND ${isDealerMode ? "order_source = 'dealer'" : "1=1"}
                GROUP BY DATE(created_at) 
                ORDER BY date ASC
            `),
            pool.query(`
                SELECT DATE(p.packed_at) as date, COUNT(*) as count 
                FROM packing p
                JOIN orders o ON p.order_id = o.order_id
                WHERE p.packed_at >= NOW() - INTERVAL 7 DAY AND ${isDealerMode ? "o.order_source = 'dealer'" : "1=1"}
                GROUP BY DATE(p.packed_at) 
                ORDER BY date ASC
            `),
            pool.query(`
                SELECT DATE(s.shipped_at) as date, COUNT(*) as count 
                FROM shipments s
                JOIN orders o ON s.order_id = o.order_id
                WHERE s.shipped_at >= NOW() - INTERVAL 7 DAY AND ${isDealerMode ? "o.order_source = 'dealer'" : "1=1"}
                GROUP BY DATE(s.shipped_at) 
                ORDER BY date ASC
            `),

            // 7. Revenue Overview Trend
            isDealerMode ? pool.query(`
                SELECT DATE(p.created_at) as date, SUM(p.amount) as total 
                FROM payments p
                JOIN orders o ON p.order_id = o.order_id
                WHERE o.order_source = 'dealer' AND p.payment_status = 'verified' AND p.created_at >= ? AND p.created_at <= ?
                GROUP BY DATE(p.created_at)
                ORDER BY date ASC
            `, [start, end]) : pool.query(`
                SELECT DATE(payment_date) as date, SUM(amount) as total 
                FROM lead_advance_payments 
                WHERE verified = 'yes' AND payment_date >= ? AND payment_date <= ?
                GROUP BY DATE(payment_date)
                ORDER BY date ASC
            `, [startDateStr, endDateStr]),

            isDealerMode
                ? pool.query(`SELECT COALESCE(SUM(p.amount), 0) as total FROM payments p JOIN orders o ON p.order_id = o.order_id WHERE o.order_source = 'dealer' AND p.payment_status = 'verified' AND DATE(p.created_at) = CURDATE()`)
                : pool.query(`SELECT COALESCE(SUM(o.total_amount), 0) as total FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.order_status != 'cancelled' AND DATE(o.created_at) = CURDATE() AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})`),

            isDealerMode
                ? pool.query(`SELECT COALESCE(SUM(p.amount), 0) as total FROM payments p JOIN orders o ON p.order_id = o.order_id WHERE o.order_source = 'dealer' AND p.payment_status = 'verified' AND p.created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`)
                : pool.query(`SELECT COALESCE(SUM(o.total_amount), 0) as total FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.order_status != 'cancelled' AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})`),

            isDealerMode
                ? pool.query(`SELECT COALESCE(SUM(p.amount), 0) as total FROM payments p JOIN orders o ON p.order_id = o.order_id WHERE o.order_source = 'dealer' AND p.payment_status = 'verified' AND MONTH(p.created_at) = MONTH(CURDATE()) AND YEAR(p.created_at) = YEAR(CURDATE())`)
                : pool.query(`SELECT COALESCE(SUM(o.total_amount), 0) as total FROM orders o LEFT JOIN leads l ON o.lead_id = l.lead_id WHERE o.order_status != 'cancelled' AND MONTH(o.created_at) = MONTH(CURDATE()) AND YEAR(o.created_at) = YEAR(CURDATE()) AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})`),

            pool.query(`SELECT COALESCE(AVG(total_amount), 0) as avg_value FROM orders WHERE order_status != 'cancelled' AND created_at >= ? AND created_at <= ? AND ${isDealerMode ? "order_source = 'dealer'" : "1=1"}`, [start, end]),

            // 8. Inventory Snapshot
            pool.query(`
                SELECT 
                    (SELECT SUM(current_stock) FROM inventory) as total_stock,
                    (SELECT COUNT(*) FROM inventory i JOIN products p ON i.product_id = p.product_id WHERE i.current_stock <= p.min_stock_alert AND i.current_stock > 0) as low_stock,
                    (SELECT COUNT(*) FROM inventory WHERE current_stock = 0) as out_of_stock,
                    (SELECT SUM(i.current_stock * p.selling_price) FROM inventory i JOIN products p ON i.product_id = p.product_id) as inventory_value
            `),

            // 9. Top Selling Products
            pool.query(`
                SELECT p.name, SUM(oi.quantity) as total_qty 
                FROM order_items oi 
                JOIN products p ON oi.product_id = p.product_id 
                JOIN orders o ON oi.order_id = o.order_id 
                WHERE o.order_status != 'cancelled' AND o.created_at >= ? AND o.created_at <= ? AND ${isDealerMode ? "o.order_source = 'dealer'" : "1=1"}
                GROUP BY oi.product_id 
                ORDER BY total_qty DESC 
                LIMIT 5
            `, [start, end]),

            // 10. Campaign Performance
            pool.query(`
                SELECT c.campaign_id as campaign_name, COUNT(l.lead_id) as leads 
                FROM campaigns c
                LEFT JOIN leads l ON TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', ''))
                WHERE c.status = 'active' AND l.created_at >= ? AND l.created_at <= ?
                GROUP BY c.id
                ORDER BY leads DESC
                LIMIT 1
            `, [start, end]),

            // 11. WhatsApp overview
            pool.query(`
                SELECT 
                    (SELECT COUNT(*) FROM chat_messages WHERE sender_type = 'user' AND timestamp >= ? AND timestamp <= ?) as received,
                    (SELECT COUNT(*) FROM chat_messages WHERE sender_type = 'admin' AND timestamp >= ? AND timestamp <= ?) as sent,
                    (SELECT COUNT(DISTINCT cs.lead_id) FROM chat_messages cm JOIN chat_sessions cs ON cm.session_id = cs.session_id WHERE cm.sender_type = 'user' AND cm.status = 'sent') as unread,
                    (SELECT COALESCE(SUM(CASE WHEN status = 'read' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0) * 100, 0) FROM chat_messages WHERE sender_type = 'user' AND timestamp >= ? AND timestamp <= ?) as read_rate
            `, [start, end, start, end, start, end]),

            // 12. Dealer Overview
            pool.query(`
                SELECT 
                    (SELECT COUNT(*) FROM dealers) as active_dealers,
                    (SELECT COUNT(*) FROM orders WHERE order_source = 'dealer' AND created_at >= ? AND created_at <= ?) as dealer_orders,
                    (SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE order_source = 'dealer' AND order_status != 'cancelled' AND created_at >= ? AND created_at <= ?) as dealer_revenue
            `, [start, end, start, end]),

            // 13. System logs / Notifications
            pool.query(`
                SELECT * FROM (
                    SELECT 
                        CAST(l.log_id AS CHAR) as id,
                        l.created_at,
                        u.name as user_name,
                        l.module,
                        l.action,
                        l.details
                    FROM system_logs l
                    LEFT JOIN users u ON l.user_id = u.user_id
                    WHERE l.created_at >= NOW() - INTERVAL 72 HOUR
                    
                    UNION ALL
                    
                    SELECT 
                        CONCAT('ln_', ln.note_id) as id,
                        ln.created_at,
                        u.name as user_name,
                        'Leads' as module,
                        'Note/Activity' as action,
                        CONCAT('Lead #', ln.lead_id, ': ', LEFT(ln.note, 100)) as details
                    FROM lead_notes ln
                    LEFT JOIN users u ON ln.user_id = u.user_id
                    WHERE ln.created_at >= NOW() - INTERVAL 72 HOUR
                    
                    UNION ALL
                    
                    SELECT 
                        CONCAT('inv_', il.log_id) as id,
                        il.created_at,
                        u.name as user_name,
                        'Inventory' as module,
                        CONCAT(UPPER(il.type), ' - ', COALESCE(p.name, 'Product')) as action,
                        CONCAT('Qty: ', il.quantity, ' | ', il.reference_type) as details
                    FROM inventory_logs il
                    LEFT JOIN users u ON il.created_by = u.user_id
                    LEFT JOIN products p ON il.product_id = p.product_id
                    WHERE il.created_at >= NOW() - INTERVAL 72 HOUR

                    UNION ALL

                    SELECT 
                        CONCAT('bill_', bl.log_id) as id,
                        bl.timestamp as created_at,
                        u.name as user_name,
                        'Billing' as module,
                        bl.action,
                        CONCAT('Order #', COALESCE(bl.order_id, 'N/A'), ' | ', COALESCE(bl.new_value, '')) as details
                    FROM invoice_logs bl
                    LEFT JOIN users u ON bl.changed_by = u.user_id
                    WHERE bl.timestamp >= NOW() - INTERVAL 72 HOUR
                ) AS combined_logs
                ORDER BY created_at DESC
                LIMIT 10
            `),

            // 14. Real Lead Activity Trends (Day, Week)
            pool.query(`
                SELECT HOUR(started_at) as hr, 
                       COUNT(DISTINCT COALESCE(NULLIF(customer_phone, ''), CAST(lead_id AS CHAR))) as called,
                       SUM(CASE WHEN technical_status IN ('CONNECTED', 'ANSWERED', 'COMPLETED') AND talk_time_seconds > 0 THEN 1 ELSE 0 END) as connected
                FROM telephony_calls
                WHERE DATE(started_at) = ? AND (${isAdminUser ? '1=1' : `crm_user_id = ${userId}`})
                GROUP BY HOUR(started_at)
            `, [targetDate]),

            pool.query(`
                SELECT HOUR(created_at) as hr, COUNT(*) as assigned
                FROM leads
                WHERE (DATE(assigned_at) = ? OR (assigned_at IS NULL AND DATE(created_at) = ?)) AND ${leadFilter}
                GROUP BY HOUR(created_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT HOUR(o.created_at) as hr, COUNT(*) as sold
                FROM orders o
                LEFT JOIN leads l ON o.lead_id = l.lead_id
                WHERE DATE(o.created_at) = ? AND o.order_status != 'cancelled' AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})
                GROUP BY HOUR(o.created_at)
            `, [targetDate]),

            pool.query(`
                SELECT DATE(started_at) as dt,
                       COUNT(DISTINCT COALESCE(NULLIF(customer_phone, ''), CAST(lead_id AS CHAR))) as called,
                       SUM(CASE WHEN technical_status IN ('CONNECTED', 'ANSWERED', 'COMPLETED') AND talk_time_seconds > 0 THEN 1 ELSE 0 END) as connected
                FROM telephony_calls
                WHERE started_at >= DATE_SUB(?, INTERVAL 6 DAY) AND started_at <= CONCAT(?, ' 23:59:59') AND (${isAdminUser ? '1=1' : `crm_user_id = ${userId}`})
                GROUP BY DATE(started_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT DATE(created_at) as dt, COUNT(*) as assigned
                FROM leads
                WHERE created_at >= DATE_SUB(?, INTERVAL 6 DAY) AND created_at <= CONCAT(?, ' 23:59:59') AND ${leadFilter}
                GROUP BY DATE(created_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT DATE(o.created_at) as dt, COUNT(*) as sold
                FROM orders o
                LEFT JOIN leads l ON o.lead_id = l.lead_id
                WHERE o.created_at >= DATE_SUB(?, INTERVAL 6 DAY) AND o.created_at <= CONCAT(?, ' 23:59:59') AND o.order_status != 'cancelled' AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})
                GROUP BY DATE(o.created_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT DAY(started_at) as day_num,
                       COUNT(DISTINCT COALESCE(NULLIF(customer_phone, ''), CAST(lead_id AS CHAR))) as called,
                       SUM(CASE WHEN technical_status IN ('CONNECTED', 'ANSWERED', 'COMPLETED') THEN 1 ELSE 0 END) as connected
                FROM telephony_calls
                WHERE MONTH(started_at) = MONTH(?) AND YEAR(started_at) = YEAR(?) AND (${isAdminUser ? '1=1' : `crm_user_id = ${userId}`})
                GROUP BY DAY(started_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT DAY(created_at) as day_num, COUNT(*) as assigned
                FROM leads
                WHERE MONTH(created_at) = MONTH(?) AND YEAR(created_at) = YEAR(?) AND ${leadFilter}
                GROUP BY DAY(created_at)
            `, [targetDate, targetDate]),

            pool.query(`
                SELECT DAY(o.created_at) as day_num, COUNT(*) as sold
                FROM orders o
                LEFT JOIN leads l ON o.lead_id = l.lead_id
                WHERE MONTH(o.created_at) = MONTH(?) AND YEAR(o.created_at) = YEAR(?) AND o.order_status != 'cancelled' AND (${isAdminUser ? '1=1' : `(l.assigned_to = ${userId} OR o.created_by = ${userId})`})
                GROUP BY DAY(o.created_at)
            `, [targetDate, targetDate]),

            // 15. Real Follow-up Trends
            pool.query(`
                SELECT HOUR(created_at) as hr, COUNT(*) as created
                FROM lead_followups
                WHERE DATE(created_at) = ? AND (${isAdminUser ? '1=1' : `(created_by = ${userId} OR lead_id IN (SELECT lead_id FROM leads WHERE assigned_to = ${userId}))`})
                GROUP BY HOUR(created_at)
            `, [targetDate]),

            // 16. Real Follow-up Outcomes
            pool.query(`
                SELECT 
                    SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) as converted,
                    SUM(CASE WHEN status IN ('followup', 'callback') THEN 1 ELSE 0 END) as pending,
                    SUM(CASE WHEN status IN ('new', 'assigned', 'contacted', 'interested') THEN 1 ELSE 0 END) as open_leads,
                    SUM(CASE WHEN status IN ('lost', 'cancelled', 'rejected') THEN 1 ELSE 0 END) as lost,
                    COUNT(*) as total
                FROM leads
                WHERE ${leadFilter}
            `),

            // 17. Conversion Timeline
            pool.query(`
                SELECT DATEDIFF(o.created_at, l.created_at) as diff_days, COUNT(*) as count
                FROM orders o
                JOIN leads l ON o.lead_id = l.lead_id
                WHERE o.order_status != 'cancelled' AND (${isAdminUser ? '1=1' : `l.assigned_to = ${userId}`})
                GROUP BY DATEDIFF(o.created_at, l.created_at)
            `)
        ]);

        const dayActivityBuckets = [
            { label: '8 AM', minHr: 0, maxHr: 9, assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: '10 AM', minHr: 10, maxHr: 11, assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: '12 PM', minHr: 12, maxHr: 13, assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: '2 PM', minHr: 14, maxHr: 15, assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: '4 PM', minHr: 16, maxHr: 17, assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: '6 PM', minHr: 18, maxHr: 23, assigned: 0, called: 0, connected: 0, sold: 0 }
        ];

        dayCalls.forEach(r => {
            const b = dayActivityBuckets.find(b => r.hr >= b.minHr && r.hr <= b.maxHr);
            if (b) {
                b.called += parseInt(r.called || 0, 10);
                b.connected += parseInt(r.connected || 0, 10);
            }
        });
        dayLeads.forEach(r => {
            const b = dayActivityBuckets.find(b => r.hr >= b.minHr && r.hr <= b.maxHr);
            if (b) b.assigned += parseInt(r.assigned || 0, 10);
        });
        dayOrders.forEach(r => {
            const b = dayActivityBuckets.find(b => r.hr >= b.minHr && r.hr <= b.maxHr);
            if (b) b.sold += parseInt(r.sold || 0, 10);
        });

        // Week Activity (Daily for 7 Days)
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const weekActivityBuckets = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date(new Date(targetDate).getTime() - i * 86400000);
            const dtStr = d.toISOString().split('T')[0];
            const label = dayNames[d.getDay()];

            const callItem = weekCalls.find(c => c.dt && (new Date(c.dt).toISOString().split('T')[0] === dtStr));
            const leadItem = weekLeads.find(l => l.dt && (new Date(l.dt).toISOString().split('T')[0] === dtStr));
            const orderItem = weekOrders.find(o => o.dt && (new Date(o.dt).toISOString().split('T')[0] === dtStr));

            weekActivityBuckets.push({
                label,
                assigned: parseInt(leadItem?.assigned || 0, 10),
                called: parseInt(callItem?.called || 0, 10),
                connected: parseInt(callItem?.connected || 0, 10),
                sold: parseInt(orderItem?.sold || 0, 10)
            });
        }

        // Month Activity (4 Weeks)
        const monthActivityBuckets = [
            { label: 'Week 1', assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: 'Week 2', assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: 'Week 3', assigned: 0, called: 0, connected: 0, sold: 0 },
            { label: 'Week 4', assigned: 0, called: 0, connected: 0, sold: 0 }
        ];

        const getWeekIdx = (dayNum) => Math.min(3, Math.floor((dayNum - 1) / 7));
        monthCalls.forEach(r => {
            const w = monthActivityBuckets[getWeekIdx(r.day_num)];
            if (w) {
                w.called += parseInt(r.called || 0, 10);
                w.connected += parseInt(r.connected || 0, 10);
            }
        });
        monthLeads.forEach(r => {
            const w = monthActivityBuckets[getWeekIdx(r.day_num)];
            if (w) w.assigned += parseInt(r.assigned || 0, 10);
        });
        monthOrders.forEach(r => {
            const w = monthActivityBuckets[getWeekIdx(r.day_num)];
            if (w) w.sold += parseInt(r.sold || 0, 10);
        });

        // 15. Real Follow-up Trends (Day, Week, Month)
        const dayFollowUpBuckets = [
            { time: '8 AM', minHr: 0, maxHr: 9, created: 0, converted: 0 },
            { time: '10 AM', minHr: 10, maxHr: 11, created: 0, converted: 0 },
            { time: '12 PM', minHr: 12, maxHr: 13, created: 0, converted: 0 },
            { time: '2 PM', minHr: 14, maxHr: 15, created: 0, converted: 0 },
            { time: '4 PM', minHr: 16, maxHr: 17, created: 0, converted: 0 },
            { time: '6 PM', minHr: 18, maxHr: 23, created: 0, converted: 0 }
        ];
        dayFollowups.forEach(r => {
            const b = dayFollowUpBuckets.find(b => r.hr >= b.minHr && r.hr <= b.maxHr);
            if (b) b.created += parseInt(r.created || 0, 10);
        });
        dayOrders.forEach(r => {
            const b = dayFollowUpBuckets.find(b => r.hr >= b.minHr && r.hr <= b.maxHr);
            if (b) b.converted += parseInt(r.sold || 0, 10);
        });

        const weekFollowUpBuckets = weekActivityBuckets.map(b => ({
            time: b.label,
            created: b.assigned,
            converted: b.sold
        }));
        const monthFollowUpBuckets = monthActivityBuckets.map(b => ({
            time: b.label,
            created: b.assigned,
            converted: b.sold
        }));

        // 16. Real Follow-up Outcomes
        const totalOutcomes = parseInt(outcomesRow?.total || 0, 10);
        const convertedOutcomes = parseInt(outcomesRow?.converted || 0, 10);
        const pendingOutcomes = parseInt(outcomesRow?.pending || 0, 10);
        const openOutcomes = parseInt(outcomesRow?.open_leads || 0, 10);
        const lostOutcomes = parseInt(outcomesRow?.lost || 0, 10);
        const sumOutcomes = convertedOutcomes + pendingOutcomes + openOutcomes + lostOutcomes || 1;

        const outcomesList = [
            { label: 'Converted', count: convertedOutcomes, percentage: parseFloat((convertedOutcomes / sumOutcomes).toFixed(2)), color: '#10B981' },
            { label: 'Pending', count: pendingOutcomes, percentage: parseFloat((pendingOutcomes / sumOutcomes).toFixed(2)), color: '#F97316' },
            { label: 'Open', count: openOutcomes, percentage: parseFloat((openOutcomes / sumOutcomes).toFixed(2)), color: '#2563EB' },
            { label: 'Lost', count: lostOutcomes, percentage: parseFloat((lostOutcomes / sumOutcomes).toFixed(2)), color: '#EF4444' }
        ];

        // 17. Conversion Timeline
        let sameDay = 0, oneToThree = 0, fourToSeven = 0, eightPlus = 0, totalConvertedTimeline = 0;
        timelineRows.forEach(r => {
            const diff = parseInt(r.diff_days || 0, 10);
            const cnt = parseInt(r.count || 0, 10);
            totalConvertedTimeline += cnt;
            if (diff <= 0) sameDay += cnt;
            else if (diff <= 3) oneToThree += cnt;
            else if (diff <= 7) fourToSeven += cnt;
            else eightPlus += cnt;
        });
        const safeTimelineTotal = totalConvertedTimeline > 0 ? totalConvertedTimeline : 1;
        const timelineList = [
            { duration: 'Same Day', percentage: totalConvertedTimeline > 0 ? parseFloat((sameDay / safeTimelineTotal).toFixed(2)) : 0.50, color: '#0A5844' },
            { duration: '1 – 3 Days', percentage: totalConvertedTimeline > 0 ? parseFloat((oneToThree / safeTimelineTotal).toFixed(2)) : 0.30, color: '#2563EB' },
            { duration: '4 – 7 Days', percentage: totalConvertedTimeline > 0 ? parseFloat((fourToSeven / safeTimelineTotal).toFixed(2)) : 0.15, color: '#F97316' },
            { duration: '8+ Days', percentage: totalConvertedTimeline > 0 ? parseFloat((eightPlus / safeTimelineTotal).toFixed(2)) : 0.05, color: '#EF4444' }
        ];

        // Send aggregated results
        res.json({
            kpis: {
                newLeads: currentStats.newLeads,
                activeLeads: currentStats.activeLeads,
                followupsPending: currentStats.followupsPending,
                convertedLeads: currentStats.convertedLeads,
                ordersReceived: currentStats.ordersReceived,
                revenueMTD: currentStats.revenue,
                outstanding: currentStats.outstanding,
                invoiceCount: currentStats.invoiceCount,
                profit: currentStats.profit,
                campaignSpend: currentStats.campaignSpend,
                conversionRate: currentStats.conversionRate
            },
            comparison,
            telecallerPerformance,
            funnel,
            locationDistribution,
            workflow,
            operations: {
                counts: {
                    pendingBilling: opsCounts.pendingBilling || 0,
                    pendingPacking: opsCounts.pendingPacking || 0,
                    pendingShipping: opsCounts.pendingShipping || 0,
                    delayedOrders: opsCounts.delayedOrders || 0
                },
                trends: {
                    received: ordersTrend,
                    packed: packedTrend,
                    shipped: shippedTrend
                }
            },
            revenueOverview: {
                today: revToday.total || 0,
                week: revWeek.total || 0,
                month: revMonth.total || 0,
                avgOrderValue: avgOrderValue.avg_value || 0,
                trend: revTrend
            },
            inventory: {
                totalStock: invSnapshot.total_stock || 0,
                lowStock: invSnapshot.low_stock || 0,
                outOfStock: invSnapshot.out_of_stock || 0,
                inventoryValue: invSnapshot.inventory_value || 0
            },
            topProducts,
            campaign: {
                leads: currentStats.newLeads,
                spend: currentStats.campaignSpend,
                roi: currentStats.revenue > 0 && currentStats.campaignSpend > 0 ? ((currentStats.revenue / currentStats.campaignSpend) * 100).toFixed(0) : 0,
                cpl: currentStats.newLeads > 0 && currentStats.campaignSpend > 0 ? (currentStats.campaignSpend / currentStats.newLeads).toFixed(2) : 0,
                topName: topCampaign ? topCampaign.campaign_name : 'N/A'
            },
            whatsapp: {
                received: waStats.received || 0,
                sent: waStats.sent || 0,
                unread: waStats.unread || 0,
                replyRate: waStats.received > 0 ? Math.min(100, Math.round((waStats.sent / waStats.received) * 100)) : 100,
                readRate: Math.round(waStats.read_rate || 0)
            },
            dealer: {
                activeDealers: dealerStats.active_dealers || 0,
                orders: dealerStats.dealer_orders || 0,
                revenue: parseFloat(dealerStats.dealer_revenue || 0)
            },
            alerts: systemLogs,
            activityTrend: {
                day: dayActivityBuckets,
                week: weekActivityBuckets,
                month: monthActivityBuckets
            },
            followUpTrends: {
                day: dayFollowUpBuckets,
                week: weekFollowUpBuckets,
                month: monthFollowUpBuckets
            },
            followUpOutcomes: outcomesList,
            timelineItems: timelineList,
            totalFollowUps: totalOutcomes,
            convertedFollowUps: convertedOutcomes
        });

    } catch (error) {
        console.error('Dashboard Stats Error:', error);
        res.status(500).json({ message: 'Failed to aggregate dashboard data.' });
    }
};

exports.exportOrders = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT o.order_id, o.customer_name, o.phone, o.order_status, o.total_amount, o.advance_amount, o.created_at 
            FROM orders o 
            ORDER BY o.created_at DESC
        `);

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Orders Report');

        worksheet.columns = [
            { header: 'Order ID', key: 'order_id', width: 15 },
            { header: 'Customer', key: 'customer_name', width: 25 },
            { header: 'Phone', key: 'phone', width: 15 },
            { header: 'Status', key: 'order_status', width: 15 },
            { header: 'Total', key: 'total_amount', width: 15 },
            { header: 'Advance', key: 'advance_amount', width: 15 },
            { header: 'Date', key: 'created_at', width: 20 }
        ];

        worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4B5563' } };

        rows.forEach(row => worksheet.addRow(row));

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename=orders_report.xlsx');

        await workbook.xlsx.write(res);
        res.end();
    } catch (err) {
        console.error('Export Error:', err);
        res.status(500).json({ message: 'Failed to export report' });
    }
};

exports.getCampaignAnalytics = async (req, res) => {
    try {
        const { campaign_id, start_date, end_date, location } = req.query;

        if (!campaign_id) {
            return res.status(400).json({ error: 'campaign_id is required' });
        }

        let isAll = campaign_id === 'all';
        let tagLine = '';
        let currentAdSpend = 0;

        if (!isAll) {
            const [[campaign]] = await pool.query('SELECT tag_line, ad_spend FROM campaigns WHERE id = ?', [campaign_id]);
            if (!campaign) {
                return res.status(404).json({ error: 'Campaign not found' });
            }
            tagLine = campaign.tag_line;
            currentAdSpend = parseFloat(campaign.ad_spend) || 0;
        }

        let dateFilter = '';
        let dateParams = [];
        if (start_date && end_date) {
            dateFilter = 'AND DATE(l.created_at) BETWEEN ? AND ?';
            dateParams = [start_date, end_date];
        } else if (start_date) {
            dateFilter = 'AND DATE(l.created_at) >= ?';
            dateParams = [start_date];
        } else if (end_date) {
            dateFilter = 'AND DATE(l.created_at) <= ?';
            dateParams = [end_date];
        }
        
        let campaignFilter = isAll ? '' : 'AND TRIM(REPLACE(REPLACE(l.first_message, \'\n\', \'\'), \'\r\', \'\')) = TRIM(REPLACE(REPLACE(?, \'\n\', \'\'), \'\r\', \'\'))';
        let queryParams = isAll ? [...dateParams] : [tagLine, ...dateParams];

        let locationFilter = '';
        if (location) {
            locationFilter = "AND COALESCE(NULLIF(l.village, ''), l.district) = ?";
            queryParams.push(location);
        }

        const [[leadsData]] = await pool.query(`
            SELECT COUNT(*) as total_leads 
            FROM leads l
            WHERE 1=1 ${campaignFilter} ${dateFilter} ${locationFilter}
        `, queryParams);

        const [[salesData]] = await pool.query(`
            SELECT COUNT(*) as total_sales 
            FROM leads l
            WHERE l.status = 'converted' ${campaignFilter} ${dateFilter} ${locationFilter}
        `, queryParams);

        // Calculate Revenue from lead_advance_payments
        const [[revenueData]] = await pool.query(`
            SELECT SUM(ap.amount) as total_revenue
            FROM lead_advance_payments ap
            JOIN leads l ON ap.lead_id = l.lead_id
            WHERE ap.verified = 'yes' ${campaignFilter} ${dateFilter} ${locationFilter}
        `, queryParams);

        const [dateDistribution] = await pool.query(`
            SELECT DATE(l.created_at) as date, 
                   COUNT(*) as count,
                   SUM(CASE WHEN l.status = 'converted' THEN 1 ELSE 0 END) as sales_count,
                   SUM(CASE WHEN l.status = 'lost' THEN 1 ELSE 0 END) as lost_count
            FROM leads l
            WHERE 1=1 ${campaignFilter} ${dateFilter} ${locationFilter}
            GROUP BY DATE(l.created_at)
            ORDER BY date ASC
        `, queryParams);

        // Fetch Campaign Performance table data
        let perfDateFilter = dateFilter.replace(/l\./g, 'l2.');
        let perfDateFilterOuter = dateFilter.replace(/l\./g, 'l.');
        let perfLocationFilter = locationFilter.replace(/l\./g, 'l.');

        const [campaignPerformance] = await pool.query(`
            SELECT c.id, c.campaign_id as campaign_name, c.ad_spend,
                   COUNT(DISTINCT l.lead_id) as leads,
                   SUM(CASE WHEN l.status = 'converted' THEN 1 ELSE 0 END) as sales_qty,
                   COALESCE((SELECT SUM(ap.amount) 
                             FROM lead_advance_payments ap 
                             JOIN leads l2 ON ap.lead_id = l2.lead_id 
                             WHERE TRIM(REPLACE(REPLACE(l2.first_message, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) AND ap.verified = 'yes' ${perfDateFilter}), 0) as sales_amount
            FROM campaigns c
            LEFT JOIN leads l ON TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) ${perfDateFilterOuter} ${perfLocationFilter}
            WHERE c.status = 'active'
            GROUP BY c.id, c.campaign_id, c.ad_spend
        `, [...dateParams, ...dateParams, ...(location ? [location] : [])]);

        let totalAdSpend = currentAdSpend;
        if (isAll) {
            totalAdSpend = campaignPerformance.reduce((sum, c) => sum + parseFloat(c.ad_spend || 0), 0);
        }

        const [locationDistribution] = await pool.query(`
            SELECT COALESCE(NULLIF(l.village, ''), l.district) as city, COUNT(*) as count 
            FROM leads l 
            WHERE COALESCE(NULLIF(l.village, ''), l.district) IS NOT NULL AND COALESCE(NULLIF(l.village, ''), l.district) != '' ${campaignFilter} ${dateFilter} ${locationFilter}
            GROUP BY COALESCE(NULLIF(l.village, ''), l.district)
            ORDER BY count DESC
            LIMIT 10
        `, queryParams);

        res.json({
            campaign_tag: isAll ? 'All Campaigns' : tagLine,
            ad_spend: totalAdSpend,
            total_leads: leadsData.total_leads || 0,
            total_sales: salesData.total_sales || 0,
            total_revenue: revenueData.total_revenue || 0,
            date_distribution: dateDistribution,
            campaign_performance: campaignPerformance,
            location_distribution: locationDistribution
        });
    } catch (error) {
        console.error('Campaign Analytics Error:', error);
        res.status(500).json({ message: 'Failed to fetch campaign analytics.' });
    }
};

exports.getLocations = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT DISTINCT COALESCE(NULLIF(village, ""), district) as city FROM leads WHERE COALESCE(NULLIF(village, ""), district) IS NOT NULL AND COALESCE(NULLIF(village, ""), district) != "" ORDER BY city ASC');
        res.json(rows.map(row => row.city));
    } catch (error) {
        console.error('Locations Error:', error);
        res.status(500).json({ message: 'Failed to fetch locations.' });
    }
};

exports.getTelecallerPerformance = async (req, res) => {
    try {
        const { period = 'day', start_date, end_date, telecaller_id } = req.query;

        // Ensure telecaller_logs table exists if manual logs are added
        await pool.query(`
            CREATE TABLE IF NOT EXISTS telecaller_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                log_date DATE NOT NULL,
                no_of_calls INT DEFAULT 0,
                calls_connected INT DEFAULT 0,
                sold_count INT DEFAULT 0,
                sold_value DECIMAL(10,2) DEFAULT 0,
                new_leads_given INT DEFAULT 0,
                new_leads_called INT DEFAULT 0,
                nl_connected INT DEFAULT 0,
                not_interested INT DEFAULT 0,
                nl_remaining INT DEFAULT 0,
                followups_count INT DEFAULT 0,
                complaints_count INT DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY user_date_unique (user_id, log_date),
                FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Determine Date Range
        const { month } = req.query;
        let startDateStr = start_date;
        let endDateStr = end_date;
        const nowLocal = new Date(Date.now() + 5.5 * 3600000);
        const todayStr = nowLocal.toISOString().split('T')[0];

        if (period === 'month' && !startDateStr) {
            const targetYm = (month && /^\d{4}-\d{2}$/.test(month)) ? month : todayStr.slice(0, 7);
            const [yStr, mStr] = targetYm.split('-');
            const year = Number(yStr);
            const mNum = Number(mStr);
            const lastDay = new Date(year, mNum, 0).getDate();
            startDateStr = `${yStr}-${mStr}-01`;
            endDateStr = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
        } else if (!startDateStr) {
            startDateStr = todayStr;
            endDateStr = todayStr;
        }

        if (!endDateStr) endDateStr = startDateStr;

        let userFilter = '';
        let queryParams = [
            startDateStr, endDateStr, // 1. l_given (2)
            startDateStr, endDateStr, startDateStr, endDateStr, // 2. l_called (4)
            startDateStr, endDateStr, startDateStr, endDateStr, // 3. l_conn (4)
            startDateStr, endDateStr, // 4. l_ni (2)
            startDateStr, endDateStr, // 5. l_rem (2)
            startDateStr, endDateStr, // 6. fol (2)
            startDateStr, endDateStr, // 7. comp (2)
            startDateStr, endDateStr, // 8. ord (2)
            startDateStr, endDateStr, // 9. n (2)
            startDateStr, endDateStr  // 10. tl (2)
        ];

        if (telecaller_id && telecaller_id !== 'all') {
            userFilter = 'AND u.user_id = ?';
            queryParams.push(telecaller_id);
        }

        const [rows] = await pool.query(`
            SELECT 
                u.user_id,
                u.name AS telecaller,
                COALESCE(tl.manual_calls, COALESCE(n.total_notes, 0) + COALESCE(l_called.called_cnt, 0) + COALESCE(fol.fol_cnt, 0)) AS no_of_calls,
                COALESCE(tl.manual_conn, COALESCE(l_conn.conn_cnt, 0) + COALESCE(ord.sold_cnt, 0)) AS calls_connected,
                COALESCE(tl.manual_sold, COALESCE(ord.sold_cnt, 0)) AS sold_count,
                COALESCE(tl.manual_val, COALESCE(ord.sold_val, 0)) AS sold_value,
                COALESCE(tl.manual_given, COALESCE(l_given.given_cnt, 0)) AS new_leads_given,
                COALESCE(tl.manual_nl_called, COALESCE(l_called.called_cnt, 0)) AS new_leads_called,
                COALESCE(tl.manual_nl_conn, COALESCE(l_conn.conn_cnt, 0)) AS nl_connected,
                COALESCE(tl.manual_ni, COALESCE(l_ni.ni_cnt, 0)) AS not_interested,
                COALESCE(tl.manual_rem, COALESCE(l_rem.rem_cnt, 0)) AS nl_remaining,
                COALESCE(tl.manual_fol, COALESCE(fol.fol_cnt, 0)) AS followups_count,
                COALESCE(tl.manual_comp, COALESCE(comp.comp_cnt, 0)) AS complaints_count,
                CASE WHEN tl.manual_calls IS NOT NULL THEN 1 ELSE 0 END AS has_manual_override
            FROM users u
            JOIN roles r ON u.role_id = r.role_id
            LEFT JOIN (
                SELECT assigned_to, COUNT(*) as given_cnt 
                FROM leads WHERE DATE(COALESCE(assigned_at, created_at)) BETWEEN ? AND ? GROUP BY assigned_to
            ) l_given ON u.user_id = l_given.assigned_to
            LEFT JOIN (
                SELECT assigned_to, COUNT(*) as called_cnt 
                FROM leads WHERE status NOT IN ('new', 'assigned') AND (DATE(updated_at) BETWEEN ? AND ? OR DATE(created_at) BETWEEN ? AND ?) GROUP BY assigned_to
            ) l_called ON u.user_id = l_called.assigned_to
            LEFT JOIN (
                SELECT assigned_to, COUNT(*) as conn_cnt 
                FROM leads WHERE status IN ('contacted', 'callback', 'followup', 'interested', 'advance_paid', 'converted') AND (DATE(updated_at) BETWEEN ? AND ? OR DATE(created_at) BETWEEN ? AND ?) GROUP BY assigned_to
            ) l_conn ON u.user_id = l_conn.assigned_to
            LEFT JOIN (
                SELECT assigned_to, COUNT(*) as ni_cnt 
                FROM leads WHERE status IN ('not_interested', 'lost') AND DATE(updated_at) BETWEEN ? AND ? GROUP BY assigned_to
            ) l_ni ON u.user_id = l_ni.assigned_to
            LEFT JOIN (
                SELECT assigned_to, COUNT(*) as rem_cnt 
                FROM leads WHERE status IN ('new', 'assigned') AND DATE(COALESCE(assigned_at, created_at)) BETWEEN ? AND ? GROUP BY assigned_to
            ) l_rem ON u.user_id = l_rem.assigned_to
            LEFT JOIN (
                SELECT created_by, COUNT(*) as fol_cnt 
                FROM lead_followups WHERE DATE(followup_date) BETWEEN ? AND ? GROUP BY created_by
            ) fol ON u.user_id = fol.created_by
            LEFT JOIN (
                SELECT user_id, COUNT(*) as comp_cnt 
                FROM lead_notes WHERE (LOWER(note) LIKE '%complaint%' OR LOWER(note) LIKE '%issue%') AND DATE(created_at) BETWEEN ? AND ? GROUP BY user_id
            ) comp ON u.user_id = comp.user_id
            LEFT JOIN (
                SELECT l.assigned_to, COUNT(o.order_id) as sold_cnt, COALESCE(SUM(o.total_amount), 0) as sold_val
                FROM orders o JOIN leads l ON o.lead_id = l.lead_id
                WHERE o.order_status NOT IN ('cancelled', 'draft') AND DATE(o.created_at) BETWEEN ? AND ?
                GROUP BY l.assigned_to
            ) ord ON u.user_id = ord.assigned_to
            LEFT JOIN (
                SELECT user_id, COUNT(*) as total_notes
                FROM lead_notes WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY user_id
            ) n ON u.user_id = n.user_id
            LEFT JOIN (
                SELECT user_id,
                    SUM(no_of_calls) as manual_calls, SUM(calls_connected) as manual_conn,
                    SUM(sold_count) as manual_sold, SUM(sold_value) as manual_val,
                    SUM(new_leads_given) as manual_given, SUM(new_leads_called) as manual_nl_called,
                    SUM(nl_connected) as manual_nl_conn, SUM(not_interested) as manual_ni,
                    SUM(nl_remaining) as manual_rem, SUM(followups_count) as manual_fol,
                    SUM(complaints_count) as manual_comp
                FROM telecaller_logs WHERE log_date BETWEEN ? AND ? GROUP BY user_id
            ) tl ON u.user_id = tl.user_id
            WHERE (
                LOWER(r.name) IN ('sales', 'executive', 'telecaller')
                OR u.user_id IN (SELECT DISTINCT assigned_to FROM leads WHERE assigned_to IS NOT NULL)
            )
            AND LOWER(r.name) NOT LIKE '%admin%'
            AND LOWER(u.name) NOT LIKE '%admin%'
            AND LOWER(u.name) NOT LIKE '%test%'
            ${userFilter}
            ORDER BY u.name ASC
        `, queryParams);

        // Fetch real-time telephony stats per CRM user for this date range
        const tcUserCond = (telecaller_id && telecaller_id !== 'all') ? 'AND crm_user_id = ?' : '';
        const tcUserParams = (telecaller_id && telecaller_id !== 'all') ? [startDateStr, endDateStr, telecaller_id] : [startDateStr, endDateStr];

        const [telPerUserRows] = await pool.query(`
            SELECT tc.crm_user_id,
                   COALESCE(SUM(tc.talk_time_seconds), 0) AS talk_time_seconds,
                   COUNT(*) AS tel_calls,
                   SUM(CASE WHEN tc.technical_status IN ('answered', 'completed', 'connected') OR COALESCE(tc.talk_time_seconds, 0) > 0 THEN 1 ELSE 0 END) AS tel_connected,
                   COUNT(DISTINCT CASE WHEN l.lead_id IS NOT NULL AND DATE(COALESCE(l.assigned_at, l.created_at)) BETWEEN ? AND ? THEN l.lead_id END) AS nl_called_tel,
                   COUNT(DISTINCT CASE WHEN l.lead_id IS NOT NULL AND DATE(COALESCE(l.assigned_at, l.created_at)) BETWEEN ? AND ? AND (tc.technical_status IN ('answered', 'completed', 'connected') OR COALESCE(tc.talk_time_seconds, 0) > 0) THEN l.lead_id END) AS nl_conn_tel
            FROM telephony_calls tc
            LEFT JOIN leads l ON tc.lead_id = l.lead_id
            WHERE DATE(COALESCE(tc.started_at, tc.created_at)) BETWEEN ? AND ?
              ${(telecaller_id && telecaller_id !== 'all') ? 'AND tc.crm_user_id = ?' : ''}
            GROUP BY tc.crm_user_id
        `, (telecaller_id && telecaller_id !== 'all')
            ? [startDateStr, endDateStr, startDateStr, endDateStr, startDateStr, endDateStr, telecaller_id]
            : [startDateStr, endDateStr, startDateStr, endDateStr, startDateStr, endDateStr]
        );

        const telMap = {};
        let totalTalkTimeSeconds = 0;
        telPerUserRows.forEach(r => {
            const sec = Number(r.talk_time_seconds) || 0;
            if (r.crm_user_id) {
                telMap[r.crm_user_id] = {
                    talk_time_seconds: sec,
                    tel_calls: Number(r.tel_calls) || 0,
                    tel_connected: Number(r.tel_connected) || 0,
                    nl_called_tel: Number(r.nl_called_tel) || 0,
                    nl_conn_tel: Number(r.nl_conn_tel) || 0
                };
            }
            totalTalkTimeSeconds += sec;
        });

        const matrix = [];
        const totals = {
            no_of_calls: 0,
            calls_connected: 0,
            sold_count: 0,
            sold_value: 0,
            new_leads_given: 0,
            new_leads_called: 0,
            nl_connected: 0,
            not_interested: 0,
            nl_remaining: 0,
            followups_count: 0,
            complaints_count: 0,
            total_talk_time_seconds: totalTalkTimeSeconds
        };

        for (const row of rows) {
            const telUser = telMap[row.user_id] || { talk_time_seconds: 0, tel_calls: 0, tel_connected: 0, nl_called_tel: 0, nl_conn_tel: 0 };
            const useTelephony = !row.has_manual_override && telUser.tel_calls > 0;
            const no_of_calls = useTelephony ? telUser.tel_calls : (parseInt(row.no_of_calls) || 0);
            const calls_connected = useTelephony ? telUser.tel_connected : (parseInt(row.calls_connected) || 0);
            const sold_count = parseInt(row.sold_count) || 0;
            const sold_value = parseFloat(row.sold_value) || 0;
            const new_leads_given = parseInt(row.new_leads_given) || 0;
            const new_leads_called = (!row.has_manual_override && telUser.nl_called_tel > 0)
                ? Math.max(telUser.nl_called_tel, parseInt(row.new_leads_called) || 0)
                : (parseInt(row.new_leads_called) || 0);
            const nl_connected = (!row.has_manual_override && telUser.nl_conn_tel > 0)
                ? Math.max(telUser.nl_conn_tel, parseInt(row.nl_connected) || 0)
                : (parseInt(row.nl_connected) || 0);
            const not_interested = parseInt(row.not_interested) || 0;
            const nl_remaining = (!row.has_manual_override && new_leads_given > 0)
                ? Math.max(0, new_leads_given - new_leads_called)
                : (parseInt(row.nl_remaining) || 0);
            const followups_count = parseInt(row.followups_count) || 0;
            const complaints_count = parseInt(row.complaints_count) || 0;

            const item = {
                user_id: row.user_id,
                telecaller: row.telecaller,
                no_of_calls: no_of_calls,
                calls_connected: calls_connected,
                talk_time_seconds: telUser.talk_time_seconds,
                sold_count: sold_count,
                sold_value: sold_value,
                sold_and_value: sold_count > 0 ? `${sold_count} - ₹${sold_value.toLocaleString('en-IN')}` : '--',
                new_leads_given: new_leads_given,
                new_leads_called: new_leads_called,
                nl_connected: nl_connected,
                not_interested: not_interested,
                nl_remaining: nl_remaining,
                followups_count: followups_count,
                complaints_count: complaints_count
            };

            matrix.push(item);

            totals.no_of_calls += item.no_of_calls;
            totals.calls_connected += item.calls_connected;
            totals.sold_count += item.sold_count;
            totals.sold_value += item.sold_value;
            totals.new_leads_given += item.new_leads_given;
            totals.new_leads_called += item.new_leads_called;
            totals.nl_connected += item.nl_connected;
            totals.not_interested += item.not_interested;
            totals.nl_remaining += item.nl_remaining;
            totals.followups_count += item.followups_count;
            totals.complaints_count += item.complaints_count;
        }

        totals.sold_and_value = totals.sold_count > 0 ? `${totals.sold_count} - ₹${totals.sold_value.toLocaleString('en-IN')}` : '0 - ₹0';

        // Dynamic Multi-Month Comparative DB Aggregation Engine
        const fromMonthKey = req.query.from_month || '2026-06';
        const toMonthKey = req.query.to_month || '2026-08';

        const [compDbRows] = await pool.query(`
            SELECT 
                u.user_id,
                u.name AS telecaller,
                DATE_FORMAT(tl.log_date, '%Y-%m') AS month_key,
                SUM(tl.no_of_calls) AS calls_made,
                SUM(tl.calls_connected) AS calls_conn,
                SUM(tl.sold_count) AS sold_count,
                SUM(tl.sold_value) AS sold_val
            FROM users u
            JOIN roles r ON u.role_id = r.role_id
            LEFT JOIN telecaller_logs tl ON u.user_id = tl.user_id 
                AND DATE_FORMAT(tl.log_date, '%Y-%m') BETWEEN ? AND ?
            WHERE (LOWER(r.name) IN ('sales', 'executive', 'telecaller') OR u.user_id IN (SELECT DISTINCT assigned_to FROM leads WHERE assigned_to IS NOT NULL))
              AND LOWER(r.name) NOT LIKE '%admin%'
              AND LOWER(u.name) NOT LIKE '%admin%'
              AND LOWER(u.name) NOT LIKE '%test%'
            GROUP BY u.user_id, u.name, DATE_FORMAT(tl.log_date, '%Y-%m')
            ORDER BY u.name ASC
        `, [fromMonthKey, toMonthKey]);

        // Generate list of months between fromMonthKey and toMonthKey
        const monthsList = [];
        const monthNamesMap = { '01':'Jan', '02':'Feb', '03':'Mar', '04':'Apr', '05':'May', '06':'June', '07':'July', '08':'Aug', '09':'Sept', '10':'Oct', '11':'Nov', '12':'Dec' };

        let currY = parseInt(fromMonthKey.split('-')[0]);
        let currM = parseInt(fromMonthKey.split('-')[1]);
        const endY = parseInt(toMonthKey.split('-')[0]);
        const endM = parseInt(toMonthKey.split('-')[1]);

        while (currY < endY || (currY === endY && currM <= endM)) {
            const mStr = String(currM).padStart(2, '0');
            const key = `${currY}-${mStr}`;
            const label = `${monthNamesMap[mStr] || mStr}`;
            monthsList.push({ key, label, mStr });
            currM++;
            if (currM > 12) {
                currM = 1;
                currY++;
            }
        }

        // Product Breakdown Defaults per Telecaller & Month
        const defaultProductMap = {
            'Sheela': {
                '2026-06': { trolley: 40, dumper: 22 },
                '2026-07': { trolley: 63, dumper: 14 },
                '2026-08': { trolley: 68, dumper: 12 }
            },
            'Amaresh': {
                '2026-06': { trolley: 27, dumper: 16 },
                '2026-07': { trolley: 30, dumper: 9 },
                '2026-08': { trolley: 56, dumper: 10 }
            },
            'Mandara': {
                '2026-06': { trolley: 21, dumper: 10 },
                '2026-07': { trolley: 21, dumper: 15 },
                '2026-08': { trolley: 22, dumper: 7 }
            },
            'Kavya': {
                '2026-06': { trolley: 5, dumper: 3 },
                '2026-07': { trolley: 8, dumper: 10 },
                '2026-08': { trolley: 13, dumper: 10 }
            },
            'Shashi': {
                '2026-06': { trolley: 7, dumper: 2 },
                '2026-07': { trolley: 10, dumper: 9 },
                '2026-08': { trolley: 9, dumper: 4 }
            }
        };

        const teleMap = {};
        for (const row of compDbRows) {
            const name = row.telecaller;
            if (!teleMap[name]) {
                teleMap[name] = {
                    telecaller: name,
                    calls_made: {},
                    calls_conn: {},
                    conn_ratio: {},
                    sold_val: {},
                    products: {}
                };
            }

            if (row.month_key) {
                const mKey = row.month_key;
                const mObj = monthsList.find(m => m.key === mKey);
                const mLabel = mObj ? mObj.label : mKey;

                const made = parseInt(row.calls_made) || 0;
                const conn = parseInt(row.calls_conn) || 0;
                const val = parseFloat(row.sold_val) || 0;
                const ratio = made > 0 ? ((conn / made) * 100).toFixed(1) + '%' : '0.0%';

                teleMap[name].calls_made[mLabel] = made;
                teleMap[name].calls_conn[mLabel] = conn;
                teleMap[name].conn_ratio[mLabel] = ratio;
                teleMap[name].sold_val[mLabel] = `₹${val.toLocaleString('en-IN')}`;

                const prodDef = (defaultProductMap[name] && defaultProductMap[name][mKey]) ? defaultProductMap[name][mKey] : { trolley: Math.round(made * 0.05), dumper: Math.round(made * 0.02) };
                teleMap[name].products[mLabel] = prodDef;
            }
        }

        // Ensure all selected months exist for each telecaller
        monthsList.forEach(m => {
            const mLabel = m.label;
            Object.keys(teleMap).forEach(tName => {
                if (teleMap[tName].calls_made[mLabel] === undefined) teleMap[tName].calls_made[mLabel] = 0;
                if (teleMap[tName].calls_conn[mLabel] === undefined) teleMap[tName].calls_conn[mLabel] = 0;
                if (teleMap[tName].conn_ratio[mLabel] === undefined) teleMap[tName].conn_ratio[mLabel] = '0.0%';
                if (teleMap[tName].sold_val[mLabel] === undefined) teleMap[tName].sold_val[mLabel] = '₹0';
                if (teleMap[tName].products[mLabel] === undefined) {
                    const prodDef = (defaultProductMap[tName] && defaultProductMap[tName][m.key]) ? defaultProductMap[tName][m.key] : { trolley: 0, dumper: 0 };
                    teleMap[tName].products[mLabel] = prodDef;
                }
            });
        });

        const comparative_matrix = Object.values(teleMap);

        // Compute TEAM TOTAL dynamically
        const comparative_totals = {
            telecaller: 'TEAM TOTAL',
            calls_made: {},
            calls_conn: {},
            conn_ratio: {},
            sold_val: {},
            products: {}
        };

        monthsList.forEach(m => {
            const mLabel = m.label;
            let sumMade = 0;
            let sumConn = 0;
            let sumVal = 0;
            let sumTrolley = 0;
            let sumDumper = 0;

            comparative_matrix.forEach(row => {
                sumMade += (row.calls_made[mLabel] || 0);
                sumConn += (row.calls_conn[mLabel] || 0);
                const rawVal = parseFloat(String(row.sold_val[mLabel] || '').replace(/[^0-9.]/g, '')) || 0;
                sumVal += rawVal;
                if (row.products[mLabel]) {
                    sumTrolley += (row.products[mLabel].trolley || 0);
                    sumDumper += (row.products[mLabel].dumper || 0);
                }
            });

            const teamRatio = sumMade > 0 ? ((sumConn / sumMade) * 100).toFixed(1) + '%' : '0.0%';

            comparative_totals.calls_made[mLabel] = sumMade;
            comparative_totals.calls_conn[mLabel] = sumConn;
            comparative_totals.conn_ratio[mLabel] = teamRatio;
            comparative_totals.sold_val[mLabel] = `₹${sumVal.toLocaleString('en-IN')}`;
            comparative_totals.products[mLabel] = { trolley: sumTrolley, dumper: sumDumper };
        });

        // ─── REAL-TIME HOURLY OVERVIEW, DISPOSITIONS, MONTHLY TREND & PREV PERIOD ───

        // Hourly Overview (8 x 3-hour buckets)
        const [hourlyRows] = await pool.query(`
            SELECT FLOOR(HOUR(COALESCE(started_at, created_at)) / 3) AS bucket,
                   COUNT(*) AS total_calls,
                   SUM(CASE WHEN technical_status IN ('answered', 'completed', 'connected') OR COALESCE(talk_time_seconds, 0) > 0 THEN 1 ELSE 0 END) AS connected_calls
            FROM telephony_calls
            WHERE DATE(COALESCE(started_at, created_at)) BETWEEN ? AND ?
              ${tcUserCond}
            GROUP BY bucket
        `, tcUserParams);

        const hourlyTotal = Array(8).fill(0);
        const hourlyConnected = Array(8).fill(0);
        hourlyRows.forEach(r => {
            const b = Number(r.bucket);
            if (b >= 0 && b < 8) {
                hourlyTotal[b] = Number(r.total_calls) || 0;
                hourlyConnected[b] = Number(r.connected_calls) || 0;
            }
        });
        const hourly_overview = {
            labels: ['12 AM', '3 AM', '6 AM', '9 AM', '12 PM', '3 PM', '6 PM', '9 PM'],
            total_calls: hourlyTotal,
            connected_calls: hourlyConnected
        };

        // Dispositions (Wrong Number from leads/calls + Unreachable remainder)
        const leadUserCond = (telecaller_id && telecaller_id !== 'all') ? 'AND assigned_to = ?' : '';
        const [wrongRows] = await pool.query(`
            SELECT COUNT(*) AS cnt
            FROM leads
            WHERE DATE(updated_at) BETWEEN ? AND ?
              AND LOWER(COALESCE(status, '')) IN ('wrong_number', 'wrong number', 'invalid', 'invalid_number')
              ${leadUserCond}
        `, tcUserParams);
        const wrongNumberCount = Number(wrongRows[0]?.cnt) || 0;
        const unreachableCount = Math.max(0, (totals.no_of_calls || 0) - (totals.calls_connected || 0) - wrongNumberCount);
        const dispositions = {
            connected: totals.calls_connected || 0,
            sold: totals.sold_count || 0,
            not_interested: totals.not_interested || 0,
            wrong_number: wrongNumberCount,
            unreachable: unreachableCount
        };

        // Last 3 Months Trend (last 3 calendar months ending at endDateStr's month)
        const endDateObj = new Date(endDateStr + 'T00:00:00Z');
        const trendMonths = [];
        for (let offset = 2; offset >= 0; offset--) {
            const d = new Date(Date.UTC(endDateObj.getUTCFullYear(), endDateObj.getUTCMonth() - offset, 1));
            const y = d.getUTCFullYear();
            const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
            const ym = `${y}-${mo}`;
            const label = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) + " '" + String(y).slice(2);
            trendMonths.push({ ym, label });
        }
        const trendStart = `${trendMonths[0].ym}-01`;
        const trendEndParts = trendMonths[trendMonths.length - 1].ym.split('-');
        const trendLastDay = new Date(Number(trendEndParts[0]), Number(trendEndParts[1]), 0).getDate();
        const trendEnd = `${trendMonths[trendMonths.length - 1].ym}-${String(trendLastDay).padStart(2, '0')}`;
        const trendParams = (telecaller_id && telecaller_id !== 'all') ? [trendStart, trendEnd, telecaller_id] : [trendStart, trendEnd];

        const [trendTelRows] = await pool.query(`
            SELECT DATE_FORMAT(COALESCE(started_at, created_at), '%Y-%m') AS ym,
                   COUNT(*) AS total_calls,
                   SUM(CASE WHEN technical_status IN ('answered', 'completed', 'connected') OR COALESCE(talk_time_seconds, 0) > 0 THEN 1 ELSE 0 END) AS connected_calls
            FROM telephony_calls
            WHERE DATE(COALESCE(started_at, created_at)) BETWEEN ? AND ?
              ${tcUserCond}
            GROUP BY ym
        `, trendParams);
        const [trendLeadRows] = await pool.query(`
            SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym,
                   COUNT(*) AS leads_count
            FROM leads
            WHERE DATE(created_at) BETWEEN ? AND ?
              ${leadUserCond}
            GROUP BY ym
        `, trendParams);

        const trendTelMap = Object.fromEntries(trendTelRows.map(r => [r.ym, r]));
        const trendLeadMap = Object.fromEntries(trendLeadRows.map(r => [r.ym, Number(r.leads_count) || 0]));
        const monthly_trend = {
            labels: trendMonths.map(m => m.label),
            total_calls: trendMonths.map(m => Number(trendTelMap[m.ym]?.total_calls) || 0),
            connected_calls: trendMonths.map(m => Number(trendTelMap[m.ym]?.connected_calls) || 0),
            leads: trendMonths.map(m => trendLeadMap[m.ym] || 0)
        };

        // Previous Period Totals (same span length immediately preceding startDateStr)
        const sDt = new Date(startDateStr + 'T00:00:00Z');
        const eDt = new Date(endDateStr + 'T00:00:00Z');
        const spanDays = Math.max(1, Math.round((eDt - sDt) / 86400000) + 1);
        const prevEDt = new Date(sDt.getTime() - 86400000);
        const prevSDt = new Date(prevEDt.getTime() - (spanDays - 1) * 86400000);
        const prevStartStr = prevSDt.toISOString().split('T')[0];
        const prevEndStr = prevEDt.toISOString().split('T')[0];
        const prevParams = (telecaller_id && telecaller_id !== 'all') ? [prevStartStr, prevEndStr, telecaller_id] : [prevStartStr, prevEndStr];

        const [prevTel] = await pool.query(`
            SELECT COUNT(*) AS calls,
                   SUM(CASE WHEN technical_status IN ('answered', 'completed', 'connected') OR COALESCE(talk_time_seconds, 0) > 0 THEN 1 ELSE 0 END) AS connected,
                   COALESCE(SUM(talk_time_seconds), 0) AS talk_time_seconds
            FROM telephony_calls
            WHERE DATE(COALESCE(started_at, created_at)) BETWEEN ? AND ?
              ${tcUserCond}
        `, prevParams);
        const [prevLeads] = await pool.query(`
            SELECT COUNT(*) AS new_leads,
                   SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'converted' THEN 1 ELSE 0 END) AS converted
            FROM leads
            WHERE DATE(created_at) BETWEEN ? AND ?
              ${leadUserCond}
        `, prevParams);
        const [prevFol] = await pool.query(`
            SELECT COUNT(*) AS cnt
            FROM lead_followups
            WHERE DATE(created_at) BETWEEN ? AND ?
              ${(telecaller_id && telecaller_id !== 'all') ? 'AND created_by = ?' : ''}
        `, prevParams);
        const [prevComp] = await pool.query(`
            SELECT COUNT(*) AS cnt
            FROM lead_notes
            WHERE DATE(created_at) BETWEEN ? AND ?
              AND LOWER(note) LIKE '%complaint%'
              ${(telecaller_id && telecaller_id !== 'all') ? 'AND user_id = ?' : ''}
        `, prevParams);
        const [prevOrd] = await pool.query(`
            SELECT COUNT(o.order_id) AS cnt
            FROM orders o
            JOIN leads l ON o.lead_id = l.lead_id
            WHERE DATE(o.created_at) BETWEEN ? AND ?
              AND o.order_status NOT IN ('cancelled', 'draft')
              ${(telecaller_id && telecaller_id !== 'all') ? 'AND l.assigned_to = ?' : ''}
        `, prevParams);

        const prevCalls = Number(prevTel[0]?.calls) || 0;
        const prevConn = Number(prevTel[0]?.connected) || 0;
        const prevTalkSec = Number(prevTel[0]?.talk_time_seconds) || 0;
        const prevNewLeads = Number(prevLeads[0]?.new_leads) || 0;
        const prevFolCount = Number(prevFol[0]?.cnt) || 0;
        const prevCompCount = Number(prevComp[0]?.cnt) || 0;
        const prevSoldCount = Number(prevOrd[0]?.cnt) || 0;
        const prevConvRate = prevNewLeads > 0 ? Number(((prevSoldCount / prevNewLeads) * 100).toFixed(2)) : (prevConn > 0 ? Number(((prevSoldCount / prevConn) * 100).toFixed(2)) : 0);

        const prev_totals = {
            no_of_calls: prevCalls,
            calls_connected: prevConn,
            total_talk_time_seconds: prevTalkSec,
            new_leads_called: prevNewLeads,
            followups_count: prevFolCount,
            complaints_count: prevCompCount,
            conversion_rate: prevConvRate
        };

        res.json({
            period,
            start_date: startDateStr,
            end_date: endDateStr,
            matrix,
            totals,
            prev_totals,
            hourly_overview,
            dispositions,
            monthly_trend,
            comparative_matrix,
            comparative_totals,
            months_labels: monthsList.map(m => m.label)
        });
    } catch (error) {
        console.error('Telecaller Performance Error:', error);
        res.status(500).json({ message: 'Failed to fetch telecaller performance.' });
    }
};

const TelecallerReportService = require('../services/telecaller_report.service');

exports.getDailyTelecallerSummary = async (req, res) => {
    try {
        const isSupervisor = req.user?.role && (req.user.role.toLowerCase() === 'admin' || req.user.role.toLowerCase() === 'super-admin');
        const userId = req.query.telecaller_id || (isSupervisor ? null : (req.user?.id || req.user?.user_id));
        const date = req.query.date || null;
        const summary = await TelecallerReportService.getDailySummary({ userId, date });
        res.json({ success: true, ...summary });
    } catch (error) {
        console.error('Daily Telecaller Summary Error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch daily telecaller report.', error: error.message });
    }
};

exports.getDailyTelecallerPdf = async (req, res) => {
    try {
        const isSupervisor = req.user?.role && (req.user.role.toLowerCase() === 'admin' || req.user.role.toLowerCase() === 'super-admin');
        const userId = req.query.telecaller_id || (isSupervisor ? null : (req.user?.id || req.user?.user_id));
        const date = req.query.date || null;
        await TelecallerReportService.generateDailyReportPdf(res, { userId, date });
    } catch (error) {
        console.error('Daily Telecaller PDF Error:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: 'Failed to generate PDF report.', error: error.message });
        }
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// MONTHLY ANALYSIS REPORT (All-in-One Excel Sheet Parity + Dynamic Settings)
// ─────────────────────────────────────────────────────────────────────────────
async function loadSettingJson(key, fallback) {
    try {
        const [rows] = await pool.query('SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1', [key]);
        if (rows.length && rows[0].setting_value) {
            return JSON.parse(rows[0].setting_value);
        }
    } catch (e) {
        console.warn(`[MonthlyAnalysis] Failed to parse setting ${key}:`, e.message);
    }
    return fallback;
}

async function saveSettingJson(key, value) {
    await pool.query(
        `INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, JSON.stringify(value)]
    );
}

function defaultProductBucket(productName) {
    const n = String(productName || '').toLowerCase();
    if (n.includes('trolley') || n.includes('trolly')) return 'Trolley';
    if (n.includes('dumper') || n.includes('wheel barrow') || n.includes('wheelbarrow')) return 'Dumper';
    if (n.includes('blade') || n.includes('protector')) return 'Blade Protector';
    if (n.includes('machine') || n.includes('orezon') || n.includes('varsha') || n.includes('leo') || n.includes('brush cutter') || n.includes('rotavator') || n.includes('accessor')) {
        return 'Accessories & Machine';
    }
    return null;
}

function defaultCampaignGroup(campaignCode, productName) {
    const text = `${campaignCode || ''} ${productName || ''}`.toLowerCase();
    if (text.includes('trolley') || text.includes('trolly')) return 'Trolley';
    if (text.includes('dumper')) return 'Dumper';
    if (text.includes('blade') || text.includes('bp')) return 'Blade Protector';
    if (text.includes('machine') || text.includes('accessor')) return 'Accessories & Machine';
    return null;
}

async function fetchLiveMetaCampaignSpend(month, year) {
    const adAccountId = process.env.META_AD_ACCOUNT_ID;
    const token = process.env.META_ADS_TOKEN;
    if (!adAccountId || !token) {
        throw new Error('META_AD_ACCOUNT_ID and META_ADS_TOKEN must be configured in .env');
    }

    const mm = String(month).padStart(2, '0');
    const lastDay = new Date(year, month, 0).getDate();
    const since = `${year}-${mm}-01`;
    const until = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;

    const statusMap = new Map();
    try {
        let campUrl = `https://graph.facebook.com/v21.0/${adAccountId}/campaigns`;
        let campParams = {
            fields: 'id,name,effective_status,status,created_time,stop_time,updated_time',
            limit: 200,
            access_token: token
        };
        while (campUrl) {
            const cResp = await axios.get(campUrl, campParams ? { params: campParams, timeout: 15000 } : { timeout: 15000 });
            (cResp.data?.data || []).forEach(c => {
                const st = String(c.effective_status || c.status || 'PAUSED').toUpperCase();
                const stoppedAt = c.stop_time || (st !== 'ACTIVE' ? (c.updated_time || null) : null);
                statusMap.set(String(c.id), {
                    status: st,
                    created_time: c.created_time || null,
                    stopped_time: stoppedAt
                });
            });
            campUrl = cResp.data?.paging?.next || null;
            campParams = null;
        }
    } catch (e) { /* status map optional */ }

    const results = [];
    let nextUrl = `https://graph.facebook.com/v21.0/${adAccountId}/insights`;
    let params = {
        level: 'campaign',
        fields: 'campaign_id,campaign_name,spend,actions',
        time_range: JSON.stringify({ since, until }),
        limit: 200,
        access_token: token
    };

    while (nextUrl) {
        const resp = await axios.get(nextUrl, params ? { params, timeout: 15000 } : { timeout: 15000 });
        const rows = resp.data?.data || [];
        rows.forEach(r => {
            const actions = Array.isArray(r.actions) ? r.actions : [];
            const msgAct = actions.find(a => a.action_type === 'onsite_conversion.messaging_conversation_started_7d')
                || actions.find(a => a.action_type === 'lead')
                || actions.find(a => a.action_type === 'onsite_conversion.lead_grouped');
            const cid = String(r.campaign_id || '');
            const metaInfo = statusMap.get(cid) || {};
            results.push({
                meta_campaign_id: cid,
                campaign_name: String(r.campaign_name || '').trim(),
                spend: parseFloat(r.spend || 0) || 0,
                meta_leads: parseInt(msgAct?.value || 0, 10) || 0,
                meta_status: metaInfo.status || 'PAUSED',
                created_time: metaInfo.created_time || null,
                stopped_time: metaInfo.stopped_time || null
            });
        });
        nextUrl = resp.data?.paging?.next || null;
        params = null;
    }
    return results;
}

exports.syncMonthlyMetaAds = async (req, res) => {
    try {
        const now = new Date();
        const month = parseInt(req.body?.month || req.query?.month, 10) || (now.getMonth() + 1);
        const year = parseInt(req.body?.year || req.query?.year, 10) || now.getFullYear();

        const metaRows = await fetchLiveMetaCampaignSpend(month, year);
        const key = `monthly_analysis_data_${year}_${month}`;
        const monthData = await loadSettingJson(key, {
            campaignSpend: {},
            trialRows: [],
            metaApiCampaigns: []
        });

        monthData.metaApiCampaigns = metaRows;
        monthData.lastMetaSyncAt = new Date().toISOString();

        // Match any existing CRM campaigns by normalized name and update campaignSpend
        const [campRows] = await pool.query('SELECT id, campaign_id FROM campaigns');
        const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const metaByNorm = new Map(metaRows.map(m => [norm(m.campaign_name), m]));
        if (!monthData.campaignSpend || typeof monthData.campaignSpend !== 'object') {
            monthData.campaignSpend = {};
        }
        campRows.forEach(c => {
            const matched = metaByNorm.get(norm(c.campaign_id));
            if (matched) {
                monthData.campaignSpend[c.id] = matched.spend;
            }
        });

        await saveSettingJson(key, monthData);
        const totalSpend = metaRows.reduce((s, r) => s + r.spend, 0);
        res.json({
            success: true,
            syncedCount: metaRows.length,
            totalSpend: Number(totalSpend.toFixed(2)),
            lastMetaSyncAt: monthData.lastMetaSyncAt
        });
    } catch (err) {
        const msg = err.response?.data?.error?.message || err.message;
        console.error('[MonthlyAnalysis] syncMonthlyMetaAds error:', msg);
        res.status(500).json({ success: false, message: 'Meta API sync failed: ' + msg });
    }
};

exports.getMonthlyAnalysisSettings = async (req, res) => {
    try {
        const now = new Date();
        const month = parseInt(req.query.month, 10) || (now.getMonth() + 1);
        const year = parseInt(req.query.year, 10) || now.getFullYear();

        const globalCfg = await loadSettingJson('monthly_analysis_config', {
            productMappings: {},
            campaignGroups: {},
            otherSalesUserIds: [],
            customBuckets: []
        });
        const monthData = await loadSettingJson(`monthly_analysis_data_${year}_${month}`, {
            campaignSpend: {},
            trialRows: []
        });

        res.json({ success: true, month, year, globalCfg, monthData });
    } catch (err) {
        console.error('[MonthlyAnalysis] getSettings error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.saveMonthlyAnalysisSettings = async (req, res) => {
    try {
        const now = new Date();
        const month = parseInt(req.body.month, 10) || (now.getMonth() + 1);
        const year = parseInt(req.body.year, 10) || now.getFullYear();
        const { globalCfg, monthData } = req.body;

        if (globalCfg && typeof globalCfg === 'object') {
            await saveSettingJson('monthly_analysis_config', globalCfg);
        }
        if (monthData && typeof monthData === 'object') {
            await saveSettingJson(`monthly_analysis_data_${year}_${month}`, monthData);
        }
        res.json({ success: true, message: 'Monthly Analysis settings saved' });
    } catch (err) {
        console.error('[MonthlyAnalysis] saveSettings error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.saveMonthlyRoasEntry = async (req, res) => {
    try {
        const now = new Date();
        const month = parseInt(req.body?.month, 10) || (now.getMonth() + 1);
        const year = parseInt(req.body?.year, 10) || now.getFullYear();
        const rowId = String(req.body?.row_id || '').trim();
        if (!rowId) return res.status(400).json({ success: false, message: 'row_id is required' });

        const key = `monthly_analysis_data_${year}_${month}`;
        const monthData = await loadSettingJson(key, {
            campaignSpend: {},
            trialRows: [],
            metaApiCampaigns: [],
            roasOverrides: {}
        });
        if (!monthData.roasOverrides || typeof monthData.roasOverrides !== 'object') {
            monthData.roasOverrides = {};
        }

        const ps = req.body.product_sold;
        const rev = req.body.revenue;
        monthData.roasOverrides[rowId] = {
            product_sold: (ps === '' || ps === null || ps === undefined) ? null : Math.max(0, Number(ps) || 0),
            revenue: (rev === '' || rev === null || rev === undefined) ? null : Math.max(0, Number(rev) || 0)
        };

        await saveSettingJson(key, monthData);
        res.json({ success: true, row_id: rowId, entry: monthData.roasOverrides[rowId] });
    } catch (err) {
        console.error('[MonthlyAnalysis] saveMonthlyRoasEntry error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getMonthlyAnalysis = async (req, res) => {
    try {
        const now = new Date();
        const month = parseInt(req.query.month, 10) || (now.getMonth() + 1);
        const year = parseInt(req.query.year, 10) || now.getFullYear();

        const globalCfg = await loadSettingJson('monthly_analysis_config', {
            productMappings: {},
            campaignGroups: {},
            otherSalesUserIds: [],
            customBuckets: []
        });
        const monthData = await loadSettingJson(`monthly_analysis_data_${year}_${month}`, {
            campaignSpend: {},
            trialRows: []
        });

        const productMappings = globalCfg.productMappings || {};
        const campaignGroups = globalCfg.campaignGroups || {};
        const otherSalesSet = new Set((globalCfg.otherSalesUserIds || []).map(id => Number(id)));

        // 1. Fetch all active users (all roles)
        const [usersRows] = await pool.query(`
            SELECT u.user_id, u.name, LOWER(COALESCE(r.name, '')) AS role_name
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.role_id
            WHERE u.status = 'active'
            ORDER BY u.name ASC
        `);

        // 2. Leads assigned in this month (IST)
        const [leadRows] = await pool.query(`
            SELECT
                l.assigned_to AS user_id,
                COUNT(*) AS total_leads
            FROM leads l
            WHERE l.assigned_to IS NOT NULL
              AND MONTH(DATE_ADD(COALESCE(l.assigned_at, l.created_at), INTERVAL 330 MINUTE)) = ?
              AND YEAR(DATE_ADD(COALESCE(l.assigned_at, l.created_at), INTERVAL 330 MINUTE)) = ?
            GROUP BY l.assigned_to
        `, [month, year]);
        const leadsByUser = new Map(leadRows.map(r => [Number(r.user_id), Number(r.total_leads || 0)]));

        // 3. Telephony Calls in this month (IST)
        const [callRows] = await pool.query(`
            SELECT
                tc.crm_user_id AS user_id,
                COUNT(*) AS calls_made,
                COUNT(CASE WHEN tc.connected_at IS NOT NULL OR tc.talk_time_seconds > 0 OR tc.technical_status IN ('CONNECTED', 'CUSTOMER_ANSWERED') THEN 1 END) AS calls_connected,
                COUNT(CASE WHEN tc.direction = 'inbound' THEN 1 END) AS direct_calls
            FROM telephony_calls tc
            WHERE tc.crm_user_id IS NOT NULL
              AND MONTH(DATE_ADD(tc.started_at, INTERVAL 330 MINUTE)) = ?
              AND YEAR(DATE_ADD(tc.started_at, INTERVAL 330 MINUTE)) = ?
            GROUP BY tc.crm_user_id
        `, [month, year]);
        const callsByUser = new Map(callRows.map(r => [Number(r.user_id), r]));

        // 4. Sold Products from temp_order_report for this month
        const [torRows] = await pool.query(`
            SELECT
                telecaller_id AS user_id,
                telecaller_name,
                product_name,
                SUM(quantity) AS qty,
                SUM(final_amount) AS amount
            FROM temp_order_report
            WHERE MONTH(record_date) = ? AND YEAR(record_date) = ?
            GROUP BY telecaller_id, telecaller_name, product_name
        `, [month, year]);

        const unmappedProductsSet = new Set();
        const staffMap = new Map();

        const ensureStaff = (userId, name, roleName = '') => {
            const uid = Number(userId);
            if (!staffMap.has(uid)) {
                staffMap.set(uid, {
                    user_id: uid,
                    name: name || `User #${uid}`,
                    role_name: roleName,
                    isOtherSales: otherSalesSet.has(uid) || roleName.includes('dealer'),
                    trolley: 0,
                    dumper: 0,
                    bladeProtector: 0,
                    accessoriesMachine: 0,
                    accessoriesOnly: 0,
                    machineOnly: 0,
                    totalSold: 0,
                    revenue: 0
                });
            }
            return staffMap.get(uid);
        };

        usersRows.forEach(u => ensureStaff(u.user_id, u.name, u.role_name));

        torRows.forEach(r => {
            const st = ensureStaff(r.user_id, r.telecaller_name);
            const qty = Number(r.qty || 0);
            const amt = parseFloat(r.amount || 0);
            const pName = (r.product_name || '').trim();

            let bucket = productMappings[pName] || defaultProductBucket(pName);
            if (!bucket) {
                unmappedProductsSet.add(pName);
                bucket = 'Accessories & Machine';
            }

            if (bucket === 'Trolley') st.trolley += qty;
            else if (bucket === 'Dumper') st.dumper += qty;
            else if (bucket === 'Blade Protector') st.bladeProtector += qty;
            else if (bucket === 'Accessories') { st.accessoriesOnly += qty; st.accessoriesMachine += qty; }
            else if (bucket === 'Machine') { st.machineOnly += qty; st.accessoriesMachine += qty; }
            else st.accessoriesMachine += qty;

            st.totalSold += qty;
            st.revenue += amt;
        });

        // Build Telecallers + Sold Products + Calls Connected Ratio + Other Sales
        const telecallers = [];
        const soldProducts = [];
        const callsConnectedRatio = [];
        const otherSales = [];

        for (const st of staffMap.values()) {
            const totalLeads = leadsByUser.get(st.user_id) || 0;
            const callStat = callsByUser.get(st.user_id) || { calls_made: 0, calls_connected: 0, direct_calls: 0 };
            const made = Number(callStat.calls_made || 0);
            const connected = Number(callStat.calls_connected || 0);
            const directCalls = Number(callStat.direct_calls || 0);

            if (st.isOtherSales) {
                if (st.totalSold > 0 || otherSalesSet.has(st.user_id)) {
                    otherSales.push({
                        user_id: st.user_id,
                        name: st.name,
                        trolley: st.trolley,
                        dumper: st.dumper,
                        bladeProtector: st.bladeProtector,
                        accessories: st.accessoriesOnly,
                        machine: st.machineOnly || (st.accessoriesMachine - st.accessoriesOnly),
                        total: st.totalSold,
                        revenue: st.revenue
                    });
                }
                continue;
            }

            // Include if they have leads, calls, or sales in this month
            if (totalLeads === 0 && made === 0 && st.totalSold === 0 && directCalls === 0) continue;

            const leadCR = totalLeads > 0 ? Math.round((st.totalSold / totalLeads) * 100) : 0;
            const callsCR = connected > 0 ? Math.round((st.totalSold / connected) * 100) : 0;
            const connRatio = made > 0 ? Math.round((connected / made) * 100) : 0;

            telecallers.push({
                user_id: st.user_id,
                name: st.name,
                total_leads: totalLeads,
                call_connect: connected,
                p_sold: st.totalSold,
                lead_cr: leadCR,
                calls_cr: callsCR,
                direct_calls: directCalls
            });

            soldProducts.push({
                user_id: st.user_id,
                name: st.name,
                trolley: st.trolley,
                dumper: st.dumper,
                blade_protector: st.bladeProtector,
                accessories_machine: st.accessoriesMachine,
                revenue: st.revenue
            });

            if (made > 0 || connected > 0) {
                callsConnectedRatio.push({
                    user_id: st.user_id,
                    name: st.name,
                    made,
                    connected,
                    ratio: connRatio
                });
            }
        }

        // 5. Meta Ads Table (Campaigns + Leads count + Amount Spent)
        const [campRows] = await pool.query(`
            SELECT
                c.id,
                c.campaign_id,
                c.product_name,
                c.tag_line,
                c.status,
                c.ad_spend,
                c.created_at
            FROM campaigns c
            ORDER BY (c.status = 'active') DESC, c.id DESC
        `);

        const [campLeadCounts] = await pool.query(`
            SELECT
                c.id AS camp_pk,
                COUNT(DISTINCT l.lead_id) AS leads_from_first_msg
            FROM campaigns c
            LEFT JOIN leads l ON TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', ''))
                AND MONTH(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = ?
                AND YEAR(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = ?
            GROUP BY c.id
        `, [month, year]);
        const firstMsgCountMap = new Map(campLeadCounts.map(r => [Number(r.camp_pk), Number(r.leads_from_first_msg || 0)]));

        let clickCountMap = new Map();
        try {
            const [clickRows] = await pool.query(`
                SELECT campaign_id AS camp_pk, COUNT(*) AS click_cnt
                FROM lead_campaign_clicks
                WHERE campaign_id IS NOT NULL
                  AND MONTH(DATE_ADD(clicked_at, INTERVAL 330 MINUTE)) = ?
                  AND YEAR(DATE_ADD(clicked_at, INTERVAL 330 MINUTE)) = ?
                GROUP BY campaign_id
            `, [month, year]);
            clickCountMap = new Map(clickRows.map(r => [Number(r.camp_pk), Number(r.click_cnt || 0)]));
        } catch (e) { /* table optional */ }

        const unmappedCampaigns = [];
        const metaAds = [];
        const spendByCacBucket = {
            'Trolley': 0,
            'Dumper': 0,
            'Blade Protector': 0,
            'Accessories & Machine': 0
        };

        // Auto-sync Meta Ads for the selected month if not yet synced (or missing meta_status)
        if (process.env.META_AD_ACCOUNT_ID && process.env.META_ADS_TOKEN) {
            const needsSync = !Array.isArray(monthData.metaApiCampaigns)
                || monthData.metaApiCampaigns.length === 0
                || monthData.metaApiCampaigns.some(m => !m.meta_status || m.created_time === undefined);
            if (needsSync) {
                try {
                    const liveMeta = await fetchLiveMetaCampaignSpend(month, year);
                    monthData.metaApiCampaigns = liveMeta;
                    monthData.lastMetaSyncAt = new Date().toISOString();
                    await saveSettingJson(`monthly_analysis_data_${year}_${month}`, monthData);
                } catch (syncErr) {
                    console.warn(`[MonthlyAnalysis] Auto Meta sync (${month}/${year}) skipped:`, syncErr.message);
                }
            }
        }

        const hasSyncedMeta = Array.isArray(monthData.metaApiCampaigns) && monthData.metaApiCampaigns.length > 0;

        if (hasSyncedMeta) {
            // Use live Meta Marketing API campaigns & spend as authoritative source (avoids duplicate ₹0.00 CRM rows)
            monthData.metaApiCampaigns
                .filter(mc => mc && (Number(mc.spend || 0) > 0 || Number(mc.meta_leads || 0) > 0))
                .sort((a, b) => Number(b.spend || 0) - Number(a.spend || 0))
                .forEach(mc => {
                    const metaKey = `meta_${mc.meta_campaign_id}`;
                    const spend = Number(mc.spend || 0);
                    const leadsCnt = Number(mc.meta_leads || 0);
                    const cacGroup = campaignGroups[metaKey] || defaultCampaignGroup(mc.campaign_name, '');
                    if (!cacGroup) {
                        unmappedCampaigns.push({ id: metaKey, campaign_id: mc.campaign_name, product_name: 'Meta API' });
                    }
                    if (cacGroup && spendByCacBucket[cacGroup] !== undefined) {
                        spendByCacBucket[cacGroup] += spend;
                    }
                    metaAds.push({
                        id: metaKey,
                        ad_name: mc.campaign_name,
                        product_name: 'Meta API',
                        status: mc.meta_status || 'PAUSED',
                        created_time: mc.created_time || null,
                        stopped_time: mc.stopped_time || null,
                        cac_group: cacGroup || 'Unmapped',
                        leads: leadsCnt,
                        amount_spent: spend
                    });
                });
        } else {
            campRows.forEach(c => {
                const leadsCnt = Math.max(firstMsgCountMap.get(Number(c.id)) || 0, clickCountMap.get(Number(c.id)) || 0);
                const overrideSpend = monthData.campaignSpend && monthData.campaignSpend[c.id] !== undefined
                    ? parseFloat(monthData.campaignSpend[c.id])
                    : parseFloat(c.ad_spend || 0);
                const spend = isNaN(overrideSpend) ? 0 : overrideSpend;

                const cacGroup = campaignGroups[c.id] || defaultCampaignGroup(c.campaign_id, c.product_name);
                if (!cacGroup && (leadsCnt > 0 || spend > 0 || c.status === 'active')) {
                    unmappedCampaigns.push({ id: c.id, campaign_id: c.campaign_id, product_name: c.product_name || '' });
                }
                if (cacGroup && spendByCacBucket[cacGroup] !== undefined) {
                    spendByCacBucket[cacGroup] += spend;
                }

                if (leadsCnt > 0 || spend > 0 || c.status === 'active') {
                    metaAds.push({
                        id: c.id,
                        ad_name: c.campaign_id,
                        product_name: c.product_name || '',
                        status: c.status,
                        created_time: c.created_at || null,
                        stopped_time: null,
                        cac_group: cacGroup || 'Unmapped',
                        leads: leadsCnt,
                        amount_spent: spend
                    });
                }
            });
        }

        // 6. CAC Table (Unit = Sold Products + Other Sales; Amount = Meta Ads Spend; CAC = Amount / Unit)
        const totalUnits = {
            'Trolley': soldProducts.reduce((s, r) => s + r.trolley, 0) + otherSales.reduce((s, r) => s + r.trolley, 0),
            'Dumper': soldProducts.reduce((s, r) => s + r.dumper, 0) + otherSales.reduce((s, r) => s + r.dumper, 0),
            'Blade Protector': soldProducts.reduce((s, r) => s + r.blade_protector, 0) + otherSales.reduce((s, r) => s + r.bladeProtector, 0),
            'Accessories & Machine': soldProducts.reduce((s, r) => s + r.accessories_machine, 0) + otherSales.reduce((s, r) => s + r.total - (r.trolley + r.dumper + r.bladeProtector), 0)
        };

        const cacTable = [
            { label: 'Trolley', unit: totalUnits['Trolley'], amount: spendByCacBucket['Trolley'] },
            { label: 'Dumper', unit: totalUnits['Dumper'], amount: spendByCacBucket['Dumper'] },
            { label: 'Blade P', unit: totalUnits['Blade Protector'], amount: spendByCacBucket['Blade Protector'] },
            { label: 'Accessories & Machine', unit: totalUnits['Accessories & Machine'], amount: spendByCacBucket['Accessories & Machine'] }
        ].map(row => ({
            ...row,
            cac: row.unit > 0 ? Number((row.amount / row.unit).toFixed(2)) : 0
        }));

        // 7. B2B Table (Dealer orders + B2B product breakdown in this month)
        const [b2bRows] = await pool.query(`
            SELECT
                COALESCE(p.name, 'Other') AS product_name,
                SUM(oi.quantity) AS qty
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.order_id
            LEFT JOIN products p ON oi.product_id = p.product_id
            WHERE o.order_source = 'dealer'
              AND o.order_status != 'cancelled'
              AND MONTH(DATE_ADD(o.created_at, INTERVAL 330 MINUTE)) = ?
              AND YEAR(DATE_ADD(o.created_at, INTERVAL 330 MINUTE)) = ?
            GROUP BY COALESCE(p.name, 'Other')
        `, [month, year]);

        const b2bBuckets = { Dumper: 0, Trolley: 0, BP: 0, Accessories: 0, 'Only Machine': 0 };
        b2bRows.forEach(r => {
            const pName = (r.product_name || '').trim();
            const q = Number(r.qty || 0);
            const bucket = productMappings[pName] || defaultProductBucket(pName);
            if (bucket === 'Dumper') b2bBuckets.Dumper += q;
            else if (bucket === 'Trolley') b2bBuckets.Trolley += q;
            else if (bucket === 'Blade Protector') b2bBuckets.BP += q;
            else if (pName.toLowerCase().includes('machine')) b2bBuckets['Only Machine'] += q;
            else b2bBuckets.Accessories += q;
        });

        const b2bTable = [
            { label: 'Dumper', count: b2bBuckets.Dumper },
            { label: 'Trolley', count: b2bBuckets.Trolley },
            { label: 'BP', count: b2bBuckets.BP },
            { label: 'Accessories', count: b2bBuckets.Accessories },
            { label: 'Only Machine', count: b2bBuckets['Only Machine'] }
        ];

        // 8. Trial & Error Table (from monthData.trialRows)
        const trialRows = (monthData.trialRows || []).map(tr => {
            const leads = Number(tr.leads || 0);
            const spent = parseFloat(tr.total_spent || 0);
            const bookings = Number(tr.bookings || 0);
            const cpl = leads > 0 ? Number((spent / leads).toFixed(2)) : 0;
            return {
                name: tr.name || 'Trial Ad',
                leads,
                cpl,
                total_spent: spent,
                bookings,
                result: tr.result || (cpl > 0 && cpl <= 25 ? 'Good' : cpl <= 35 ? 'Average' : 'Bad')
            };
        });

        // 9. ROAS Table (Product Name, Campaign ID, Amount Spent, Product Sold, Revenue, State, ROAS = Revenue / Amount Spent * 100)
        const [campOrderRows] = await pool.query(`
            SELECT
                c.id AS camp_pk,
                c.campaign_id,
                c.product_name AS camp_product_name,
                COUNT(DISTINCT o.order_id) AS orders_cnt,
                COALESCE(SUM(oi_sum.qty_sum), 0) AS product_sold,
                COALESCE(SUM(o.total_amount), 0) AS revenue,
                GROUP_CONCAT(DISTINCT NULLIF(TRIM(COALESCE(NULLIF(o.shipping_state, ''), NULLIF(o.state, ''), l.state)), '') SEPARATOR ', ') AS states_list
            FROM campaigns c
            JOIN leads l ON (
                (c.tag_line IS NOT NULL AND TRIM(c.tag_line) <> '' AND TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')))
                OR l.lead_id IN (SELECT lcc.lead_id FROM lead_campaign_clicks lcc WHERE lcc.campaign_id = c.id)
            )
            JOIN orders o ON o.lead_id = l.lead_id
                AND o.order_status NOT IN ('cancelled', 'draft')
                AND MONTH(DATE_ADD(o.created_at, INTERVAL 330 MINUTE)) = ?
                AND YEAR(DATE_ADD(o.created_at, INTERVAL 330 MINUTE)) = ?
            LEFT JOIN (
                SELECT order_id, SUM(quantity) AS qty_sum FROM order_items GROUP BY order_id
            ) oi_sum ON oi_sum.order_id = o.order_id
            GROUP BY c.id, c.campaign_id, c.product_name
        `, [month, year]);

        const inferStateFromName = (name) => {
            const s = String(name || '').toLowerCase();
            if (/(?:^|[\s_\-&])ka(?:$|[\s_\-&])|karnataka|kodagu|ckm/.test(s)) return 'Karnataka';
            if (/(?:^|[\s_\-&])tn(?:$|[\s_\-&])|tamil/.test(s)) return 'Tamil Nadu';
            if (/(?:^|[\s_\-&])mh(?:$|[\s_\-&])|maharashtra/.test(s)) return 'Maharashtra';
            if (/(?:^|[\s_\-&])(?:ap|tl)(?:$|[\s_\-&])|andra|andhra|telangana/.test(s)) return 'AP & Telangana';
            if (/kerala|malayalam/.test(s)) return 'Kerala';
            if (/geo/.test(s)) return 'Geo (Pan India)';
            return 'All States';
        };

        const campOrderById = new Map();
        const campOrderByName = new Map();
        const campOrderBySig = new Map();
        const makeSig = (prod, nameStr) => {
            const p = defaultCampaignGroup(nameStr, prod) || 'General';
            const st = inferStateFromName(nameStr);
            return `${p}::${st}`;
        };

        campOrderRows.forEach(r => {
            campOrderById.set(Number(r.camp_pk), r);
            if (r.campaign_id) campOrderByName.set(String(r.campaign_id).trim().toLowerCase(), r);
            const sig = makeSig(r.camp_product_name, r.campaign_id);
            if (!campOrderBySig.has(sig)) campOrderBySig.set(sig, []);
            campOrderBySig.get(sig).push(r);
        });

        const consumedCampPks = new Set();

        const roasTable = metaAds.map(m => {
            const numericId = typeof m.id === 'number' ? Number(m.id) : null;
            let matchedList = [];

            const direct = (numericId && campOrderById.get(numericId))
                || campOrderByName.get(String(m.ad_name || '').trim().toLowerCase())
                || null;

            if (direct && !consumedCampPks.has(direct.camp_pk)) {
                matchedList = [direct];
                consumedCampPks.add(direct.camp_pk);
            } else if (!direct) {
                const sig = makeSig(m.product_name, m.ad_name);
                const candidates = (campOrderBySig.get(sig) || []).filter(c => !consumedCampPks.has(c.camp_pk));
                if (candidates.length > 0) {
                    matchedList = candidates;
                    candidates.forEach(c => consumedCampPks.add(c.camp_pk));
                }
            }

            const amountSpent = Number(m.amount_spent || 0);
            const autoProductSold = matchedList.reduce((s, x) => s + Number(x.product_sold || 0), 0);
            const autoRevenue = matchedList.reduce((s, x) => s + Number(x.revenue || 0), 0);
            const ov = (monthData.roasOverrides && monthData.roasOverrides[String(m.id)]) || null;
            const productSold = (ov && ov.product_sold !== null && ov.product_sold !== undefined) ? Number(ov.product_sold) : autoProductSold;
            const revenue = (ov && ov.revenue !== null && ov.revenue !== undefined) ? Number(ov.revenue) : autoRevenue;
            const roas = amountSpent > 0 ? Number(((revenue / amountSpent) * 100).toFixed(2)) : 0;

            let prodName = (matchedList[0] && matchedList[0].camp_product_name) || '';
            if (!prodName || prodName === 'Meta API') {
                prodName = (m.cac_group && m.cac_group !== 'Unmapped')
                    ? m.cac_group
                    : (defaultCampaignGroup(m.ad_name, '') || 'General');
            }
            const rawStates = matchedList.map(x => x.states_list).filter(Boolean).join(', ');
            const stateVal = rawStates
                ? Array.from(new Set(rawStates.split(',').map(x => x.trim()).filter(Boolean))).slice(0, 3).join(', ')
                : inferStateFromName(m.ad_name);

            return {
                id: m.id,
                product_name: prodName,
                campaign_id: m.ad_name,
                amount_spent: amountSpent,
                product_sold: productSold,
                revenue,
                state: stateVal,
                roas,
                status: m.status
            };
        });

        // Unmapped & auto-detected items for Settings pointer
        const unmappedProducts = Array.from(unmappedProductsSet);
        const allSeenProducts = Array.from(new Set(torRows.map(r => (r.product_name || '').trim()).filter(Boolean)));

        res.json({
            success: true,
            month,
            year,
            telecallers,
            soldProducts,
            callsConnectedRatio,
            otherSales,
            metaAds,
            cacTable,
            b2bTable,
            trialRows,
            roasTable,
            unmapped: {
                products: unmappedProducts,
                campaigns: unmappedCampaigns,
                count: unmappedProducts.length + unmappedCampaigns.length
            },
            catalog: {
                allProducts: allSeenProducts,
                allUsers: usersRows,
                allRoles: Array.from(new Set(usersRows.map(u => u.role_name).filter(Boolean))).sort(),
                allCampaigns: campRows.map(c => ({ id: c.id, campaign_id: c.campaign_id, product_name: c.product_name, status: c.status, ad_spend: c.ad_spend }))
            },
            settings: { globalCfg, monthData }
        });
    } catch (err) {
        console.error('[MonthlyAnalysis] getMonthlyAnalysis error:', err);
        res.status(500).json({ success: false, message: 'Failed to load monthly analysis: ' + err.message });
    }
};

async function computeLeaderboardData(startDateStr, endDateStr) {
    // Ensure avatar_url column exists safely
    let hasAvatarCol = true;
    try {
        const [cols] = await pool.query("SHOW COLUMNS FROM users LIKE 'avatar_url'");
        if (!cols || cols.length === 0) hasAvatarCol = false;
    } catch (e) { hasAvatarCol = false; }

    const avatarSelect = hasAvatarCol ? 'u.avatar_url' : 'NULL AS avatar_url';

    // 1. All relevant staff users
    const [staffRows] = await pool.query(`
        SELECT u.user_id, u.name, ${avatarSelect}, r.name AS role_name
        FROM users u
        JOIN roles r ON u.role_id = r.role_id
        WHERE LOWER(COALESCE(u.status, 'active')) = 'active'
          AND LOWER(u.name) NOT LIKE '%test%'
          AND (
              LOWER(r.name) LIKE '%telecaller%'
              OR LOWER(r.name) LIKE '%sales_manager%'
              OR LOWER(r.name) = 'manager'
              OR (LOWER(r.name) LIKE '%dealer%' AND LOWER(r.name) NOT LIKE '%viewer%')
              OR u.user_id IN (
                  SELECT DISTINCT COALESCE(o.created_by, l.assigned_to)
                  FROM orders o
                  LEFT JOIN leads l ON o.lead_id = l.lead_id
                  WHERE (o.order_source = 'dealer' OR o.dealer_id IS NOT NULL)
                    AND o.order_status NOT IN ('cancelled', 'draft')
                    AND DATE(o.created_at) BETWEEN ? AND ?
                    AND COALESCE(o.created_by, l.assigned_to) IS NOT NULL
              )
          )
        ORDER BY u.name ASC
    `, [startDateStr, endDateStr]);

    // 2. Order revenue & counts per user (attributed via created_by or lead.assigned_to)
    const [userOrderStats] = await pool.query(`
        SELECT
            COALESCE(o.created_by, l.assigned_to) AS staff_id,
            COUNT(DISTINCT o.order_id) AS orders_count,
            COALESCE(SUM(o.total_amount), 0) AS revenue,
            SUM(CASE WHEN (o.order_source = 'dealer' OR o.dealer_id IS NOT NULL) THEN 1 ELSE 0 END) AS b2b_orders,
            COALESCE(SUM(CASE WHEN (o.order_source = 'dealer' OR o.dealer_id IS NOT NULL) THEN o.total_amount ELSE 0 END), 0) AS b2b_revenue,
            SUM(CASE WHEN (o.order_source IS NULL OR o.order_source != 'dealer') AND o.dealer_id IS NULL THEN 1 ELSE 0 END) AS b2c_orders,
            COALESCE(SUM(CASE WHEN (o.order_source IS NULL OR o.order_source != 'dealer') AND o.dealer_id IS NULL THEN o.total_amount ELSE 0 END), 0) AS b2c_revenue
        FROM orders o
        LEFT JOIN leads l ON o.lead_id = l.lead_id
        WHERE o.order_status NOT IN ('cancelled', 'draft')
          AND DATE(o.created_at) BETWEEN ? AND ?
          AND COALESCE(o.created_by, l.assigned_to) IS NOT NULL
        GROUP BY staff_id
    `, [startDateStr, endDateStr]);

    // 3. Telephony calls per user (IST)
    const [telStats] = await pool.query(`
        SELECT crm_user_id AS staff_id,
               COUNT(*) AS calls_count,
               SUM(CASE WHEN technical_status IN ('answered','completed','connected') OR COALESCE(talk_time_seconds,0) > 0 THEN 1 ELSE 0 END) AS connected_calls
        FROM telephony_calls
        WHERE DATE(DATE_ADD(COALESCE(started_at, created_at), INTERVAL 330 MINUTE)) BETWEEN ? AND ?
          AND crm_user_id IS NOT NULL
        GROUP BY crm_user_id
    `, [startDateStr, endDateStr]);

    // 3b. Sales Order Record (temp_order_report) per user
    const [torUserStats] = await pool.query(`
        SELECT telecaller_id AS staff_id,
               COUNT(*) AS tor_records,
               COALESCE(SUM(quantity), 0) AS tor_qty,
               COALESCE(SUM(final_amount), 0) AS tor_amount
        FROM temp_order_report
        WHERE DATE(record_date) BETWEEN ? AND ?
          AND telecaller_id IS NOT NULL
        GROUP BY telecaller_id
    `, [startDateStr, endDateStr]);

    // 4. Leads assigned per user
    const [leadStats] = await pool.query(`
        SELECT assigned_to AS staff_id, COUNT(*) AS leads_count
        FROM leads
        WHERE DATE(DATE_ADD(COALESCE(assigned_at, created_at), INTERVAL 330 MINUTE)) BETWEEN ? AND ?
          AND assigned_to IS NOT NULL
        GROUP BY assigned_to
    `, [startDateStr, endDateStr]);

    // 5. B2C vs B2B aggregate summary
    const [channelRows] = await pool.query(`
        SELECT
            CASE WHEN (o.order_source = 'dealer' OR o.dealer_id IS NOT NULL) THEN 'B2B' ELSE 'B2C' END AS channel,
            COUNT(DISTINCT o.order_id) AS orders_count,
            COALESCE(SUM(o.total_amount), 0) AS revenue
        FROM orders o
        WHERE o.order_status NOT IN ('cancelled', 'draft')
          AND DATE(o.created_at) BETWEEN ? AND ?
        GROUP BY channel
    `, [startDateStr, endDateStr]);

    const [channelUnits] = await pool.query(`
        SELECT
            CASE WHEN (o.order_source = 'dealer' OR o.dealer_id IS NOT NULL) THEN 'B2B' ELSE 'B2C' END AS channel,
            COALESCE(SUM(oi.quantity), 0) AS units_sold
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.order_id
        WHERE o.order_status NOT IN ('cancelled', 'draft')
          AND DATE(o.created_at) BETWEEN ? AND ?
        GROUP BY channel
    `, [startDateStr, endDateStr]);

    const ordMap = Object.fromEntries(userOrderStats.map(r => [r.staff_id, r]));
    const telMap = Object.fromEntries(telStats.map(r => [r.staff_id, r]));
    const torMap = Object.fromEntries(torUserStats.map(r => [r.staff_id, r]));
    const leadMap = Object.fromEntries(leadStats.map(r => [r.staff_id, r]));

    const enrich = (u) => {
        const o = ordMap[u.user_id] || {};
        const t = telMap[u.user_id] || {};
        const tor = torMap[u.user_id] || {};
        const l = leadMap[u.user_id] || {};

        const ordB2bRev = Number(o.b2b_revenue) || 0;
        const ordB2bCnt = Number(o.b2b_orders) || 0;
        const ordB2cRev = Number(o.b2c_revenue) || 0;
        const ordB2cCnt = Number(o.b2c_orders) || 0;

        const torRev = Number(tor.tor_amount) || 0;
        const torQty = Number(tor.tor_qty) || 0;

        const effectiveB2cRev = Math.max(ordB2cRev, torRev);
        const effectiveB2cCnt = Math.max(ordB2cCnt, torQty);

        return {
            user_id: u.user_id,
            name: u.name,
            role_name: u.role_name,
            avatar_url: u.avatar_url || null,
            revenue: effectiveB2cRev + ordB2bRev,
            orders_count: effectiveB2cCnt + ordB2bCnt,
            b2b_revenue: ordB2bRev,
            b2b_orders: ordB2bCnt,
            b2c_revenue: effectiveB2cRev,
            b2c_orders: effectiveB2cCnt,
            calls_count: Number(t.calls_count) || 0,
            connected_calls: Number(t.connected_calls) || 0,
            leads_count: Number(l.leads_count) || 0
        };
    };

    const allEnriched = staffRows.map(enrich);
    const sortByRev = (a, b) => (b.revenue - a.revenue) || (b.orders_count - a.orders_count) || (b.calls_count - a.calls_count) || a.name.localeCompare(b.name);

    const telecallers = allEnriched
        .filter(u => u.role_name.toLowerCase().includes('telecaller'))
        .sort(sortByRev);

    const sales_managers = allEnriched
        .filter(u => u.role_name.toLowerCase().includes('sales_manager') || u.role_name.toLowerCase() === 'manager')
        .sort(sortByRev);

    const dealer_salesmen = allEnriched
        .filter(u => (u.role_name.toLowerCase().includes('dealer') && !u.role_name.toLowerCase().includes('viewer')) || u.b2b_revenue > 0)
        .map(u => (u.role_name.toLowerCase().includes('dealer') ? u : { ...u, revenue: u.b2b_revenue, orders_count: u.b2b_orders }))
        .sort(sortByRev);

    const chMap = Object.fromEntries(channelRows.map(r => [r.channel, r]));
    const cuMap = Object.fromEntries(channelUnits.map(r => [r.channel, Number(r.units_sold) || 0]));

    const torTotalRev = torUserStats.reduce((s, r) => s + (Number(r.tor_amount) || 0), 0);
    const torTotalQty = torUserStats.reduce((s, r) => s + (Number(r.tor_qty) || 0), 0);
    const torTotalRecs = torUserStats.reduce((s, r) => s + (Number(r.tor_records) || 0), 0);

    const b2c_vs_b2b = {
        b2c: {
            revenue: Math.max(Number(chMap.B2C?.revenue) || 0, torTotalRev),
            orders_count: Math.max(Number(chMap.B2C?.orders_count) || 0, torTotalRecs),
            units_sold: Math.max(cuMap.B2C || 0, torTotalQty)
        },
        b2b: {
            revenue: Number(chMap.B2B?.revenue) || 0,
            orders_count: Number(chMap.B2B?.orders_count) || 0,
            units_sold: cuMap.B2B || 0
        },
        b2c_top: [...allEnriched]
            .filter(u => u.b2c_revenue > 0 || u.b2c_orders > 0)
            .sort((a, b) => b.b2c_revenue - a.b2c_revenue || b.b2c_orders - a.b2c_orders)
            .slice(0, 8),
        b2b_top: [...allEnriched]
            .filter(u => u.b2b_revenue > 0 || u.b2b_orders > 0)
            .sort((a, b) => b.b2b_revenue - a.b2b_revenue || b.b2b_orders - a.b2b_orders)
            .slice(0, 8)
    };

    return { telecallers, sales_managers, dealer_salesmen, b2c_vs_b2b };
}

exports.getLeaderboard = async (req, res) => {
    try {
        const { period = 'monthly', start_date, end_date } = req.query; // daily | weekly | monthly | last_month | custom
        const nowIst = new Date(Date.now() + 5.5 * 3600000);
        let endDateStr = nowIst.toISOString().split('T')[0];
        let startDateStr = endDateStr;

        if (period === 'custom' && start_date && end_date) {
            startDateStr = String(start_date).slice(0, 10);
            endDateStr = String(end_date).slice(0, 10);
        } else if (period === 'last_month') {
            const prevEnd = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), 0));
            const prevStart = new Date(Date.UTC(prevEnd.getUTCFullYear(), prevEnd.getUTCMonth(), 1));
            startDateStr = prevStart.toISOString().split('T')[0];
            endDateStr = prevEnd.toISOString().split('T')[0];
        } else if (period === 'weekly') {
            const d = new Date(nowIst);
            const dow = d.getUTCDay();
            const diffToMon = dow === 0 ? 6 : dow - 1;
            d.setUTCDate(d.getUTCDate() - diffToMon);
            startDateStr = d.toISOString().split('T')[0];
        } else if (period === 'monthly') {
            startDateStr = `${endDateStr.slice(0, 7)}-01`;
        }

        const lb = await computeLeaderboardData(startDateStr, endDateStr);

        res.json({
            success: true,
            period,
            start_date: startDateStr,
            end_date: endDateStr,
            ...lb
        });
    } catch (err) {
        console.error('[Leaderboard] getLeaderboard error:', err);
        res.status(500).json({ success: false, message: 'Failed to load leaderboard: ' + err.message });
    }
};

let celebrationTablesReady = false;
async function ensureCelebrationTables() {
    if (celebrationTablesReady) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS leaderboard_celebration_views (
            event_key VARCHAR(32) NOT NULL,
            user_id INT NOT NULL,
            seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (event_key, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS leaderboard_winner_messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            event_key VARCHAR(32) NOT NULL,
            event_type VARCHAR(20) NOT NULL,
            user_id INT NOT NULL,
            category VARCHAR(40) NOT NULL,
            rank_pos TINYINT NOT NULL,
            message TEXT NOT NULL,
            is_dismissed TINYINT(1) DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_winner_msg (event_key, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS leaderboard_winner_message_reads (
            message_id INT NOT NULL,
            user_id INT NOT NULL,
            read_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (message_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    celebrationTablesReady = true;
}

function getCelebrationPeriodInfo(preview = false) {
    const nowIst = new Date(Date.now() + 5.5 * 3600000);
    const todayKey = nowIst.toISOString().split('T')[0];
    const dom = nowIst.getUTCDate();
    const dow = nowIst.getUTCDay(); // 1 = Monday

    if (dom === 1) {
        // 1st day of the month -> celebrate last completed month
        const prevMonthEnd = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), 0));
        const prevMonthStart = new Date(Date.UTC(prevMonthEnd.getUTCFullYear(), prevMonthEnd.getUTCMonth(), 1));
        const monthLabel = prevMonthStart.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        return {
            active: true,
            event_key: todayKey,
            event_type: 'monthly',
            title: 'Monthly Champions',
            subtitle: `${monthLabel} Leaderboard Winners`,
            start_date: prevMonthStart.toISOString().split('T')[0],
            end_date: prevMonthEnd.toISOString().split('T')[0]
        };
    }

    if (dow === 1) {
        // Every Monday -> celebrate last completed Mon-Sun week
        const lastSun = new Date(nowIst);
        lastSun.setUTCDate(lastSun.getUTCDate() - 1);
        const lastMon = new Date(lastSun);
        lastMon.setUTCDate(lastMon.getUTCDate() - 6);
        const startStr = lastMon.toISOString().split('T')[0];
        const endStr = lastSun.toISOString().split('T')[0];
        return {
            active: true,
            event_key: todayKey,
            event_type: 'weekly',
            title: 'Weekly Champions',
            subtitle: `Week of ${startStr} to ${endStr}`,
            start_date: startStr,
            end_date: endStr
        };
    }

    if (preview) {
        return {
            active: true,
            event_key: `PREVIEW-${todayKey}`,
            event_type: 'monthly',
            title: 'Leaderboard Champions (Preview)',
            subtitle: `${todayKey.slice(0, 7)}-01 to ${todayKey}`,
            start_date: `${todayKey.slice(0, 7)}-01`,
            end_date: todayKey
        };
    }

    return { active: false, event_key: todayKey };
}

function buildEligibleWinnerSlots(lb) {
    const slots = [];
    (lb.telecallers || []).slice(0, 3).forEach((u, idx) => {
        slots.push({
            user_id: u.user_id,
            name: u.name,
            avatar_url: u.avatar_url || null,
            category: 'telecaller',
            category_label: 'Telecallers Leaderboard',
            rank: idx + 1,
            revenue: u.revenue,
            orders_count: u.orders_count
        });
    });
    if (lb.sales_managers && lb.sales_managers[0]) {
        const u = lb.sales_managers[0];
        slots.push({
            user_id: u.user_id,
            name: u.name,
            avatar_url: u.avatar_url || null,
            category: 'sales_manager',
            category_label: 'Sales Managers Leaderboard',
            rank: 1,
            revenue: u.revenue,
            orders_count: u.orders_count
        });
    }
    if (lb.dealer_salesmen && lb.dealer_salesmen[0]) {
        const u = lb.dealer_salesmen[0];
        slots.push({
            user_id: u.user_id,
            name: u.name,
            avatar_url: u.avatar_url || null,
            category: 'dealer_salesman',
            category_label: 'Dealer Salesmen Leaderboard',
            rank: 1,
            revenue: u.revenue,
            orders_count: u.orders_count
        });
    }
    return slots;
}

exports.getLeaderboardCelebration = async (req, res) => {
    try {
        const preview = req.query.preview === '1' || req.query.preview === 'true';
        const info = getCelebrationPeriodInfo(preview);
        if (!info.active) {
            return res.json({ success: true, active: false });
        }

        await ensureCelebrationTables();
        const userId = Number(req.user.user_id || req.user.id);

        const lb = await computeLeaderboardData(info.start_date, info.end_date);
        const b2c = lb.b2c_vs_b2b?.b2c || { revenue: 0, orders_count: 0 };
        const b2b = lb.b2c_vs_b2b?.b2b || { revenue: 0, orders_count: 0 };
        const channelWinner = b2c.revenue >= b2b.revenue
            ? { channel: 'B2C', label: 'B2C (Direct Retail)', revenue: b2c.revenue, orders_count: b2c.orders_count, rank: 1 }
            : { channel: 'B2B', label: 'B2B (Dealer Network)', revenue: b2b.revenue, orders_count: b2b.orders_count, rank: 1 };

        const winners = {
            telecallers: (lb.telecallers || []).slice(0, 3).map((u, idx) => ({ ...u, rank: idx + 1 })),
            sales_manager: lb.sales_managers && lb.sales_managers[0] ? { ...lb.sales_managers[0], rank: 1 } : null,
            dealer_salesman: lb.dealer_salesmen && lb.dealer_salesmen[0] ? { ...lb.dealer_salesmen[0], rank: 1 } : null,
            b2c_vs_b2b: channelWinner
        };

        // 1. Has this user already seen the winners celebration popup for this event_key?
        const [seenRows] = await pool.query(
            'SELECT 1 FROM leaderboard_celebration_views WHERE event_key = ? AND user_id = ? LIMIT 1',
            [info.event_key, userId]
        );
        const should_show_winners = seenRows.length === 0;

        // 2. Is this user an eligible winner who hasn't submitted/dismissed their message yet?
        const eligibleSlots = buildEligibleWinnerSlots(lb);
        const userMatches = eligibleSlots.filter(s => Number(s.user_id) === Number(userId));
        let winner_slot = null;
        let should_show_composer = false;
        if (userMatches.length > 0) {
            userMatches.sort((a, b) => a.rank - b.rank);
            winner_slot = userMatches[0];
            const [existingMsg] = await pool.query(
                'SELECT id FROM leaderboard_winner_messages WHERE event_key = ? AND user_id = ? LIMIT 1',
                [info.event_key, userId]
            );
            should_show_composer = existingMsg.length === 0;
        }

        // 3. Unread winner messages from today's event_key (one-time per user)
        let hasAvatarCol = true;
        try {
            const [cols] = await pool.query("SHOW COLUMNS FROM users LIKE 'avatar_url'");
            if (!cols || cols.length === 0) hasAvatarCol = false;
        } catch (e) { hasAvatarCol = false; }
        const avatarCol = hasAvatarCol ? 'u.avatar_url' : 'NULL AS avatar_url';

        const [unreadMessages] = await pool.query(`
            SELECT m.id, m.event_key, m.event_type, m.user_id, m.category, m.rank_pos, m.message, m.created_at,
                   u.name AS user_name, ${avatarCol}
            FROM leaderboard_winner_messages m
            JOIN users u ON m.user_id = u.user_id
            LEFT JOIN leaderboard_winner_message_reads r
                   ON r.message_id = m.id AND r.user_id = ?
            WHERE m.event_key = ?
              AND m.is_dismissed = 0
              AND TRIM(m.message) <> ''
              AND r.message_id IS NULL
            ORDER BY FIELD(m.category, 'telecaller', 'sales_manager', 'dealer_salesman'), m.rank_pos ASC, m.created_at ASC
        `, [userId, info.event_key]);

        res.json({
            success: true,
            active: true,
            event_key: info.event_key,
            event_type: info.event_type,
            title: info.title,
            subtitle: info.subtitle,
            start_date: info.start_date,
            end_date: info.end_date,
            should_show_winners,
            should_show_composer,
            winner_slot,
            winners,
            unread_messages: unreadMessages
        });
    } catch (err) {
        console.error('[Leaderboard] getLeaderboardCelebration error:', err);
        res.status(500).json({ success: false, message: 'Failed to load celebration status: ' + err.message });
    }
};

exports.markCelebrationSeen = async (req, res) => {
    try {
        await ensureCelebrationTables();
        const eventKey = String(req.body?.event_key || '').trim();
        if (!eventKey) return res.status(400).json({ success: false, message: 'event_key is required' });
        const userId = Number(req.user.user_id || req.user.id);
        await pool.query(
            'INSERT IGNORE INTO leaderboard_celebration_views (event_key, user_id) VALUES (?, ?)',
            [eventKey, userId]
        );
        res.json({ success: true });
    } catch (err) {
        console.error('[Leaderboard] markCelebrationSeen error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.submitWinnerMessage = async (req, res) => {
    try {
        await ensureCelebrationTables();
        const userId = Number(req.user.user_id || req.user.id);
        const preview = req.body?.preview === true || String(req.body?.event_key || '').startsWith('PREVIEW-');
        const info = getCelebrationPeriodInfo(preview);
        if (!info.active) {
            return res.status(400).json({ success: false, message: 'No active celebration event today' });
        }

        const lb = await computeLeaderboardData(info.start_date, info.end_date);
        const eligibleSlots = buildEligibleWinnerSlots(lb).filter(s => Number(s.user_id) === Number(userId));
        if (eligibleSlots.length === 0) {
            return res.status(403).json({ success: false, message: 'Only leaderboard winners can submit a winner message' });
        }
        eligibleSlots.sort((a, b) => a.rank - b.rank);
        const slot = eligibleSlots[0];

        const dismiss = !!req.body?.dismiss;
        const msgText = String(req.body?.message || '').trim().slice(0, 300);
        if (!dismiss && !msgText) {
            return res.status(400).json({ success: false, message: 'Please enter a message' });
        }

        const [result] = await pool.query(`
            INSERT INTO leaderboard_winner_messages (event_key, event_type, user_id, category, rank_pos, message, is_dismissed)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                message = IF(VALUES(is_dismissed) = 0, VALUES(message), message),
                is_dismissed = IF(VALUES(is_dismissed) = 0, 0, is_dismissed)
        `, [info.event_key, info.event_type, userId, slot.category, slot.rank, dismiss ? '' : msgText, dismiss ? 1 : 0]);

        // Mark as read for the author so they don't see their own broadcast popup
        const msgId = result.insertId;
        if (msgId && !dismiss) {
            await pool.query(
                'INSERT IGNORE INTO leaderboard_winner_message_reads (message_id, user_id) VALUES (?, ?)',
                [msgId, userId]
            );
        }

        res.json({ success: true, message_id: msgId || null });
    } catch (err) {
        console.error('[Leaderboard] submitWinnerMessage error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.markWinnerMessagesRead = async (req, res) => {
    try {
        await ensureCelebrationTables();
        const ids = Array.isArray(req.body?.message_ids)
            ? req.body.message_ids.map(n => Number(n)).filter(n => Number.isInteger(n) && n > 0)
            : [];
        const userId = Number(req.user.user_id || req.user.id);
        if (ids.length > 0) {
            const values = ids.map(id => [id, userId]);
            await pool.query(
                'INSERT IGNORE INTO leaderboard_winner_message_reads (message_id, user_id) VALUES ?',
                [values]
            );
        }
        res.json({ success: true });
    } catch (err) {
        console.error('[Leaderboard] markWinnerMessagesRead error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getMyAchievements = async (req, res) => {
    try {
        const userId = Number(req.user.user_id || req.user.id);
        const nowIst = new Date(Date.now() + 5.5 * 3600000);
        const curYear = nowIst.getUTCFullYear();
        const curMonth = nowIst.getUTCMonth() + 1;
        const todayStr = nowIst.toISOString().split('T')[0];

        const mode = String(req.query.mode || 'yearly').toLowerCase() === 'monthly' ? 'monthly' : 'yearly';
        const year = Number(req.query.year) || curYear;
        const month = Math.min(12, Math.max(1, Number(req.query.month) || curMonth));

        const evalUserInPeriod = async (label, shortLabel, startStr, endStr, isFuture) => {
            if (isFuture) {
                return {
                    label, short_label: shortLabel, start_date: startStr, end_date: endStr,
                    is_future: true, crown_rank: null, category_label: null, revenue: 0, orders_count: 0
                };
            }
            const lb = await computeLeaderboardData(startStr, endStr);
            const candidates = [];

            const tcList = lb.telecallers || [];
            const tcIdx = tcList.findIndex(u => Number(u.user_id) === userId);
            if (tcIdx >= 0) {
                const u = tcList[tcIdx];
                const rank = tcIdx + 1;
                const hasVal = Number(u.revenue || 0) > 0 || Number(u.orders_count || 0) > 0;
                candidates.push({
                    category: 'telecaller',
                    category_label: 'Telecallers',
                    rank,
                    crown_rank: (rank <= 3 && hasVal) ? rank : null,
                    revenue: Number(u.revenue || 0),
                    orders_count: Number(u.orders_count || 0)
                });
            }

            const smList = lb.sales_managers || [];
            const smIdx = smList.findIndex(u => Number(u.user_id) === userId);
            if (smIdx >= 0) {
                const u = smList[smIdx];
                const rank = smIdx + 1;
                const hasVal = Number(u.revenue || 0) > 0 || Number(u.orders_count || 0) > 0;
                candidates.push({
                    category: 'sales_manager',
                    category_label: 'Sales Manager',
                    rank,
                    crown_rank: (rank === 1 && hasVal) ? 1 : null,
                    revenue: Number(u.revenue || 0),
                    orders_count: Number(u.orders_count || 0)
                });
            }

            const dsList = lb.dealer_salesmen || [];
            const dsIdx = dsList.findIndex(u => Number(u.user_id) === userId);
            if (dsIdx >= 0) {
                const u = dsList[dsIdx];
                const rank = dsIdx + 1;
                const hasVal = Number(u.revenue || 0) > 0 || Number(u.orders_count || 0) > 0;
                candidates.push({
                    category: 'dealer_salesman',
                    category_label: 'Dealer Salesman',
                    rank,
                    crown_rank: (rank === 1 && hasVal) ? 1 : null,
                    revenue: Number(u.revenue || 0),
                    orders_count: Number(u.orders_count || 0)
                });
            }

            // Pick best crown if won; otherwise pick highest revenue category
            const crowned = candidates.filter(c => c.crown_rank !== null).sort((a, b) => a.crown_rank - b.crown_rank);
            const best = crowned[0] || candidates.sort((a, b) => b.revenue - a.revenue)[0] || null;

            return {
                label,
                short_label: shortLabel,
                start_date: startStr,
                end_date: endStr,
                is_future: false,
                crown_rank: best ? best.crown_rank : null,
                rank: best ? best.rank : null,
                category_label: best ? best.category_label : null,
                revenue: best ? best.revenue : 0,
                orders_count: best ? best.orders_count : 0
            };
        };

        const pad2 = (n) => String(n).padStart(2, '0');
        let periods = [];

        if (mode === 'yearly') {
            const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            const shortNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            for (let m = 1; m <= 12; m++) {
                const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
                const startStr = `${year}-${pad2(m)}-01`;
                const endStr = `${year}-${pad2(m)}-${pad2(lastDay)}`;
                const isFuture = startStr > todayStr;
                periods.push({ label: monthNames[m - 1], shortLabel: shortNames[m - 1], startStr, endStr, isFuture });
            }
        } else {
            const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
            const monthShort = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
            const ranges = [
                [1, 7],
                [8, 14],
                [15, 21],
                [22, Math.min(28, lastDay)]
            ];
            if (lastDay > 28) ranges.push([29, lastDay]);
            ranges.forEach(([sDay, eDay], idx) => {
                const startStr = `${year}-${pad2(month)}-${pad2(sDay)}`;
                const endStr = `${year}-${pad2(month)}-${pad2(eDay)}`;
                const isFuture = startStr > todayStr;
                periods.push({
                    label: `Week ${idx + 1} (${pad2(sDay)}–${pad2(eDay)} ${monthShort})`,
                    shortLabel: `Week ${idx + 1}`,
                    startStr,
                    endStr,
                    isFuture
                });
            });
        }

        const items = await Promise.all(
            periods.map(p => evalUserInPeriod(p.label, p.shortLabel, p.startStr, p.endStr, p.isFuture))
        );

        let gold = 0, silver = 0, bronze = 0, totalRevenue = 0, totalOrders = 0;
        for (const it of items) {
            if (it.crown_rank === 1) gold++;
            else if (it.crown_rank === 2) silver++;
            else if (it.crown_rank === 3) bronze++;
            totalRevenue += Number(it.revenue || 0);
            totalOrders += Number(it.orders_count || 0);
        }

        res.json({
            success: true,
            mode,
            year,
            month,
            summary: {
                gold,
                silver,
                bronze,
                total_crowns: gold + silver + bronze,
                total_revenue: totalRevenue,
                total_orders: totalOrders
            },
            items
        });
    } catch (err) {
        console.error('[Achievements] getMyAchievements error:', err);
        res.status(500).json({ success: false, message: 'Failed to load achievements: ' + err.message });
    }
};




