const db = require('../config/db');
const axios = require('axios');
const storageService = require('../services/storage.service');
const logger = require('../utils/whatsappLogger');

let _metaColChecked = false;
const ensureCampaignMetaColumn = async () => {
    if (_metaColChecked) return;
    try {
        const [cols] = await db.query("SHOW COLUMNS FROM campaigns LIKE 'meta_campaign_id'");
        if (!cols.length) {
            await db.query('ALTER TABLE campaigns ADD COLUMN meta_campaign_id VARCHAR(64) NULL AFTER campaign_id');
        }
        const [nameCols] = await db.query("SHOW COLUMNS FROM campaigns LIKE 'meta_campaign_name'");
        if (!nameCols.length) {
            await db.query('ALTER TABLE campaigns ADD COLUMN meta_campaign_name VARCHAR(255) NULL AFTER meta_campaign_id');
        }
        const [createdCols] = await db.query("SHOW COLUMNS FROM campaigns LIKE 'meta_created_time'");
        if (!createdCols.length) {
            await db.query('ALTER TABLE campaigns ADD COLUMN meta_created_time DATETIME NULL AFTER ad_spend');
        }
        const [stopCols] = await db.query("SHOW COLUMNS FROM campaigns LIKE 'meta_stop_time'");
        if (!stopCols.length) {
            await db.query('ALTER TABLE campaigns ADD COLUMN meta_stop_time DATETIME NULL AFTER meta_created_time');
        }
        const [metaStatusCols] = await db.query("SHOW COLUMNS FROM campaigns LIKE 'meta_status'");
        if (!metaStatusCols.length) {
            await db.query('ALTER TABLE campaigns ADD COLUMN meta_status VARCHAR(32) NULL AFTER status');
        }
        _metaColChecked = true;
    } catch (e) {
        logger.error('Failed to ensure meta_campaign_id column:', e.message);
    }
};

const loadCatalogProductTerms = async () => {
    const terms = new Set();
    try {
        const [prodRows] = await db.query("SELECT DISTINCT name, category FROM products WHERE name IS NOT NULL AND TRIM(name) != ''");
        for (const r of prodRows) {
            if (r.name) terms.add(String(r.name).trim());
            if (r.category) terms.add(String(r.category).trim());
        }
    } catch (_) {}
    try {
        const [campRows] = await db.query("SELECT DISTINCT product_name FROM campaigns WHERE product_name IS NOT NULL AND TRIM(product_name) != ''");
        for (const r of campRows) {
            if (r.product_name) terms.add(String(r.product_name).trim());
        }
    } catch (_) {}
    return Array.from(terms).filter(t => t.length >= 2).sort((a, b) => b.length - a.length);
};

const inferProductNameFromCampaign = (name = '', tagLine = '', body = '', catalogTerms = []) => {
    const haystack = `${name} ${tagLine} ${body}`.toLowerCase().replace(/[_-]+/g, ' ');
    for (const term of catalogTerms) {
        const needle = term.toLowerCase().replace(/[_-]+/g, ' ').trim();
        if (needle && haystack.includes(needle)) {
            return term;
        }
    }
    return '';
};

const extractWhatsappTriggerFromCreative = (creative) => {
    if (!creative || typeof creative !== 'object') return '';
    const spec = creative.object_story_spec || {};
    const candidates = [spec.video_data, spec.link_data, spec.photo_data, spec.template_data];
    for (const node of candidates) {
        if (!node || !node.page_welcome_message) continue;
        try {
            const pwm = typeof node.page_welcome_message === 'string'
                ? JSON.parse(node.page_welcome_message)
                : node.page_welcome_message;
            const autofill = pwm?.text_format?.message?.autofill_message?.content
                || pwm?.autofill_message?.content
                || pwm?.text_format?.message?.text;
            if (autofill && String(autofill).trim()) {
                return String(autofill).trim().slice(0, 500);
            }
        } catch (_) {}
    }
    return '';
};

const syncChatbotFlowsOnCampaignUpdate = async (oldCampaignId, newCampaignId, newTagLine, dbRowId) => {
    if (!oldCampaignId && !dbRowId) return 0;
    let synced = 0;
    try {
        const [startNodes] = await db.query("SELECT id, version_id, config FROM chatbot_nodes WHERE node_type = 'start'");
        for (const node of startNodes) {
            let cfg = node.config;
            if (typeof cfg === 'string') {
                try { cfg = JSON.parse(cfg); } catch { continue; }
            }
            if (!cfg || typeof cfg !== 'object') continue;
            const matchesId = (oldCampaignId && cfg.campaignId === oldCampaignId) || (dbRowId && cfg.campaignId === String(dbRowId));
            if (!matchesId) continue;

            let changed = false;
            if (newCampaignId && cfg.campaignId !== newCampaignId) {
                cfg.campaignId = newCampaignId;
                changed = true;
            }
            if (newTagLine && cfg.campaignTagline !== newTagLine) {
                cfg.campaignTagline = newTagLine;
                changed = true;
            }
            if (changed) {
                await db.query('UPDATE chatbot_nodes SET config = ? WHERE id = ?', [JSON.stringify(cfg), node.id]);
                synced++;
            }
        }
    } catch (e) {
        logger.error('Error syncing chatbot flows on campaign update:', e.message);
    }
    return synced;
};

const fetchMetaCampaignsWithDetails = async () => {
    const adAccountId = process.env.META_AD_ACCOUNT_ID;
    const token = process.env.META_ADS_TOKEN;
    if (!adAccountId || !token) {
        throw new Error('META_AD_ACCOUNT_ID or META_ADS_TOKEN is not configured');
    }

    const [campRes, insightRes] = await Promise.all([
        axios.get(`https://graph.facebook.com/v21.0/${adAccountId}/campaigns`, {
            params: {
                fields: 'id,name,status,effective_status,created_time,stop_time',
                limit: 200,
                access_token: token
            },
            timeout: 15000
        }),
        axios.get(`https://graph.facebook.com/v21.0/${adAccountId}/insights`, {
            params: {
                level: 'campaign',
                date_preset: 'maximum',
                fields: 'campaign_id,campaign_name,spend',
                limit: 200,
                access_token: token
            },
            timeout: 15000
        }).catch(() => ({ data: { data: [] } }))
    ]);

    const creativeMap = new Map();
    const bodyMap = new Map();
    try {
        const adsRes = await axios.get(`https://graph.facebook.com/v21.0/${adAccountId}/ads`, {
            params: {
                fields: 'campaign_id,creative{body,title,object_story_spec}',
                limit: 200,
                access_token: token
            },
            timeout: 20000
        });
        for (const ad of (adsRes.data?.data || [])) {
            if (!ad.campaign_id) continue;
            const triggerMsg = extractWhatsappTriggerFromCreative(ad.creative);
            const fallbackText = ad.creative?.body || ad.creative?.title || '';
            if (triggerMsg && !creativeMap.has(ad.campaign_id)) {
                creativeMap.set(ad.campaign_id, triggerMsg);
            } else if (fallbackText && !creativeMap.has(ad.campaign_id)) {
                creativeMap.set(ad.campaign_id, String(fallbackText).trim().slice(0, 500));
            }
            if ((ad.creative?.body || ad.creative?.title) && !bodyMap.has(ad.campaign_id)) {
                bodyMap.set(ad.campaign_id, `${ad.creative?.title || ''} ${ad.creative?.body || ''}`.trim());
            }
        }
    } catch (_) {
        // Creative fetch is optional
    }

    const spendMap = new Map();
    for (const row of (insightRes.data?.data || [])) {
        if (row.campaign_id) {
            spendMap.set(row.campaign_id, parseFloat(row.spend || 0) || 0);
        }
    }

    const catalogTerms = await loadCatalogProductTerms();

    return (campRes.data?.data || []).map(c => {
        const eff = String(c.effective_status || c.status || '').toUpperCase();
        const tagLine = creativeMap.get(c.id) || c.name || c.id;
        const bodyText = bodyMap.get(c.id) || '';
        return {
            meta_id: c.id,
            name: c.name || c.id,
            effective_status: eff,
            crm_status: eff === 'ACTIVE' ? 'active' : 'deactive',
            ad_spend: spendMap.get(c.id) || 0,
            tag_line: tagLine,
            product_name: inferProductNameFromCampaign(c.name, tagLine, bodyText, catalogTerms),
            created_time: c.created_time || null,
            stop_time: c.stop_time || null
        };
    });
};

const processAutoReplies = async (campaign_id, auto_replies) => {
    if (!auto_replies || !Array.isArray(auto_replies)) return null;

    const processed = [];
    for (let i = 0; i < auto_replies.length; i++) {
        let reply = { ...auto_replies[i] };
        
        if (reply.mediaData && reply.mimeType) {
            try {
                const buffer = Buffer.from(reply.mediaData.split(',')[1], 'base64');
                const extension = reply.mimeType.split('/')[1] || 'bin';
                const fileName = `campaigns/${campaign_id}/auto-reply-${Date.now()}-${i}.${extension}`;
                
                const uploadResult = await storageService.uploadObject({
                  key: fileName,
                  body: buffer,
                  contentType: reply.mimeType
                });

                reply.url = uploadResult.publicUrl;
                delete reply.mediaData; // Remove large base64 payload before saving
                delete reply.mimeType;
            } catch (err) {
                logger.error('Error processing media for campaign:', err.message);
                // Can decide whether to throw or skip this media. Throwing ensures consistency.
                throw err; 
            }
        }
        processed.push(reply);
    }
    return JSON.stringify(processed);
};

exports.createCampaign = async (req, res) => {
    try {
        const { campaign_id, tag_line, product_name, ad_spend, auto_replies } = req.body;
        if (!campaign_id || !tag_line) {
            return res.status(400).json({ error: 'campaign_id and tag_line are required' });
        }
        
        const processedReplies = await processAutoReplies(campaign_id, auto_replies);

        const [result] = await db.query(
            'INSERT INTO campaigns (campaign_id, tag_line, product_name, ad_spend, auto_replies) VALUES (?, ?, ?, ?, ?)',
            [campaign_id, tag_line, product_name || null, ad_spend || 0.00, processedReplies]
        );
        
        res.status(201).json({ message: 'Campaign created', id: result.insertId });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Campaign ID already exists' });
        }
        console.error('Error creating campaign:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

exports.getCampaigns = async (req, res) => {
    try {
        const userRole = (req.user && req.user.role) ? req.user.role.toLowerCase() : 'executive';
        const userId = req.user ? req.user.id : null;

        let rows;
        if (userRole.includes('admin') || userRole.includes('manager') || userRole.includes('whatsapp')) {
            // Admins and Managers see all campaigns (active + spend first)
            [rows] = await db.query("SELECT * FROM campaigns ORDER BY (status = 'active') DESC, ad_spend DESC, created_at DESC, id DESC");
        } else {
            // Telecallers only see campaigns having leads assigned to them
            [rows] = await db.query(`
                SELECT DISTINCT c.*
                FROM campaigns c
                JOIN leads l ON TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(c.tag_line, '\\n', ''), '\\r', ''))
                WHERE l.assigned_to = ?
                ORDER BY c.created_at DESC
            `, [userId]);
        }
        res.json(rows);
    } catch (err) {
        console.error('Error fetching campaigns:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

exports.updateCampaign = async (req, res) => {
    try {
        await ensureCampaignMetaColumn();
        const { id } = req.params;
        const { campaign_id, meta_campaign_id, tag_line, product_name, status, ad_spend, auto_replies } = req.body;
        
        // Fetch existing campaign to preserve values not sent in payload
        const [existing] = await db.query('SELECT * FROM campaigns WHERE id = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }
        const currentCampaign = existing[0];
        
        const finalCampaignId = campaign_id !== undefined ? campaign_id : currentCampaign.campaign_id;
        const finalMetaId = meta_campaign_id !== undefined ? meta_campaign_id : currentCampaign.meta_campaign_id;
        const finalTagLine = tag_line !== undefined ? tag_line : currentCampaign.tag_line;
        const finalProductName = product_name !== undefined ? product_name : currentCampaign.product_name;
        const finalStatus = status !== undefined ? status : currentCampaign.status;
        const finalAdSpend = ad_spend !== undefined ? ad_spend : currentCampaign.ad_spend;
        
        let finalReplies;
        if (auto_replies !== undefined) {
            finalReplies = await processAutoReplies(finalCampaignId, auto_replies);
        } else {
            finalReplies = currentCampaign.auto_replies;
        }

        const [result] = await db.query(
            'UPDATE campaigns SET campaign_id = ?, meta_campaign_id = ?, tag_line = ?, product_name = ?, status = ?, ad_spend = ?, auto_replies = ? WHERE id = ?',
            [finalCampaignId, finalMetaId, finalTagLine, finalProductName, finalStatus, finalAdSpend, finalReplies, id]
        );
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        let chatbot_nodes_synced = 0;
        if (finalCampaignId !== currentCampaign.campaign_id || finalTagLine !== currentCampaign.tag_line) {
            chatbot_nodes_synced = await syncChatbotFlowsOnCampaignUpdate(currentCampaign.campaign_id, finalCampaignId, finalTagLine, id);
        }
        
        res.json({ message: 'Campaign updated', chatbot_nodes_synced });
    } catch (err) {
        console.error('Error updating campaign:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

exports.getMetaCampaigns = async (req, res) => {
    try {
        await ensureCampaignMetaColumn();
        const campaigns = await fetchMetaCampaignsWithDetails();
        res.json({ success: true, campaigns });
    } catch (err) {
        console.error('Error fetching Meta campaigns:', err);
        res.status(500).json({ success: false, error: err.message || 'Failed to fetch Meta campaigns' });
    }
};

exports.syncCampaignsFromMeta = async (req, res) => {
    try {
        await ensureCampaignMetaColumn();
        const metaList = await fetchMetaCampaignsWithDetails();
        const [existingRows] = await db.query('SELECT * FROM campaigns');

        let created = 0;
        let updated = 0;
        let chatbotNodesSynced = 0;

        const normTag = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const genericTag = (s) => {
            const t = normTag(s);
            return !t || t === 'chat with us' || t === 'sgb agro industries' || t === 'sri gowri bharagava' || t === 'sgb pvt ltd' || t === 'sgb pvt ltd koppa';
        };

        for (const m of metaList) {
            const mTagNorm = normTag(m.tag_line);
            const matchById = existingRows.find(r =>
                (r.meta_campaign_id && r.meta_campaign_id === m.meta_id) ||
                r.campaign_id === m.meta_id ||
                (r.campaign_id && r.campaign_id.trim().toLowerCase() === m.name.trim().toLowerCase())
            );
            const matchByTag = (!genericTag(m.tag_line))
                ? existingRows.find(r => !r.meta_campaign_id && normTag(r.tag_line) === mTagNorm)
                : null;

            const match = matchByTag || matchById;

            if (match) {
                // If an old manual row matched by tag_line AND a duplicate synced row already exists, remove the duplicate synced row
                if (matchByTag && matchById && matchById.id !== matchByTag.id) {
                    await db.query('DELETE FROM campaigns WHERE id = ?', [matchById.id]);
                }

                const oldCid = match.campaign_id;
                const newCid = m.meta_id;
                const newProduct = (match.product_name && match.product_name.trim()) ? match.product_name : m.product_name;
                const newSpend = m.ad_spend > 0 ? m.ad_spend : match.ad_spend;
                const newMetaStatus = m.effective_status || 'PAUSED';
                // If Meta Status is OFF (not ACTIVE), automatically set CRM Status to 'deactive' (OFF)
                const newCrmStatus = (newMetaStatus !== 'ACTIVE') ? 'deactive' : (match.status || 'active');
                const shouldUpdateTag = !match.tag_line || genericTag(match.tag_line) || match.tag_line === m.name || match.tag_line === match.meta_campaign_name;
                const newTag = (shouldUpdateTag && m.tag_line && !genericTag(m.tag_line)) ? m.tag_line : (match.tag_line || m.tag_line);

                const toMysqlDt = (iso) => {
                    if (!iso) return null;
                    const d = new Date(iso);
                    return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace('T', ' ');
                };
                const metaCreatedDt = toMysqlDt(m.created_time);
                const metaStopDt = toMysqlDt(m.stop_time);

                await db.query(
                    'UPDATE campaigns SET campaign_id = ?, meta_campaign_id = ?, meta_campaign_name = ?, tag_line = ?, product_name = ?, ad_spend = ?, meta_created_time = ?, meta_stop_time = ?, status = ?, meta_status = ? WHERE id = ?',
                    [newCid, m.meta_id, m.name, newTag, newProduct, newSpend, metaCreatedDt, metaStopDt, newCrmStatus, newMetaStatus, match.id]
                );

                if (oldCid !== newCid || newTag !== match.tag_line) {
                    chatbotNodesSynced += await syncChatbotFlowsOnCampaignUpdate(oldCid, newCid, newTag, match.id);
                }
                updated++;
            } else {
                const toMysqlDt = (iso) => {
                    if (!iso) return null;
                    const d = new Date(iso);
                    return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 19).replace('T', ' ');
                };
                await db.query(
                    'INSERT INTO campaigns (campaign_id, meta_campaign_id, meta_campaign_name, tag_line, product_name, status, meta_status, ad_spend, meta_created_time, meta_stop_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [m.meta_id, m.meta_id, m.name, m.tag_line, m.product_name, m.crm_status, m.effective_status || 'PAUSED', m.ad_spend, toMysqlDt(m.created_time), toMysqlDt(m.stop_time)]
                );
                created++;
            }
        }

        res.json({
            success: true,
            message: `Synced ${metaList.length} Meta campaigns (${created} added, ${updated} updated, ${chatbotNodesSynced} chatbot flows synced).`,
            created,
            updated,
            chatbotNodesSynced,
            totalMeta: metaList.length
        });
    } catch (err) {
        console.error('Error syncing Meta campaigns:', err);
        res.status(500).json({ success: false, error: err.message || 'Failed to sync Meta campaigns' });
    }
};

exports.deleteCampaign = async (req, res) => {
    try {
        const { id } = req.params;
        
        const [result] = await db.query('DELETE FROM campaigns WHERE id = ?', [id]);
        
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Campaign not found' });
        }
        
        res.json({ message: 'Campaign deleted' });
    } catch (err) {
        console.error('Error deleting campaign:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

exports.getCampaignLeads = async (req, res) => {
    try {
        const { id } = req.params;
        const { month, year } = req.query;

        const [campRows] = await db.query('SELECT id, campaign_id, tag_line, product_name, ad_spend, status FROM campaigns WHERE id = ?', [id]);
        if (!campRows.length) {
            return res.status(404).json({ success: false, message: 'Campaign not found' });
        }
        const campaign = campRows[0];

        const conds = [`(
            TRIM(REPLACE(REPLACE(l.first_message, '\\n', ''), '\\r', '')) = TRIM(REPLACE(REPLACE(?, '\\n', ''), '\\r', ''))
            OR l.lead_id IN (SELECT lead_id FROM lead_campaign_clicks WHERE campaign_id = ?)
        )`];
        const params = [campaign.tag_line || '', campaign.id];

        if (month) {
            conds.push('MONTH(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = ?');
            params.push(Number(month));
        }
        if (year) {
            conds.push('YEAR(DATE_ADD(l.created_at, INTERVAL 330 MINUTE)) = ?');
            params.push(Number(year));
        }

        const [leads] = await db.query(`
            SELECT
                l.lead_id,
                DATE_FORMAT(DATE_ADD(l.created_at, INTERVAL 330 MINUTE), '%Y-%m-%d %h:%i %p') AS lead_date,
                l.customer_name,
                l.phone_number,
                l.district,
                l.state,
                l.village,
                l.taluk,
                l.pincode,
                l.status,
                l.source,
                l.interested_product,
                l.first_message,
                u.name AS assigned_to_name
            FROM leads l
            LEFT JOIN users u ON l.assigned_to = u.user_id
            WHERE ${conds.join(' AND ')}
            ORDER BY l.created_at DESC
        `, params);

        res.json({ success: true, campaign, leads });
    } catch (err) {
        console.error('Error fetching campaign leads:', err);
        res.status(500).json({ success: false, message: 'Failed to fetch campaign leads' });
    }
};


