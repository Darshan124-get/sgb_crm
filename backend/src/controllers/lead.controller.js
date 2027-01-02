const pool = require('../config/db');
const validationUtils = require('../utils/validation.utils');

exports.getLeads = async (req, res) => {
    const { status, language, assigned_to, is_today, is_unassigned, source, search, page, limit, module: moduleName, dealer_only, time_slot } = req.query;
    const userRole = (req.user && req.user.role) ? req.user.role.toLowerCase() : 'executive';
    const userId = req.user ? req.user.id : null;
    const isExecutiveView = (userRole.includes('executive') || userRole === 'viewer' || userRole === 'sales') && !userRole.includes('whatsapp');

    const isDealerModule = moduleName === 'dealer' || dealer_only === 'true';

    try {
        let query = isDealerModule ? `
            SELECT l.*, u.name as assigned_to_name, r.name as assigned_role_name,
                   u_by.name as assigned_by_name
            FROM leads l 
            LEFT JOIN users u ON l.assigned_to = u.user_id 
            LEFT JOIN roles r ON u.role_id = r.role_id
            LEFT JOIN users u_by ON l.assigned_by = u_by.user_id
            WHERE 1=1
        ` : `
            SELECT l.*, u.name as assigned_to_name, r.name as assigned_role_name,
                   u_by.name as assigned_by_name,
                   (SELECT c.campaign_id FROM campaigns c 
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) 
                    ORDER BY (c.status = 'active') DESC, c.id DESC LIMIT 1) as campaign_id_code,
                   (SELECT COALESCE(NULLIF(TRIM(c.meta_campaign_name), ''), c.campaign_id) FROM campaigns c 
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) 
                    ORDER BY (c.status = 'active') DESC, c.id DESC LIMIT 1) as campaign_name,
                   (SELECT c.product_name FROM campaigns c 
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) 
                    ORDER BY (c.status = 'active') DESC, c.id DESC LIMIT 1) as campaign_product_name,
                   (SELECT cs.variables FROM chatbot_sessions cs WHERE cs.lead_id = l.lead_id OR cs.phone COLLATE utf8mb4_unicode_ci = l.phone_number COLLATE utf8mb4_unicode_ci ORDER BY cs.session_id DESC LIMIT 1) as bot_variables
            FROM leads l 
            LEFT JOIN users u ON l.assigned_to = u.user_id 
            LEFT JOIN roles r ON u.role_id = r.role_id
            LEFT JOIN users u_by ON l.assigned_by = u_by.user_id
            WHERE 1=1
        `;
        let params = [];

        // 🎯 Dealer Module Filtering: Strictly display B2B Dealer Leads (WhatsApp transfer to Dealer Manager OR CRM Order Conversion Wizard)
        if (isDealerModule) {
            query += ` AND (
                LOWER(l.status) IN ('dealer', 'dealer_lead', 'dealer_converted')
                OR l.lead_id IN (
                    SELECT DISTINCT lead_id 
                    FROM lead_notes 
                    WHERE note LIKE '%Dealer Manager%' OR note LIKE '%transferred%Dealer%'
                )
                OR LOWER(COALESCE(r.name, '')) IN ('dealer_manager', 'dealer manager', 'dealer_executive', 'dealer_head')
            )`;
        }

        // 🛡️ SECURITY: Role-Based Data Isolation
        if (isExecutiveView) {
            query += ' AND l.assigned_to = ?';
            params.push(userId);
        } else {
            // Admin or other roles can filter by assigned_to
            if (assigned_to) {
                query += ' AND l.assigned_to = ?';
                params.push(assigned_to);
            } else if (is_unassigned === 'true') {
                query += ' AND l.assigned_to IS NULL';
            }
        }

        if (status) {
            if (status.includes(',')) {
                const statusList = status.split(',');
                const placeholders = statusList.map(() => '?').join(',');
                query += ` AND l.status IN (${placeholders})`;
                params.push(...statusList);
            } else if (status === 'new') {
                if (is_unassigned === 'true' || (!isExecutiveView && !assigned_to)) {
                    query += " AND (l.status IN ('new', 'assigned') OR l.status IS NULL OR l.status = '') AND l.assigned_to IS NULL";
                } else {
                    query += " AND (l.status IN ('new', 'assigned') OR l.status IS NULL OR l.status = '')";
                }
            } else if (status === 'assigned') {
                query += " AND (l.status = 'assigned' OR (l.assigned_to IS NOT NULL AND (l.status = 'new' OR l.status IS NULL OR l.status = '')))";
            } else {
                query += ' AND l.status = ?';
                params.push(status);
            }
        }

        if (req.query.score) {
            query += ' AND l.score = ?';
            params.push(req.query.score);
        }

        if (language) {
            query += ' AND l.language = ?';
            params.push(language);
        }

        if (source) {
            query += ' AND l.source = ?';
            params.push(source);
        }

        if (req.query.campaign_id && req.query.campaign_id !== 'all') {
            if (req.query.campaign_id === 'direct_whatsapp') {
                query += ` AND l.source = 'whatsapp' AND NOT EXISTS (
                    SELECT 1 FROM campaigns c
                    WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', ''))
                )`;
            } else if (req.query.campaign_id === 'all_active') {
                query += ` AND EXISTS (
                    SELECT 1 FROM campaigns c
                    WHERE LOWER(c.status) = 'active'
                      AND TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', ''))
                )`;
            } else if (req.query.campaign_id === 'all_inactive') {
                query += ` AND EXISTS (
                    SELECT 1 FROM campaigns c
                    WHERE LOWER(c.status) != 'active'
                      AND TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', ''))
                )`;
            } else {
                const [[campaign]] = await pool.query('SELECT id, tag_line FROM campaigns WHERE id = ? OR campaign_id = ?', [req.query.campaign_id, req.query.campaign_id]);
                if (campaign) {
                    query += ` AND (
                        TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(?, '\\n', ''), '\\r', ''))
                        OR l.lead_id IN (SELECT lead_id FROM lead_campaign_clicks WHERE campaign_id = ?)
                    )`;
                    params.push(campaign.tag_line, campaign.id);
                }
            }
        }

        if (time_slot && time_slot !== 'all') {
            if (time_slot === 'unspecified' || time_slot === 'none' || time_slot === 'anytime') {
                query += ' AND (l.preferred_time_slot IS NULL OR l.preferred_time_slot = "")';
            } else {
                query += ' AND l.preferred_time_slot = ?';
                params.push(time_slot);
            }
        }

        if (search) {
            query += ' AND (l.customer_name LIKE ? OR l.phone_number LIKE ? OR l.first_message LIKE ?)';
            const escapedSearch = search.replace(/[%_]/g, '\\$&');
            const searchVal = `%${escapedSearch}%`;
            params.push(searchVal, searchVal, searchVal);
        }

        if (req.query.date) {
            if (req.query.date.includes(' to ')) {
                const [start, end] = req.query.date.split(' to ');
                query += ' AND DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) >= ? AND DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) <= ?';
                params.push(start, end);
            } else {
                query += ' AND DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = ?';
                params.push(req.query.date);
            }
        } else if (is_today === 'true') {
            query += ' AND DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE))';
        }

        if (req.query.is_open === 'true') {
            query += " AND (l.status IS NULL OR l.status NOT IN ('converted', 'lost', 'not_interested', 'interested', 'followup'))";
        }

        // Count total matching leads (for pagination metadata)
        const countQuery = 'SELECT COUNT(*) as total ' + query.substring(query.indexOf('FROM leads l'));
        const [countResult] = await pool.query(countQuery, params);
        const totalLeads = countResult[0].total;

        // Apply Order
        query += isDealerModule 
            ? ' ORDER BY l.lead_id DESC' 
            : ' ORDER BY COALESCE(l.updated_at, l.created_at) DESC, l.lead_id DESC';

        const reqPriority = (req.query.priority || '').toLowerCase();

        // Check if client requested full export or non-paginated access
        if (limit === 'all') {
            const [rows] = await pool.query(query, params);
            rows.forEach(l => {
                if (l.bot_variables) {
                    try {
                        const v = typeof l.bot_variables === 'string' ? JSON.parse(l.bot_variables) : l.bot_variables;
                        const validKeys = Object.keys(v).filter(k => !k.startsWith('_') && k !== 'first_message');
                        l.bot_answered = validKeys.length;
                        l.bot_total = 5;
                    } catch(e) { l.bot_answered = 0; l.bot_total = 5; }
                } else { l.bot_answered = 0; l.bot_total = 5; }

                if (l.bot_answered >= 4) l.bot_priority = 'high';
                else if (l.bot_answered >= 2) l.bot_priority = 'medium';
                else if (l.bot_answered >= 1) l.bot_priority = 'low';
                else l.bot_priority = 'none';
            });

            let finalRows = rows;
            if (reqPriority && reqPriority !== 'all') {
                finalRows = rows.filter(l => l.bot_priority === reqPriority);
            }

            return res.json({
                leads: finalRows || [],
                totalLeads: finalRows.length,
                totalPages: 1,
                currentPage: 1,
                limit: 'all'
            });
        }

        const pageNum = parseInt(page) || 1;
        const limitNum = parseInt(limit) || 100;
        const offset = (pageNum - 1) * limitNum;

        // Concatenate limit and offset directly to avoid mysql2 query parsing quirks with LIMIT params
        query += ` LIMIT ${parseInt(limitNum)} OFFSET ${parseInt(offset)}`;

        const [rows] = await pool.query(query, params);
        rows.forEach(l => {
            if (l.bot_variables) {
                try {
                    const v = typeof l.bot_variables === 'string' ? JSON.parse(l.bot_variables) : l.bot_variables;
                    const validKeys = Object.keys(v).filter(k => !k.startsWith('_') && k !== 'first_message');
                    l.bot_answered = validKeys.length;
                    l.bot_total = 5;
                } catch(e) { l.bot_answered = 0; l.bot_total = 5; }
            } else { l.bot_answered = 0; l.bot_total = 5; }

            if (l.bot_answered >= 4) l.bot_priority = 'high';
            else if (l.bot_answered >= 2) l.bot_priority = 'medium';
            else if (l.bot_answered >= 1) l.bot_priority = 'low';
            else l.bot_priority = 'none';
        });

        let finalRows = rows;
        if (reqPriority && reqPriority !== 'all') {
            finalRows = rows.filter(l => l.bot_priority === reqPriority);
        }

        if (finalRows.length > 0) {
            try {
                const leadIds = finalRows.map(l => l.lead_id);
                const [clickRows] = await pool.query(
                    `SELECT id, lead_id, campaign_id, campaign_code, source_type, ad_source_id, ctwa_clid, ad_headline, clicked_at
                     FROM lead_campaign_clicks
                     WHERE lead_id IN (?)
                     ORDER BY clicked_at DESC, id DESC`,
                    [leadIds]
                );
                const clicksMap = new Map();
                clickRows.forEach(c => {
                    if (!clicksMap.has(c.lead_id)) clicksMap.set(c.lead_id, []);
                    clicksMap.get(c.lead_id).push(c);
                });
                finalRows.forEach(l => {
                    const list = clicksMap.get(l.lead_id) || [];
                    l.campaign_clicks = list;
                    l.campaign_clicks_count = list.length;
                });
            } catch (clickErr) {
                console.warn('lead_campaign_clicks batch fetch skipped:', clickErr.message);
            }
        }

        let counts = {};
        if (pageNum === 1) {
            try {
                let statsWhere = 'WHERE 1=1';
                let statsParams = [];
                if (isExecutiveView) {
                    statsWhere += ' AND assigned_to = ?';
                    statsParams.push(userId);
                } else if (assigned_to) {
                    statsWhere += ' AND assigned_to = ?';
                    statsParams.push(assigned_to);
                } else if (is_unassigned === 'true') {
                    statsWhere += ' AND assigned_to IS NULL';
                }
                if (search) {
                    statsWhere += ' AND (customer_name LIKE ? OR phone_number LIKE ? OR first_message LIKE ?)';
                    const escapedSearch = search.replace(/[%_]/g, '\\$&');
                    const searchVal = `%${escapedSearch}%`;
                    statsParams.push(searchVal, searchVal, searchVal);
                }
                const newCaseCondition = isExecutiveView 
                    ? "(status IN ('new', 'assigned') OR status IS NULL OR status = '')" 
                    : "(status IN ('new', 'assigned') OR status IS NULL OR status = '') AND assigned_to IS NULL";

                const [statsRows] = await pool.query(`
                    SELECT 
                        COUNT(*) as all_count,
                        COUNT(CASE WHEN DATE(DATE_ADD(created_at, INTERVAL 330 MINUTE)) = DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE)) THEN 1 END) as today_count,
                        COUNT(CASE WHEN score = 'hot' AND status = 'interested' THEN 1 END) as hot_count,
                        COUNT(CASE WHEN status = 'followup' THEN 1 END) as followup_count,
                        COUNT(CASE WHEN status IN ('lost', 'not_interested') THEN 1 END) as lost_count,
                        COUNT(CASE WHEN (status IS NULL OR status NOT IN ('converted', 'lost', 'not_interested', 'interested', 'followup')) THEN 1 END) as open_count,
                        COUNT(CASE WHEN ${newCaseCondition} THEN 1 END) as new_count,
                        COUNT(CASE WHEN status = 'converted' THEN 1 END) as converted_count,
                        COUNT(CASE WHEN status = 'callback' THEN 1 END) as callback_count
                    FROM leads
                    ${statsWhere}
                `, statsParams);

                const s = statsRows[0] || {};
                counts = {
                    all: s.all_count || 0,
                    today: s.today_count || 0,
                    hot: s.hot_count || 0,
                    followup: s.followup_count || 0,
                    lost: s.lost_count || 0,
                    open: s.open_count || 0,
                    new: s.new_count || 0,
                    converted: s.converted_count || 0,
                    callback: s.callback_count || 0
                };
            } catch (statsErr) {
                console.error('getLeads counts error:', statsErr.message);
            }
        }

        const effectiveTotal = (reqPriority && reqPriority !== 'all') ? finalRows.length : totalLeads;

        let campaignClickSummary = null;
        if (req.query.date || is_today === 'true') {
            try {
                let clickWhere = '1=1';
                const clickParams = [];
                if (req.query.date) {
                    if (req.query.date.includes(' to ')) {
                        const [start, end] = req.query.date.split(' to ');
                        clickWhere += ' AND DATE(DATE_ADD(lcc.clicked_at, INTERVAL 330 MINUTE)) >= ? AND DATE(DATE_ADD(lcc.clicked_at, INTERVAL 330 MINUTE)) <= ?';
                        clickParams.push(start, end);
                    } else {
                        clickWhere += ' AND DATE(DATE_ADD(lcc.clicked_at, INTERVAL 330 MINUTE)) = ?';
                        clickParams.push(req.query.date);
                    }
                } else {
                    clickWhere += ' AND DATE(DATE_ADD(lcc.clicked_at, INTERVAL 330 MINUTE)) = DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE))';
                }

                let repeatCondition = '';
                if (req.query.date) {
                    if (req.query.date.includes(' to ')) {
                        const [start, end] = req.query.date.split(' to ');
                        repeatCondition = '(DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) < ? OR DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) > ?)';
                        clickParams.unshift(start, end);
                    } else {
                        repeatCondition = 'DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) <> ?';
                        clickParams.unshift(req.query.date);
                    }
                } else {
                    repeatCondition = 'DATE(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) <> DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE))';
                }

                if (isExecutiveView) {
                    clickWhere += ' AND l.assigned_to = ?';
                    clickParams.push(userId);
                } else if (assigned_to) {
                    clickWhere += ' AND l.assigned_to = ?';
                    clickParams.push(assigned_to);
                }

                const [[clickStats]] = await pool.query(
                    `SELECT
                        COUNT(*) AS total_campaign_clicks,
                        COUNT(CASE WHEN ${repeatCondition} THEN 1 END) AS repeat_campaign_clicks
                     FROM lead_campaign_clicks lcc
                     JOIN leads l ON lcc.lead_id = l.lead_id
                     WHERE ${clickWhere}`,
                    clickParams
                );
                campaignClickSummary = {
                    totalCampaignClicks: clickStats?.total_campaign_clicks || 0,
                    repeatCampaignClicks: clickStats?.repeat_campaign_clicks || 0
                };
            } catch (csErr) {
                console.warn('campaignClickSummary skipped:', csErr.message);
            }
        }

        res.json({
            leads: finalRows || [],
            totalLeads: effectiveTotal,
            totalPages: Math.ceil(effectiveTotal / limitNum) || 1,
            currentPage: pageNum,
            limit: limitNum,
            counts,
            campaignClickSummary
        });
    } catch (err) {
        console.error('getLeads Error:', err);
        res.status(500).json({ message: 'Database error: ' + err.message });
    }
};

exports.getLeadById = async (req, res) => {
    const userRole = (req.user && req.user.role) ? req.user.role.toLowerCase() : 'executive';
    const userId = req.user ? req.user.id : null;

    try {
        const [rows] = await pool.query(
            `SELECT l.*, u.name as assigned_to_name, u_by.name as assigned_by_name,
                    (SELECT c.campaign_id FROM campaigns c 
                     WHERE TRIM(REPLACE(REPLACE(c.tag_line, '\n', ''), '\r', '')) = TRIM(REPLACE(REPLACE(l.first_message, '\n', ''), '\r', '')) 
                     LIMIT 1) as campaign_name
             FROM leads l
             LEFT JOIN users u ON l.assigned_to = u.user_id
             LEFT JOIN users u_by ON l.assigned_by = u_by.user_id
             WHERE l.lead_id = ?`,
            [req.params.id]
        );
        if (rows.length === 0) return res.status(404).json({ message: 'Lead not found' });

        const lead = rows[0];

        // 🛡️ SECURITY: Prevent Executive/Viewer from viewing leads not assigned to them
        if ((userRole === 'executive' || userRole === 'viewer') && lead.assigned_to !== userId) {
            return res.status(403).json({ message: 'Access denied: Lead not assigned to you' });
        }

        // 📊 FETCH RELATED DATA
        const [interests] = await pool.query('SELECT * FROM lead_interest WHERE lead_id = ?', [req.params.id]);
        lead.interests = interests;

        const [followups] = await pool.query(
            'SELECT * FROM lead_followups WHERE lead_id = ? AND status = "pending" ORDER BY followup_date ASC LIMIT 1',
            [req.params.id]
        );
        lead.next_followup = followups[0] || null;

        // Fetch ALL orders for this customer (via lead_id or normalized phone) for history
        const cleanLeadPhone = (lead.phone_number || '').replace(/\D/g, '').slice(-10);
        const [allOrders] = await pool.query(
            `SELECT o.*, 
                (SELECT GROUP_CONCAT(CONCAT(p.name, " (x", oi.quantity, ")") SEPARATOR ", ") 
                 FROM order_items oi 
                 JOIN products p ON oi.product_id = p.product_id 
                 WHERE oi.order_id = o.order_id) as items_summary,
                COALESCE((SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id = o.order_id), 1) as total_units
             FROM orders o 
             WHERE o.lead_id = ? 
                OR o.phone = ? 
                OR (o.phone IS NOT NULL AND ? != '' AND RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(o.phone, ' ', ''), '-', ''), '+', ''), '(', ''), 10) = ?)
             ORDER BY o.created_at DESC`,
            [lead.lead_id, lead.phone_number, cleanLeadPhone, cleanLeadPhone]
        );
        lead.order = allOrders[0] || null; // Most recent for top summary
        lead.order_history = allOrders; // Full list for history section

        // Fetch payment proofs from lead_advances (by lead_id or matching 10-digit phone)
        const [proofRows] = await pool.query(
            `SELECT la.advance_id, la.amount, la.payment_mode, la.utr_number, la.screenshot_url, la.status, la.created_at
             FROM lead_advances la
             LEFT JOIN leads l ON la.lead_id = l.lead_id
             WHERE la.lead_id = ?
                OR (l.phone_number IS NOT NULL AND ? != '' AND RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(l.phone_number, ' ', ''), '-', ''), '+', ''), '(', ''), 10) = ?)
             ORDER BY la.created_at DESC`,
            [lead.lead_id, cleanLeadPhone, cleanLeadPhone]
        ).catch(() => [[]]);
        lead.payment_proofs = proofRows || [];

        // Fetch recent feedback / notes (prefer real user notes over automated system status updates)
        const [feedbackRows] = await pool.query(
            'SELECT note FROM lead_notes WHERE lead_id = ? AND note NOT LIKE "%attempt%" AND note NOT LIKE "Lead created%" AND note NOT LIKE "Lead details updated%" ORDER BY created_at DESC LIMIT 1',
            [req.params.id]
        );
        const [allNotesRows] = await pool.query(
            'SELECT n.*, u.name as author_name FROM lead_notes n LEFT JOIN users u ON n.user_id = u.user_id WHERE n.lead_id = ? ORDER BY n.created_at DESC',
            [req.params.id]
        );
        lead.notes_history = allNotesRows;
        lead.feedback = feedbackRows[0] ? feedbackRows[0].note : (allNotesRows[0] ? allNotesRows[0].note : null);

        // Count call attempts
        const [attemptRows] = await pool.query(
            'SELECT COUNT(*) as count FROM lead_notes WHERE lead_id = ? AND note LIKE "%attempt%"',
            [req.params.id]
        );
        lead.call_attempts = attemptRows[0].count;

        // 🤖 CHATBOT SUMMARY & STEP PROGRESSION
        const phoneTen = (lead.phone_number || '').replace(/\D/g, '').slice(-10);
        const [sessionRows] = await pool.query(
            `SELECT cs.*, cf.name as flow_name 
             FROM chatbot_sessions cs
             JOIN chatbot_flows cf ON cs.flow_id = cf.flow_id
             WHERE cs.lead_id = ? OR cs.phone = ? OR cs.phone LIKE ?
             ORDER BY cs.session_id DESC LIMIT 20`,
            [lead.lead_id, lead.phone_number, `%${phoneTen}`]
        );

        if (sessionRows.length > 0) {
            const isAnswerKey = (k) => ![
                'first_message', 'is_campaign', '_retry_count', 'flow_id', 'version_id',
                'payment_verification_status', 'payment_rejected_at', 'payment_rejected_reason',
                'payment_rejected_by', 'needs_payment_verification', 'payment_verified_at', 'payment_verified_by', 'payment_verified_notes'
            ].includes(k);

            const countAnswers = (s) => {
                try {
                    const v = typeof s.variables === 'string' ? JSON.parse(s.variables) : (s.variables || {});
                    return Object.keys(v).filter(isAnswerKey).length;
                } catch(e) { return 0; }
            };

            let session = sessionRows[0];
            const maxSession = sessionRows.reduce((prev, curr) => countAnswers(curr) > countAnswers(prev) ? curr : prev, sessionRows[0]);
            if (countAnswers(maxSession) > countAnswers(session)) {
                session = maxSession;
            }

            let vars = {};
            try {
                vars = typeof session.variables === 'string' ? JSON.parse(session.variables) : (session.variables || {});
            } catch (e) {
                vars = {};
            }

            // Query flow nodes to discover steps
            const [nodes] = await pool.query(
                `SELECT node_key, node_type, name, config 
                 FROM chatbot_nodes 
                 WHERE version_id = ? 
                 ORDER BY id ASC`,
                [session.version_id]
            );

            const questionNodes = nodes.filter(n => ['question', 'buttons', 'list', 'contact_time', 'text_input', 'number_input', 'form', 'wait_for_media'].includes(n.node_type));

            let steps = [];
            let answeredCount = 0;

            if (questionNodes.length > 0) {
                questionNodes.forEach((node, idx) => {
                    let cfg = {};
                    try {
                        cfg = typeof node.config === 'string' ? JSON.parse(node.config) : (node.config || {});
                    } catch (e) {}

                    const saveKey = cfg.saveResponseTo || cfg.saveTo;
                    const qText = cfg.question || cfg.title || node.name || `Question ${idx + 1}`;
                    let cleanTitle = qText.replace(/^Q:\s*/i, '').split('\n')[0];
                    if (cleanTitle.length > 40) cleanTitle = cleanTitle.substring(0, 37) + '...';

                    let answerVal = null;
                    if (saveKey && vars[saveKey] !== undefined && vars[saveKey] !== null) {
                        answerVal = vars[saveKey];
                    } else if (node.node_type === 'form') {
                        if (vars.delivery_address) {
                            answerVal = `${vars.delivery_address}${vars.pincode ? ' (PIN: ' + vars.pincode + ')' : ''}`;
                        } else if (vars.address) {
                            answerVal = `${vars.address}${vars.pincode ? ' (PIN: ' + vars.pincode + ')' : ''}`;
                        }
                    } else if (node.node_type === 'wait_for_media') {
                        if (vars.payment_screenshot_url) {
                            answerVal = 'Payment Screenshot Received';
                        }
                    }

                    const isAnswered = answerVal !== null && answerVal !== undefined && String(answerVal).trim() !== '';
                    if (isAnswered) answeredCount++;

                    steps.push({
                        step_number: idx + 1,
                        node_key: node.node_key,
                        title: cleanTitle,
                        save_key: saveKey,
                        answered: isAnswered,
                        answer_value: isAnswered ? String(answerVal) : null
                    });
                });
            }

            const totalQuestions = steps.length > 0 ? steps.length : 5;
            if (steps.length === 0) {
                const stdSteps = [
                    { title: 'Product Requirement', key: 'product_interest', val: vars.product_interest || vars.product },
                    { title: 'Land & Acreage', key: 'land_acres', val: vars.land_acres },
                    { title: 'Brush Cutter / Attachment', key: 'brush_cutter_type', val: vars.brush_cutter_type },
                    { title: 'Preferred Time Slot', key: 'preferred_contact_time', val: vars.preferred_contact_time },
                    { title: 'Customer Name & Location', key: 'name_place', val: vars.name_place }
                ];
                steps = stdSteps.map((s, i) => {
                    const hasVal = s.val !== undefined && s.val !== null && String(s.val).trim() !== '';
                    if (hasVal) answeredCount++;
                    return {
                        step_number: i + 1,
                        title: s.title,
                        save_key: s.key,
                        answered: hasVal,
                        answer_value: hasVal ? String(s.val) : null
                    };
                });
            }

            const completionPct = Math.round((answeredCount / totalQuestions) * 100);

            let priorityLevel = 'incomplete';
            let priorityLabel = `Incomplete (${answeredCount}/${totalQuestions})`;
            let priorityBadgeClass = 'badge-red';

            if (answeredCount >= 4 || completionPct >= 80) {
                priorityLevel = 'qualified';
                priorityLabel = `Qualified (${answeredCount}/${totalQuestions})`;
                priorityBadgeClass = 'badge-green';
            } else if (answeredCount >= 2 || completionPct >= 40) {
                priorityLevel = 'medium';
                priorityLabel = `Medium (${answeredCount}/${totalQuestions})`;
                priorityBadgeClass = 'badge-amber';
            }

            lead.chatbot_summary = {
                session_id: session.session_id,
                flow_id: session.flow_id,
                flow_name: session.flow_name,
                status: session.status,
                started_at: session.started_at,
                completed_at: session.completed_at,
                total_questions: totalQuestions,
                answered_questions: answeredCount,
                completion_percentage: completionPct,
                priority_level: priorityLevel,
                priority_label: priorityLabel,
                priority_badge_class: priorityBadgeClass,
                variables: vars,
                steps: steps
            };
        } else {
            lead.chatbot_summary = null;
        }

        // 🛡️ BLADE PROTECTOR DELIVERY DETAILS DISCOVERY
        let bladeDelivery = null;

        // Check if any session is linked to Flow 43 or Blade Protector
        const bladeSession = sessionRows.find(s => 
            s.flow_id === 43 || 
            (s.flow_name && s.flow_name.toLowerCase().includes('blade protector'))
        );

        // Find session with delivery address (either Blade Protector or general)
        const sessionWithAddress = sessionRows.find(s => {
            let v = {};
            try { v = typeof s.variables === 'string' ? JSON.parse(s.variables) : (s.variables || {}); } catch(e){}
            return (v.delivery_address && String(v.delivery_address).trim() !== '') || 
                   (v.address && String(v.address).trim() !== '');
        });

        const deliverySession = sessionWithAddress || bladeSession || (sessionRows.length > 0 ? sessionRows[0] : null);
        let deliveryVars = {};
        if (deliverySession) {
            try {
                deliveryVars = typeof deliverySession.variables === 'string' ? JSON.parse(deliverySession.variables) : (deliverySession.variables || {});
            } catch(e) {
                deliveryVars = {};
            }
        }

        const bladeOrder = (lead.order_history || []).find(o => 
            (o.items_summary && o.items_summary.toLowerCase().includes('blade protector')) ||
            (o.purchase_source === 'whatsapp_chatbot' && parseFloat(o.total_amount) === 600)
        ) || null;

        const isBladeCustomer = Boolean(
            bladeSession ||
            bladeOrder ||
            (deliverySession && deliverySession.flow_id === 43) ||
            (deliverySession && deliverySession.flow_name && deliverySession.flow_name.toLowerCase().includes('blade protector')) ||
            (deliveryVars.order_product && deliveryVars.order_product.toLowerCase().includes('blade')) ||
            (deliveryVars.product_name && deliveryVars.product_name.toLowerCase().includes('blade')) ||
            (deliveryVars.call_support_product && deliveryVars.call_support_product.toLowerCase().includes('blade')) ||
            (lead.first_message && lead.first_message.toLowerCase().includes('blade'))
        );

        const extractedAddress = deliveryVars.delivery_address || deliveryVars.address || (bladeOrder ? bladeOrder.address : null) || lead.address || null;
        const extractedPincode = deliveryVars.pincode || (bladeOrder ? bladeOrder.pincode : null) || lead.pincode || null;
        const extractedName = deliveryVars.customer_name || (bladeOrder ? bladeOrder.customer_name : null) || lead.customer_name || null;
        const extractedOrderId = deliveryVars.order_id || (bladeOrder ? bladeOrder.order_id : null) || null;
        const extractedConfirmed = deliveryVars.address_confirmed || (extractedAddress ? 'Yes' : null);
        const submittedTimestamp = deliveryVars.form_submitted_at || deliveryVars.payment_evidence_timestamp || (bladeOrder ? bladeOrder.created_at : null) || (deliverySession ? deliverySession.updated_at : null);
        let screenshotUrl = deliveryVars.payment_screenshot_url || null;
        if (phoneTen) {
            try {
                const [cmRows] = await pool.query(
                    "SELECT cm.media_url FROM chat_messages cm JOIN chat_sessions cs ON cm.session_id = cs.session_id JOIN leads l ON cs.lead_id = l.lead_id WHERE (l.phone_number LIKE ? OR l.phone_number = ?) AND cm.sender_type = 'user' AND cm.message_type = 'image' AND cm.media_url IS NOT NULL ORDER BY cm.chat_id DESC LIMIT 1",
                    [`%${phoneTen}`, lead.phone_number]
                );
                if (cmRows.length > 0 && cmRows[0].media_url) {
                    screenshotUrl = cmRows[0].media_url;
                }
            } catch (cmErr) {}
        }
        if (screenshotUrl && screenshotUrl.includes('graph.facebook.com')) {
            const mediaId = screenshotUrl.split('/').pop().replace(/\D/g, '');
            if (mediaId) {
                screenshotUrl = `/api/whatsapp/meta-media/${mediaId}`;
            }
        }
        const paymentStatus = deliveryVars.payment_verification_status || deliveryVars.payment_status || (bladeOrder ? bladeOrder.order_status : null);

        if (isBladeCustomer || (extractedAddress && String(extractedAddress).trim() !== '')) {
            bladeDelivery = {
                is_blade_protector: isBladeCustomer,
                has_address: Boolean(extractedAddress && String(extractedAddress).trim() !== ''),
                product_name: deliveryVars.order_product || deliveryVars.product_name || 'SGB Blade Protector',
                payable_amount: deliveryVars.payable_amount || (bladeOrder ? bladeOrder.total_amount : 600),
                recipient_name: extractedName,
                delivery_address: extractedAddress,
                pincode: extractedPincode,
                address_confirmed: extractedConfirmed,
                submitted_at: submittedTimestamp,
                order_id: extractedOrderId,
                payment_status: paymentStatus,
                payment_screenshot_url: screenshotUrl,
                session_id: deliverySession ? deliverySession.session_id : null,
                flow_id: deliverySession ? deliverySession.flow_id : (bladeSession ? bladeSession.flow_id : 43),
                flow_name: deliverySession ? deliverySession.flow_name : (bladeSession ? bladeSession.flow_name : 'SGB Blade Protector — Direct WhatsApp Sales')
            };
        }

        lead.blade_delivery = bladeDelivery;

        res.json(lead);
    } catch (err) {
        console.error('getLeadById Error:', err);
        res.status(500).json({ message: 'Database error: ' + err.message, stack: err.stack });
    }
};

exports.createLead = async (req, res) => {
    const { 
        phone_number, customer_name, firm_name, first_message, language, 
        address, city, state, district, pincode, source, delivery_type, 
        village, sub_district, taluk, is_dealer, module: reqModule, 
        status: reqStatus, email, notes, preferred_time_slot 
    } = req.body;
    const connection = await pool.getConnection();

    try {
        console.log('Incoming Lead Request:', req.body);
        await connection.beginTransaction();

        const cleanPhone = validationUtils.sanitizePhone(phone_number);
        const cleanName = customer_name ? String(customer_name).trim().substring(0, 150) : null;
        const cleanFirm = firm_name ? String(firm_name).trim().substring(0, 200) : null;
        const cleanEmail = email ? String(email).trim().substring(0, 150) : null;
        const finalCustomerName = cleanName || cleanFirm || null;
        const cleanVillage = validationUtils.sanitizeAlphanumeric(village || city || '');
        const cleanTaluk = validationUtils.sanitizeAlphanumeric(taluk || sub_district || '');
        const cleanCity = cleanVillage || validationUtils.sanitizeAlphanumeric(city || '');
        const cleanState = validationUtils.sanitizeAlphanumeric(state || '');
        const cleanDistrict = validationUtils.sanitizeAlphanumeric(district || '');
        const cleanPincode = validationUtils.sanitizePincode(pincode || '');

        // 1. Basic Validation
        if (!cleanPhone) {
            await connection.rollback();
            return res.status(400).json({ message: 'Valid 10-digit phone number is required.' });
        }

        // 🚫 DUPLICATE PREVENTION: Check if phone exists
        const [existing] = await connection.query('SELECT lead_id, assigned_to, customer_name FROM leads WHERE phone_number = ?', [cleanPhone]);
        if (existing.length > 0) {
            await connection.rollback();
            console.warn(`Lead creation blocked: Phone ${cleanPhone} already exists as Lead ID ${existing[0].lead_id}`);
            return res.status(400).json({
                message: `Lead already exists: ${existing[0].customer_name || 'Unnamed'} (${cleanPhone})`,
                lead_id: existing[0].lead_id,
                duplicate: true
            });
        }

        const creatorRole = (req.user && req.user.role) ? req.user.role.toLowerCase() : '';
        const isDealerLead = is_dealer === true || reqModule === 'dealer' || (reqStatus && String(reqStatus).toLowerCase().includes('dealer')) || creatorRole.includes('dealer');

        let assignedTo = null;
        let assignedBy = req.user ? (req.user.id || req.user.user_id || null) : null;
        let status = 'new';

        if (isDealerLead) {
            if (reqStatus && String(reqStatus).toUpperCase() === 'CONVERTED') {
                status = 'dealer_converted';
            } else {
                status = 'dealer';
            }
            if (creatorRole.includes('dealer') && req.user && req.user.id) {
                assignedTo = req.user.id;
            }
        } else {
            // 🔄 AUTO-ASSIGNMENT: Language-Based Round-Robin (Strict No-AI Logic)
            // Match against comma-separated values in the user's language column
            const [salesStaff] = await connection.query(
                `SELECT u.user_id 
                 FROM users u 
                 JOIN roles r ON u.role_id = r.role_id 
                 JOIN departments d ON u.department_id = d.id
                 WHERE d.name LIKE '%sales%' 
                   AND r.name IN ('executive', 'manager')
                   AND (FIND_IN_SET(?, u.language) > 0 OR u.language = 'General') 
                   AND u.status = 'active'
                 ORDER BY u.updated_at ASC LIMIT 1`,
                [language || 'EN']
            );

            const isTelecallerOrSales = creatorRole === 'sales' || creatorRole.includes('telecaller') || creatorRole.includes('executive');

            if (isTelecallerOrSales && req.user && req.user.id) {
                // Telecom Panel / Sales Agent: Assign directly to themselves
                assignedTo = req.user.id;
                assignedBy = req.user.id;
                status = 'assigned';
            } else {
                // Sales Manager Panel and Admin Panel: Leave as Unassigned
                assignedTo = null;
                assignedBy = null;
                status = 'new';
            }
        }

        const combinedAddress = [cleanVillage, cleanTaluk, cleanDistrict, cleanState, cleanPincode].filter(Boolean).join(', ');
        const finalAddress = address ? validationUtils.sanitizeAlphanumeric(address) : (combinedAddress || null);

        const [result] = await connection.query(
            `INSERT INTO leads (phone_number, customer_name, firm_name, email, first_message, language, address, city, state, district, pincode, source, status, assigned_to, assigned_by, delivery_type, village, taluk, preferred_time_slot) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cleanPhone,
                finalCustomerName,
                cleanFirm,
                cleanEmail,
                first_message || null,
                language || 'EN',
                finalAddress,
                cleanCity || null,
                cleanState || null,
                cleanDistrict || null,
                cleanPincode || null,
                source || (isDealerLead ? 'website' : 'manual'),
                status,
                assignedTo,
                assignedBy,
                delivery_type || null,
                cleanVillage || null,
                cleanTaluk || null,
                preferred_time_slot || null
            ]
        );

        const leadId = result.insertId;

        // Logging
        const noteText = isDealerLead
            ? `Lead created for Dealer Manager. Status: ${status}${cleanFirm ? ` (Firm: ${cleanFirm})` : ''}${notes ? ` - ${notes}` : ''}`
            : `Lead created via ${source || 'manual'}. Status: ${status}${assignedTo ? ` (Auto-assigned based on language: ${language})` : ' (Unassigned: No matching language staff)'}`;

        await connection.query(
            'INSERT INTO lead_notes (lead_id, user_id, note) VALUES (?, ?, ?)',
            [leadId, req.user ? (req.user.id || req.user.user_id) : null, noteText]
        );

        await connection.commit();

        if (isDealerLead) {
            try {
                const { logDealerActivity } = require('../utils/dealerActivityLogger');
                if (logDealerActivity) {
                    await logDealerActivity(req, {
                        action: 'CREATE',
                        entity_type: 'DEALER_LEAD',
                        entity_id: leadId,
                        details: `Created new dealer lead #${leadId}: ${cleanFirm || finalCustomerName}${cleanCity ? ` (${cleanCity})` : ''}`,
                        metadata: { lead_id: leadId, customer_name: finalCustomerName, firm_name: cleanFirm, phone: cleanPhone, status }
                    });
                }
            } catch (dlErr) {}
        }

        res.status(201).json({ 
            message: 'Lead created successfully', 
            lead_id: leadId, 
            lead: {
                lead_id: leadId,
                id: leadId,
                raw_id: leadId,
                customer_name: finalCustomerName,
                firm_name: cleanFirm || finalCustomerName,
                phone_number: cleanPhone,
                email: cleanEmail,
                city: cleanCity,
                state: cleanState,
                status: status,
                source: source || (isDealerLead ? 'WEBSITE' : 'manual'),
                address: finalAddress,
                notes: notes || '',
                created_at: new Date().toISOString()
            },
            assignedTo 
        });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('CRITICAL: Lead Creation Failed:', err);
        res.status(500).json({ message: 'Error creating lead: ' + err.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateLead = async (req, res) => {
    const {
        phone_number, customer_name, firm_name, email, first_message, language, address, city, state, district, pincode,
        status, assigned_to, score, next_followup_date, lost_reason, lost_notes,
        current_crop, acreage, delivery_type, call_count, notes, remarks,
        village, sub_district, taluk, preferred_time_slot
    } = req.body;

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Fetch current lead data for comparison or partial updates
        const [rows] = await connection.query('SELECT * FROM leads WHERE lead_id = ?', [req.params.id]);
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Lead not found' });
        }
        const currentLead = rows[0];

        const cleanPhone = phone_number !== undefined ? validationUtils.sanitizePhone(phone_number) : currentLead.phone_number;
        const cleanName = customer_name !== undefined ? (customer_name ? String(customer_name).trim().substring(0, 150) : null) : currentLead.customer_name;
        const cleanFirm = firm_name !== undefined ? (firm_name ? String(firm_name).trim().substring(0, 200) : null) : currentLead.firm_name;
        const cleanEmail = email !== undefined ? (email ? String(email).trim().substring(0, 150) : null) : currentLead.email;
        const finalStatus = status || currentLead.status;
        const finalAssignedTo = (assigned_to !== undefined && assigned_to !== '') ? assigned_to : currentLead.assigned_to;

        const finalCity = city !== undefined ? validationUtils.sanitizeAlphanumeric(city) : currentLead.city;
        const finalVillage = village !== undefined ? validationUtils.sanitizeAlphanumeric(village) : currentLead.village;
        const finalSubDistrict = (sub_district !== undefined || taluk !== undefined)
            ? validationUtils.sanitizeAlphanumeric(sub_district || taluk)
            : (currentLead.taluk || currentLead.sub_district);
        const finalState = state !== undefined ? validationUtils.sanitizeAlphanumeric(state) : currentLead.state;
        const finalDistrict = district !== undefined ? validationUtils.sanitizeAlphanumeric(district) : currentLead.district;
        const finalPincode = pincode !== undefined ? validationUtils.sanitizePincode(pincode) : currentLead.pincode;

        const combinedAddress = [finalVillage, finalSubDistrict, finalDistrict, finalState, finalPincode].filter(Boolean).join(', ');
        const finalAddress = address !== undefined ? validationUtils.sanitizeAlphanumeric(address) : (combinedAddress || currentLead.address);

        const cleanFollowupDate = (next_followup_date && String(next_followup_date).trim() !== '') 
            ? next_followup_date 
            : (currentLead.next_followup_date || null);

        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;

        let finalAssignedBy = currentLead.assigned_by;
        if (assigned_to !== undefined) {
            if (assigned_to && assigned_to !== '' && String(assigned_to) !== String(currentLead.assigned_to)) {
                finalAssignedBy = actingUserId;
            } else if (!assigned_to || assigned_to === '') {
                finalAssignedBy = null;
            }
        }

        const finalTimeSlot = preferred_time_slot !== undefined ? (preferred_time_slot || null) : currentLead.preferred_time_slot;

        await connection.query(
            `UPDATE leads SET 
                phone_number = ?, customer_name = ?, firm_name = ?, email = ?, first_message = ?, language = ?, 
                address = ?, city = ?, state = ?, district = ?, pincode = ?, status = ?, assigned_to = ?, assigned_by = ?,
                score = ?, next_followup_date = ?, lost_reason = ?, lost_notes = ?,
                current_crop = ?, acreage = ?, delivery_type = ?, call_count = ?,
                village = ?, taluk = ?, preferred_time_slot = ?
            WHERE lead_id = ?`,
            [
                cleanPhone,
                cleanName,
                cleanFirm,
                cleanEmail,
                first_message || currentLead.first_message || null,
                language || currentLead.language || 'EN',
                finalAddress || null,
                finalCity || finalVillage || null,
                finalState || null,
                finalDistrict || null,
                finalPincode || null,
                finalStatus,
                finalAssignedTo || null,
                finalAssignedBy || null,
                score || currentLead.score || 'cold',
                cleanFollowupDate,
                lost_reason || currentLead.lost_reason || null,
                lost_notes || currentLead.lost_notes || null,
                current_crop || currentLead.current_crop || null,
                acreage || currentLead.acreage || null,
                delivery_type || currentLead.delivery_type || null,
                call_count !== undefined ? call_count : currentLead.call_count,
                finalVillage || null,
                finalSubDistrict || null,
                finalTimeSlot || null,
                req.params.id
            ]
        );

        // Sync lead_followups if date changed
        if (cleanFollowupDate && cleanFollowupDate !== currentLead.next_followup_date) {
            // Check if there's already a pending followup
            const [existing] = await connection.query('SELECT followup_id FROM lead_followups WHERE lead_id = ? AND status = "pending"', [req.params.id]);
            if (existing.length > 0) {
                await connection.query('UPDATE lead_followups SET followup_date = ? WHERE followup_id = ?', [cleanFollowupDate, existing[0].followup_id]);
            } else {
                await connection.query(
                    'INSERT INTO lead_followups (lead_id, followup_date, status, remarks, created_by) VALUES (?, ?, "pending", ?, ?)',
                    [req.params.id, cleanFollowupDate, `Scheduled via Update (${finalStatus})`, actingUserId]
                );
            }
        }

        const userNote = notes || req.body.notes || req.body.remarks;
        const noteToSave = userNote ? userNote : `Lead details updated. Status: ${finalStatus}`;
        await connection.query('INSERT INTO lead_notes (lead_id, user_id, note, created_at) VALUES (?, ?, ?, NOW())',
            [req.params.id, actingUserId, noteToSave]);

        await connection.commit();

        try {
            const lowerStatus = String(finalStatus || '').toLowerCase();
            const isDealer = lowerStatus.includes('dealer') || (currentLead.firm_name && currentLead.firm_name !== '');
            if (isDealer) {
                const { logDealerActivity } = require('../utils/dealerActivityLogger');
                if (logDealerActivity) {
                    await logDealerActivity(req, {
                        action: 'UPDATE',
                        entity_type: 'DEALER_LEAD',
                        entity_id: req.params.id,
                        details: `Updated dealer lead #${req.params.id}: ${currentLead.firm_name || currentLead.customer_name || 'Lead'} (Status: ${finalStatus})`,
                        metadata: { lead_id: req.params.id, status: finalStatus }
                    });
                }
            }
        } catch (dlErr) {}

        res.json({ message: 'Lead updated successfully' });
    } catch (err) {
        if (connection) await connection.rollback();
        console.error('updateLead Error:', err);
        res.status(500).json({ message: 'Error updating lead: ' + err.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.assignLead = async (req, res) => {
    const { assigned_to } = req.body;
    try {
        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;
        await pool.query('UPDATE leads SET assigned_to = ?, assigned_by = ?, assigned_at = CURRENT_TIMESTAMP, status = CASE WHEN status IS NULL OR status = "" OR status = "new" THEN "assigned" ELSE status END WHERE lead_id = ?', [assigned_to, actingUserId, req.params.id]);
        
        const [userRows] = await pool.query('SELECT name FROM users WHERE user_id = ?', [assigned_to]);
        const userName = userRows[0] ? userRows[0].name : `user ID ${assigned_to}`;

        await pool.query('INSERT INTO lead_notes (lead_id, user_id, note) VALUES (?, ?, ?)',
            [req.params.id, req.user.id, `Lead assigned to ${userName}`]);

        // Send push notification to the assigned user
        try {
            const notificationService = require('../services/notification.service');
            const [leadRows] = await pool.query('SELECT customer_name, phone_number FROM leads WHERE lead_id = ?', [req.params.id]);
            const leadName = leadRows[0]?.customer_name || leadRows[0]?.phone_number || 'New Lead';

            await notificationService.sendToUser(
                assigned_to,
                'New Lead Assigned',
                `Lead "${leadName}" has been assigned to you.`,
                { leadId: String(req.params.id), type: 'lead_assigned' }
            );
        } catch (notifErr) {
            console.error('FCM Notification error (assignLead):', notifErr.message);
        }

        // Auto-send telecaller's custom WhatsApp welcome message (non-blocking)
        sendLeadAssignMessage([req.params.id], assigned_to).catch(err =>
            console.error('Auto assign message error (assignLead):', err.message)
        );

        res.json({ message: 'Lead assigned successfully' });
    } catch (err) {
        res.status(500).json({ message: 'Error assigning lead' });
    }
};

exports.deleteLead = async (req, res) => {
    const rawId = req.params.id;
    const leadId = String(rawId).replace(/^LEAD-/i, '').trim();

    if (!leadId || isNaN(Number(leadId))) {
        return res.status(400).json({ message: 'Invalid lead ID' });
    }

    try {
        // Clean up or dissociate referenced tables before deleting lead
        await pool.query('UPDATE chatbot_sessions SET lead_id = NULL WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('UPDATE orders SET lead_id = NULL WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('UPDATE dealers SET lead_id = NULL WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('DELETE FROM lead_notes WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('DELETE FROM lead_messages WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('DELETE FROM lead_followups WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('DELETE FROM lead_interest WHERE lead_id = ?', [leadId]).catch(() => {});
        await pool.query('DELETE FROM lead_advance_payments WHERE lead_id = ?', [leadId]).catch(() => {});

        const [result] = await pool.query('DELETE FROM leads WHERE lead_id = ?', [leadId]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Lead not found' });
        }

        res.json({ message: 'Lead deleted successfully' });
    } catch (err) {
        console.error('Error deleting lead:', err);
        res.status(500).json({ message: 'Error deleting lead: ' + err.message });
    }
};

exports.getLeadNotes = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT n.*, u.name as user_name FROM lead_notes n LEFT JOIN users u ON n.user_id = u.user_id 
             WHERE n.lead_id = ? ORDER BY n.created_at DESC`, [req.params.id]);
        res.json(rows);
    } catch (err) {
        res.status(500).json({ message: 'Database error' });
    }
};

exports.addLeadNote = async (req, res) => {
    const { note } = req.body;
    try {
        await pool.query('INSERT INTO lead_notes (lead_id, user_id, note) VALUES (?, ?, ?)', [req.params.id, req.user.id, note]);
        res.status(201).json({ message: 'Note added' });
    } catch (err) {
        res.status(500).json({ message: 'Error adding note' });
    }
};

exports.transferLead = async (req, res) => {
    const { target_language, userId } = req.body;
    const leadId = req.params.id;
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        let targetUser = null;

        // 1. If direct userId is provided, use it
        if (userId) {
            const [userRows] = await connection.query(
                `SELECT u.user_id, u.name, u.language, r.name as role_name 
                 FROM users u 
                 LEFT JOIN roles r ON u.role_id = r.role_id 
                 WHERE u.user_id = ? AND u.status = "active"`,
                [userId]
            );
            if (userRows.length === 0) {
                await connection.rollback();
                return res.status(404).json({ message: 'Target sales person not found or inactive' });
            }
            targetUser = userRows[0];
        }
        // 2. Otherwise, find the best target Sales staff for the new language (Round Robin)
        else if (target_language) {
            const [salesStaff] = await connection.query(
                `SELECT u.user_id, u.name, r.name as role_name 
                 FROM users u 
                 JOIN roles r ON u.role_id = r.role_id 
                 JOIN departments d ON u.department_id = d.id
                 WHERE d.name LIKE '%sales%' 
                   AND r.name IN ('executive', 'manager')
                   AND u.language = ? AND u.status = 'active'
                 ORDER BY u.updated_at ASC LIMIT 1`,
                [target_language]
            );

            if (salesStaff.length === 0) {
                await connection.rollback();
                return res.status(404).json({ message: `No active sales staff found for language: ${target_language}` });
            }
            targetUser = salesStaff[0];
        } else {
            await connection.rollback();
            return res.status(400).json({ message: 'Either userId or target_language is required for transfer' });
        }

        // 3. Perform the transfer
        const isDealerManager = (targetUser.role_name || '').toLowerCase().includes('dealer');
        const roleLabel = isDealerManager ? 'Dealer Manager' : 'Telecaller';
        const finalLanguage = target_language || targetUser.language || 'EN';

        let targetStatus = 'assigned';
        if (isDealerManager) {
            targetStatus = 'dealer';
        }

        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;

        await connection.query(
            'UPDATE leads SET assigned_to = ?, assigned_by = ?, language = ?, status = CASE WHEN LOWER(status) IN ("dealer", "dealer_converted") THEN status ELSE ? END WHERE lead_id = ?',
            [targetUser.user_id, actingUserId, finalLanguage, targetStatus, leadId]
        );

        // 4. Log the transfer
        await connection.query(
            'INSERT INTO lead_notes (lead_id, user_id, note) VALUES (?, ?, ?)',
            [leadId, actingUserId, `Lead transferred to ${roleLabel} ${targetUser.name} (ID: ${targetUser.user_id})${target_language ? ` due to language shift to ${target_language}` : ''}`]
        );

        // 5. Update target user's rotation timestamp
        await connection.query('UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE user_id = ?', [targetUser.user_id]);

        await connection.commit();

        // Send push notification to target user after successful transaction commit
        try {
            const notificationService = require('../services/notification.service');
            const [leadRows] = await pool.query('SELECT customer_name, phone_number FROM leads WHERE lead_id = ?', [leadId]);
            const leadName = leadRows[0]?.customer_name || leadRows[0]?.phone_number || 'New Lead';

            await notificationService.sendToUser(
                targetUser.user_id,
                'Lead Transferred to You',
                `Lead "${leadName}" has been transferred to you.`,
                { leadId: String(leadId), type: 'lead_transferred' }
            );
        } catch (notifErr) {
            console.error('FCM Notification error (transferLead):', notifErr.message);
        }

        res.json({ message: 'Lead transferred successfully', target_user: targetUser.name });
    } catch (err) {
        try { if (connection) await connection.rollback(); } catch (re) { }
        console.error('Transfer error:', err);
        res.status(500).json({ message: 'Transfer error: ' + err.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getStats = async (req, res) => {
    const userRole = (req.user && req.user.role) ? req.user.role.toLowerCase() : 'executive';
    const userId = req.user ? req.user.id : null;
    const search = req.query.search ? req.query.search.trim() : '';

    try {
        let baseWhere = 'WHERE 1=1';
        let params = [];

        if ((userRole.includes('executive') || userRole === 'viewer' || userRole === 'sales') && !userRole.includes('whatsapp')) {
            baseWhere += ' AND assigned_to = ?';
            params.push(userId);
        }

        if (search) {
            baseWhere += ' AND (customer_name LIKE ? OR phone_number LIKE ? OR first_message LIKE ?)';
            const escapedSearch = search.replace(/[%_]/g, '\\$&');
            const searchVal = `%${escapedSearch}%`;
            params.push(searchVal, searchVal, searchVal);
        }

        const isExecutiveView = (userRole.includes('executive') || userRole === 'viewer' || userRole === 'sales') && !userRole.includes('whatsapp');
        const newCaseCondition = isExecutiveView 
            ? "(status IN ('new', 'assigned') OR status IS NULL OR status = '')" 
            : "(status IN ('new', 'assigned') OR status IS NULL OR status = '') AND assigned_to IS NULL";

        // Single optimized aggregation query instead of 7 sequential roundtrips
        const [statsRows] = await pool.query(`
            SELECT 
                COUNT(*) as all_count,
                COUNT(CASE WHEN DATE(DATE_ADD(created_at, INTERVAL 330 MINUTE)) = DATE(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 330 MINUTE)) THEN 1 END) as today_count,
                COUNT(CASE WHEN score = 'hot' AND status = 'interested' THEN 1 END) as hot_count,
                COUNT(CASE WHEN status = 'followup' THEN 1 END) as followup_count,
                COUNT(CASE WHEN status IN ('lost', 'not_interested') THEN 1 END) as lost_count,
                COUNT(CASE WHEN (status IS NULL OR status NOT IN ('converted', 'lost', 'not_interested', 'interested', 'followup')) THEN 1 END) as open_count,
                COUNT(CASE WHEN ${newCaseCondition} THEN 1 END) as new_count,
                COUNT(CASE WHEN status = 'converted' THEN 1 END) as converted_count,
                COUNT(CASE WHEN status = 'callback' THEN 1 END) as callback_count
            FROM leads
            ${baseWhere}
        `, params);

        const s = statsRows[0] || {};

        res.json({
            all: s.all_count || 0,
            today: s.today_count || 0,
            hot: s.hot_count || 0,
            followup: s.followup_count || 0,
            lost: s.lost_count || 0,
            open: s.open_count || 0,
            new: s.new_count || 0,
            converted: s.converted_count || 0,
            callback: s.callback_count || 0
        });
    } catch (err) {
        console.error('getStats Error:', err);
        res.status(500).json({ message: 'Error fetching stats: ' + err.message });
    }
};

exports.bulkAssign = async (req, res) => {
    const { leadIds, staffId } = req.body;
    if (!leadIds || !Array.isArray(leadIds) || !staffId) {
        return res.status(400).json({ message: 'Missing leadIds or staffId' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;

        // 1. Bulk Update Leads table
        const [result] = await connection.query(
            'UPDATE leads SET assigned_to = ?, assigned_by = ?, assigned_at = CURRENT_TIMESTAMP, status = CASE WHEN status IS NULL OR status = "" OR status = "new" THEN "assigned" ELSE status END WHERE lead_id IN (?)',
            [staffId, actingUserId, leadIds]
        );

        // 2. Add System Note to each lead
        const [staffRows] = await connection.query('SELECT name FROM users WHERE user_id = ?', [staffId]);
        const staffName = staffRows[0] ? staffRows[0].name : 'Staff Member';

        const noteValues = leadIds.map(id => [id, req.user.id, `System: Lead manually assigned to ${staffName}.`]);
        await connection.query('INSERT INTO lead_notes (lead_id, user_id, note) VALUES ?', [noteValues]);

        await connection.commit();

        // Send push notification to target user for bulk assignment
        try {
            const notificationService = require('../services/notification.service');
            await notificationService.sendToUser(
                staffId,
                'Multiple Leads Assigned',
                `You have been bulk-assigned ${leadIds.length} new leads.`,
                { type: 'lead_bulk_assigned' }
            );
        } catch (notifErr) {
            console.error('FCM Notification error (bulkAssign):', notifErr.message);
        }

        // Auto-send telecaller's custom WhatsApp welcome message (non-blocking)
        sendLeadAssignMessage(leadIds, staffId).catch(err =>
            console.error('Auto assign message error (bulkAssign):', err.message)
        );

        res.json({ message: 'Bulk assignment complete', count: result.affectedRows });
    } catch (err) {
        try { if (connection) await connection.rollback(); } catch (re) { }
        console.error('bulkAssign Error:', err);
        res.status(500).json({ message: 'Database error' });
    } finally {
        if (connection) connection.release();
    }
};

exports.bulkUnassign = async (req, res) => {
    const { leadIds } = req.body;
    if (!leadIds || !Array.isArray(leadIds) || leadIds.length === 0) {
        return res.status(400).json({ message: 'Missing or invalid leadIds' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // 1. Bulk Update Leads table (set assigned_to = NULL and status = 'new' if status is 'assigned')
        const [result] = await connection.query(
            'UPDATE leads SET assigned_to = NULL, assigned_by = NULL, status = CASE WHEN status = "assigned" THEN "new" ELSE status END WHERE lead_id IN (?)',
            [leadIds]
        );

        // 2. Add System Note to each lead
        const noteValues = leadIds.map(id => [id, req.user.id, `System: Lead manually unassigned.`]);
        await connection.query('INSERT INTO lead_notes (lead_id, user_id, note) VALUES ?', [noteValues]);

        await connection.commit();

        res.json({ message: 'Bulk unassignment complete', count: result.affectedRows });
    } catch (err) {
        try { if (connection) await connection.rollback(); } catch (re) { }
        console.error('bulkUnassign Error:', err);
        res.status(500).json({ message: 'Database error' });
    } finally {
        if (connection) connection.release();
    }
};

exports.autoAssign = async (req, res) => {
    const { leadIds } = req.body;
    if (!leadIds || !Array.isArray(leadIds)) {
        return res.status(400).json({ message: 'Missing leadIds' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        let count = 0;
        const assignedMap = {}; // staffId -> { name: string, count: number }
        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;

        for (const leadId of leadIds) {
            // Get Lead Language
            const [leadRows] = await connection.query('SELECT language FROM leads WHERE lead_id = ?', [leadId]);
            if (leadRows.length === 0) continue;
            const lang = leadRows[0].language || 'EN';

            // Find best staff for this language (Round Robin based on updated_at)
            const [staffRows] = await connection.query(
                `SELECT u.user_id, u.name 
                 FROM users u 
                 JOIN roles r ON u.role_id = r.role_id 
                 JOIN departments d ON u.department_id = d.id
                 WHERE d.name LIKE '%sales%' 
                   AND r.name IN ('executive', 'manager')
                   AND (FIND_IN_SET(?, u.language) > 0 OR u.language = 'General') 
                   AND u.status = 'active'
                 ORDER BY u.updated_at ASC LIMIT 1`,
                [lang]
            );

            if (staffRows.length > 0) {
                const staff = staffRows[0];
                // Assign
                await connection.query(
                    'UPDATE leads SET assigned_to = ?, assigned_by = ?, status = CASE WHEN status = "new" THEN "assigned" ELSE status END WHERE lead_id = ?',
                    [staff.user_id, actingUserId, leadId]
                );
                // Touch staff to move them to back of round robin
                await connection.query('UPDATE users SET updated_at = NOW() WHERE user_id = ?', [staff.user_id]);
                // Note
                await connection.query('INSERT INTO lead_notes (lead_id, note) VALUES (?, ?)',
                    [leadId, `System: Lead auto-assigned to ${staff.name} based on ${lang} language.`]);

                if (!assignedMap[staff.user_id]) {
                    assignedMap[staff.user_id] = { name: staff.name, count: 0 };
                }
                assignedMap[staff.user_id].count++;
                count++;
            }
        }

        await connection.commit();

        // Send notifications
        try {
            const notificationService = require('../services/notification.service');
            for (const [staffId, info] of Object.entries(assignedMap)) {
                await notificationService.sendToUser(
                    staffId,
                    'New Auto-Assigned Leads',
                    `You have been auto-assigned ${info.count} new lead(s).`,
                    { type: 'lead_auto_assigned' }
                );
            }
        } catch (notifErr) {
            console.error('FCM Notification error (autoAssign):', notifErr.message);
        }

        res.json({ message: 'Auto-assignment complete', count });
    } catch (err) {
        try { if (connection) await connection.rollback(); } catch (re) { }
        console.error('autoAssign Error:', err);
        res.status(500).json({ message: 'Database error' });
    } finally {
        if (connection) connection.release();
    }
};

exports.updateDecisionEngineState = async (req, res) => {
    const { id } = req.params;
    const { decision_engine_state } = req.body;
    let connection;
    try {
        connection = await pool.getConnection();
        const stateValue = decision_engine_state ? JSON.stringify(decision_engine_state) : null;
        await connection.query(
            `UPDATE leads SET decision_engine_state = ? WHERE lead_id = ?`,
            [stateValue, id]
        );
        res.json({ message: 'State updated successfully' });
    } catch (error) {
        console.error('Error updating decision engine state:', error);
        res.status(500).json({ message: 'Database error', error: error.message });
    } finally {
        if (connection) connection.release();
    }
};

exports.getLeadNotes = async (req, res) => {
    try {
        const leadId = req.params.id;
        const [rows] = await pool.query(
            `SELECT n.*, u.name as author_name 
             FROM lead_notes n 
             LEFT JOIN users u ON n.user_id = u.user_id 
             WHERE n.lead_id = ? 
             ORDER BY n.created_at DESC`,
            [leadId]
        );
        res.json(rows);
    } catch (err) {
        console.error('getLeadNotes Error:', err);
        res.status(500).json({ message: 'Error fetching lead notes: ' + err.message });
    }
};

exports.addLeadNote = async (req, res) => {
    try {
        const leadId = req.params.id;
        const { note } = req.body;
        if (!note || !String(note).trim()) {
            return res.status(400).json({ message: 'Note text is required' });
        }
        const actingUserId = req.user ? (req.user.id || req.user.user_id || null) : null;
        const [result] = await pool.query(
            'INSERT INTO lead_notes (lead_id, user_id, note, created_at) VALUES (?, ?, ?, NOW())',
            [leadId, actingUserId, String(note).trim()]
        );
        res.status(201).json({ message: 'Note added successfully', note_id: result.insertId });
    } catch (err) {
        console.error('addLeadNote Error:', err);
        res.status(500).json({ message: 'Error adding note: ' + err.message });
    }
};

/**
 * Helper: Send telecaller's custom WhatsApp message to newly assigned leads (within 24h window)
 */
async function sendLeadAssignMessage(leadIds, assignedToUserId) {
    if (!assignedToUserId || !Array.isArray(leadIds) || leadIds.length === 0) return;
    try {
        const [userRows] = await pool.query(
            'SELECT user_id, name, phone, lead_assign_message, lead_assign_message_enabled FROM users WHERE user_id = ?',
            [assignedToUserId]
        );
        const staff = userRows[0];
        if (!staff || !staff.lead_assign_message_enabled || !staff.lead_assign_message || !staff.lead_assign_message.trim()) {
            return;
        }

        const [leads] = await pool.query(
            'SELECT lead_id, customer_name, phone_number FROM leads WHERE lead_id IN (?)',
            [leadIds]
        );
        if (!leads.length) return;

        const whatsappService = require('../services/whatsapp.service');
        const messageService = require('../services/message.service');
        const { normalizePhone } = require('../utils/phoneUtils');

        for (const lead of leads) {
            if (!lead.phone_number) continue;
            const cleanPhone = normalizePhone(lead.phone_number);
            if (!cleanPhone) continue;

            const finalMessage = staff.lead_assign_message
                .replace(/\{telecaller_name\}/gi, staff.name || '')
                .replace(/\{telecaller_phone\}/gi, staff.phone || '')
                .replace(/\{customer_name\}/gi, lead.customer_name || 'Customer')
                .trim();

            if (!finalMessage) continue;

            try {
                const waResult = await whatsappService.sendMessage(cleanPhone, finalMessage);
                const msgId = waResult?.messages?.[0]?.id || `assign_${Date.now()}_${lead.lead_id}`;
                await messageService.saveOutgoingMessage({
                    chatId: msgId,
                    phone: cleanPhone,
                    messageType: 'text',
                    body: finalMessage,
                    status: 'sent',
                    senderId: staff.user_id,
                    senderName: staff.name || 'System'
                });
            } catch (sendErr) {
                console.error(`[AssignMessage] Failed for lead ${lead.lead_id} (${cleanPhone}):`, sendErr.message);
            }
        }
    } catch (err) {
        console.error('[AssignMessage] Error:', err.message);
    }
}

/**
 * GET /api/leads/assign-messages
 * Fetch all telecallers/sales staff with their custom lead-assignment WhatsApp message
 */
exports.getAssignMessages = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT u.user_id, u.name, u.phone, COALESCE(r.name, 'staff') AS role,
                   u.lead_assign_message, u.lead_assign_message_enabled
            FROM users u
            LEFT JOIN roles r ON u.role_id = r.role_id
            WHERE r.name LIKE '%telecaller%'
              AND u.status = 'active'
            ORDER BY u.name ASC
        `);
        res.json({ success: true, staff: rows });
    } catch (err) {
        console.error('getAssignMessages Error:', err);
        res.status(500).json({ success: false, message: 'Failed to fetch telecaller assign messages' });
    }
};

/**
 * PUT /api/leads/assign-messages/:userId
 * Update a telecaller's custom lead-assignment WhatsApp message & enabled toggle
 */
exports.saveAssignMessage = async (req, res) => {
    try {
        const { userId } = req.params;
        const { lead_assign_message, lead_assign_message_enabled } = req.body;

        await pool.query(
            'UPDATE users SET lead_assign_message = ?, lead_assign_message_enabled = ? WHERE user_id = ?',
            [lead_assign_message || null, lead_assign_message_enabled ? 1 : 0, userId]
        );

        res.json({ success: true, message: 'Telecaller assign message saved successfully' });
    } catch (err) {
        console.error('saveAssignMessage Error:', err);
        res.status(500).json({ success: false, message: 'Failed to save telecaller assign message' });
    }
};
