const whatsappService = require('../services/whatsapp.service');
const messageService = require('../services/message.service');
const logger = require('../utils/whatsappLogger');
const { normalizePhone, formatForWhatsApp } = require('../utils/phoneUtils');
const pool = require('../config/db');
const deliveryNotifier = require('../utils/deliveryNotifier');

/**
 * Handles Meta/WhatsApp Webhook Verification (GET)
 */
const verifyWebhook = (req, res) => {
  const verifyToken = process.env.VERIFY_TOKEN;
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === verifyToken) {
      logger.info('Webhook verified successfully!');
      res.status(200).send(challenge);
    } else {
      logger.error('Verification failed: Inconsistent token or mode.');
      res.sendStatus(403);
    }
  } else {
    res.sendStatus(403);
  }
};

// Message deduplication cache to prevent Meta webhook retries from triggering duplicate auto-replies
const processedMsgIds = new Set();

/**
 * Handles incoming WhatsApp Message Events (POST)
 */
const receiveMessage = async (req, res) => {
  const body = req.body;

  // Acknowledge Meta webhook immediately to prevent Meta from retrying and causing duplicate messages
  if (body.object === 'whatsapp_business_account') {
    res.status(200).send('EVENT_RECEIVED');
  } else {
    return res.sendStatus(404);
  }

  if (!body.entry) return;

  try {
    for (const entry of body.entry) {
      for (const change of (entry.changes || [])) {
        const value = change.value;

        // Handle message statuses (sent, delivered, read, failed)
        if (value.statuses) {
          for (const statusObj of value.statuses) {
            const { id, status, errors } = statusObj;
            let errorReason = null;
            if (status === 'failed' || errors) {
              errorReason = errors?.[0]?.error_data?.details || errors?.[0]?.message || errors?.[0]?.title || 'Delivery failed';
              logger.error(`[WhatsApp Status Webhook] Message ${id} FAILED: ${JSON.stringify(statusObj)}`);
            }
            try {
              await messageService.updateMessageStatus(id, status, errorReason);
              logger.info(`Message ${id} status updated to ${status}`);
              if (status === 'delivered' || status === 'read') {
                deliveryNotifier.emit(`delivered:${id}`, status);
              }
            } catch (err) {
              logger.error(`Failed to update message status for ${id}:`, err.message);
            }
          }
        }

        if (!value.messages) continue;

        for (const msg of value.messages) {
          // Deduplicate incoming messages using Meta message ID
          if (msg.id) {
            if (processedMsgIds.has(msg.id)) {
              logger.info(`Duplicate Meta message ID ${msg.id} ignored.`);
              continue;
            }
            processedMsgIds.add(msg.id);
            // Limit cache size to prevent memory leak (keep last 5000 message IDs)
            if (processedMsgIds.size > 5000) {
              const firstVal = processedMsgIds.values().next().value;
              processedMsgIds.delete(firstVal);
            }
          }

          const fromNumber = normalizePhone(msg.from);
          const timestamp = msg.timestamp;

          let inputText = '';
          let mediaBuffer = null;
          let mimeType = null;
          let parsedFlowData = null;
          let locationUrl = null;
          let reactionEmoji = null;
          let replyToChatId = null;

          // Check if this incoming message is a reply to another message
          if (msg.context && msg.context.id) {
            try {
              const [parentRows] = await pool.query('SELECT chat_id FROM chat_messages WHERE message_id = ? LIMIT 1', [msg.context.id]);
              if (parentRows.length > 0) {
                replyToChatId = parentRows[0].chat_id;
              }
            } catch (pErr) {
              logger.error('Error fetching parent message context:', pErr.message);
            }
          }

          // 1. Parse Input Type
          if (msg.type === 'text') {
            inputText = msg.text.body;
          } else if (msg.type === 'interactive') {
            const interactive = msg.interactive;
            if (interactive.type === 'nfm_reply' && interactive.nfm_reply?.response_json) {
              try {
                parsedFlowData = typeof interactive.nfm_reply.response_json === 'string'
                  ? JSON.parse(interactive.nfm_reply.response_json)
                  : interactive.nfm_reply.response_json;
                
                const name = parsedFlowData.name || parsedFlowData.customer_name || '';
                const addr = parsedFlowData.street
                    ? [parsedFlowData.street, parsedFlowData.area, parsedFlowData.landmark, parsedFlowData.taluk].filter(Boolean).join(', ')
                    : (parsedFlowData.delivery_address || '');
                const pin = parsedFlowData.pincode || '';
                inputText = `Name: ${name}\nAddress: ${addr}\nPIN: ${pin}\nConfirmed: Yes`;
                logger.info(`Received native WhatsApp Flow submission for ${fromNumber}: ${name}, ${addr}, ${pin}`);

                // Save structured address into leads + decision_engine_state
                if (parsedFlowData.street || parsedFlowData.pincode) {
                    const last10 = String(fromNumber).replace(/\D/g, '').slice(-10);
                    pool.query(
                        'SELECT lead_id, decision_engine_state FROM leads WHERE phone_number LIKE ? ORDER BY lead_id DESC LIMIT 1',
                        [`%${last10}`]
                    ).then(async ([[leadRow]]) => {
                        if (!leadRow) return;
                        let st = {};
                        try { st = typeof leadRow.decision_engine_state === 'string' ? JSON.parse(leadRow.decision_engine_state || '{}') : (leadRow.decision_engine_state || {}); } catch (e) {}
                        st.address = {
                            name: parsedFlowData.name || '',
                            mobile_number: parsedFlowData.mobile_number || last10,
                            street: parsedFlowData.street || '',
                            area: parsedFlowData.area || '',
                            landmark: parsedFlowData.landmark || '',
                            taluk: parsedFlowData.taluk || '',
                            district: parsedFlowData.district || '',
                            state: parsedFlowData.state || 'Karnataka',
                            pincode: parsedFlowData.pincode || ''
                        };
                        await pool.query(
                            `UPDATE leads SET customer_name = COALESCE(NULLIF(?, ''), customer_name),
                             address = ?, state = COALESCE(NULLIF(?, ''), state),
                             district = COALESCE(NULLIF(?, ''), district),
                             taluk = COALESCE(NULLIF(?, ''), taluk),
                             pincode = COALESCE(NULLIF(?, ''), pincode),
                             decision_engine_state = ? WHERE lead_id = ?`,
                            [name, addr, parsedFlowData.state || '', parsedFlowData.district || '', parsedFlowData.taluk || '', pin, JSON.stringify(st), leadRow.lead_id]
                        );
                        const io = req.app?.get('io') || global.io;
                        if (io) io.emit('lead_address_updated', { lead_id: leadRow.lead_id, address: st.address });
                        if (leadRow.assigned_to) {
                            try {
                                const fcmService = require('../services/fcm.service');
                                if (typeof fcmService.sendToUser === 'function') {
                                    fcmService.sendToUser(
                                        leadRow.assigned_to,
                                        'Address Submitted!',
                                        `${name || 'Customer'} filled delivery address. Tap to review & confirm order.`,
                                        { type: 'lead_address_submitted', lead_id: String(leadRow.lead_id) }
                                    ).catch(() => {});
                                }
                            } catch (_) {}
                        }
                    }).catch(err => logger.error('Failed to save Flow address to lead:', err.message));
                }
              } catch (e) {
                logger.error('Failed to parse Flow response_json:', e.message);
                inputText = interactive.nfm_reply.body || 'Flow submitted';
              }
            } else {
              inputText = interactive.button_reply?.title || interactive.list_reply?.title || 'Interactive response';
            }
          } else if (['image', 'document', 'audio', 'video', 'sticker', 'voice'].includes(msg.type)) {
            const mediaId = msg[msg.type]?.id;
            const caption = msg[msg.type]?.caption || '';
            inputText = caption || '';
            mimeType = msg[msg.type]?.mime_type || null;

            if (mediaId) {
              try {
                const media = await whatsappService.downloadMedia(mediaId);
                mediaBuffer = media.buffer;
                if (media.mimeType) mimeType = media.mimeType;
              } catch (mediaErr) {
                logger.error(`Failed to download incoming media ${mediaId}:`, mediaErr.message);
              }
            }
          } else if (msg.type === 'reaction') {
            const reactionData = msg.reaction || {};
            const targetMessageId = reactionData.message_id;
            const emoji = reactionData.emoji || '';
            reactionEmoji = emoji || null;

            inputText = emoji ? `Reacted ${emoji}` : 'Removed reaction';

            // Find target message and update its reaction column
            if (targetMessageId) {
              try {
                const [targetRows] = await pool.query('SELECT chat_id FROM chat_messages WHERE message_id = ? LIMIT 1', [targetMessageId]);
                if (targetRows.length > 0) {
                  replyToChatId = targetRows[0].chat_id;
                  await pool.query('UPDATE chat_messages SET reaction = ? WHERE chat_id = ?', [emoji || null, replyToChatId]);
                  logger.info(`Updated reaction "${emoji}" on message chat_id ${replyToChatId}`);
                }
              } catch (reErr) {
                logger.error('Error updating reaction on parent message:', reErr.message);
              }
            }
          } else if (msg.type === 'location') {
            const loc = msg.location || {};
            const lat = loc.latitude;
            const lng = loc.longitude;
            const locName = loc.name || '';
            const locAddress = loc.address || '';
            const mapsUrl = loc.url || (lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : '');
            locationUrl = mapsUrl;

            const details = [locName, locAddress].filter(Boolean).join(', ');
            inputText = details ? `📍 ${details}\n${mapsUrl}` : (mapsUrl || `📍 Location: ${lat}, ${lng}`);
          } else {
            inputText = `Media/Other type: ${msg.type}`;
          }

          try {
            // 2. Store as Lead (Requirement: Any message creates/updates a lead)
            await messageService.storeMessageAsLead(fromNumber, inputText);

            // 2b. Record Meta Ad Referral / Multi-Campaign Click (if referral or campaign tagline)
            if (msg.type !== 'reaction') {
              await messageService.recordCampaignClick(fromNumber, inputText, msg.referral || null);
            }

            // 3. Log to Chat History (pass msg.id as the messageId parameter, and replyToChatId)
            const mediaPayload = msg.type === 'location' ? locationUrl : mediaBuffer;
            await messageService.logChatMessage(fromNumber, 'incoming', msg.type, inputText, mediaPayload, mimeType, null, msg.id, 'sent', replyToChatId, 0, null, reactionEmoji);

            // 3b. Trigger Chatbot Flow Engine (Skip for reactions)
            if (msg.type !== 'reaction') {
              try {
                const FlowEngine = require('../services/FlowEngine');
                let mediaUrl = null;
                if (msg.type && ['image', 'document', 'audio', 'video'].includes(msg.type)) {
                  mediaUrl = `https://graph.facebook.com/v21.0/${msg[msg.type].id}`;
                } else if (msg.type === 'location') {
                  mediaUrl = locationUrl;
                }
                await FlowEngine.handleMessage(fromNumber, inputText, mediaUrl, {
                  msgType: msg.type,
                  mimeType,
                  mediaBuffer,
                  messageId: msg.id,
                  mediaId: msg[msg.type]?.id,
                  flowData: parsedFlowData
                });
              } catch (err) {
                logger.error(`FlowEngine execution failed for ${fromNumber}:`, err.message);
              }
            }
            // 4. Campaign Auto-Replies Check (ONLY for ACTIVE campaigns)
            logger.info(`Message received from ${fromNumber}: ${inputText}`);

            if (!global._activeCampaignsCache || (Date.now() - (global._activeCampaignsCacheTime || 0) > 60000)) {
              try {
                const [campaignRows] = await pool.query('SELECT * FROM campaigns WHERE status = "active" AND auto_replies IS NOT NULL AND auto_replies != \'[]\' ORDER BY id DESC');
                global._activeCampaignsCache = campaignRows;
                global._activeCampaignsCacheTime = Date.now();
              } catch (cErr) {
                logger.error('Error fetching active campaigns cache:', cErr.message);
              }
            }
            const campaigns = global._activeCampaignsCache || [];
            let matchedCampaign = null;

            if (inputText) {
              const normalizedInput = inputText.toLowerCase().trim();
              for (const campaign of campaigns) {
                if (campaign.tag_line) {
                  const tagLine = campaign.tag_line.toLowerCase().trim();
                  // STRICT EXACT MATCH ONLY: message must equal campaign tag_line exactly
                  if (tagLine && normalizedInput === tagLine) {
                    matchedCampaign = campaign;
                    break;
                  }
                }
              }
            }

            if (matchedCampaign && matchedCampaign.auto_replies) {
              logger.info(`Matched ACTIVE campaign ${matchedCampaign.campaign_id} (ID: ${matchedCampaign.id}) for number ${fromNumber}`);
              let autoReplies = [];
              try {
                autoReplies = typeof matchedCampaign.auto_replies === 'string' ? JSON.parse(matchedCampaign.auto_replies) : matchedCampaign.auto_replies;
              } catch (e) {
                logger.error(`Error parsing auto_replies for campaign ${matchedCampaign.campaign_id}:`, e.message);
              }

              if (Array.isArray(autoReplies)) {
                for (const reply of autoReplies) {
                  try {
                    if (reply.type === 'text') {
                      await whatsappService.sendMessage(formatForWhatsApp(fromNumber), reply.content, null, -2);
                    } else if (reply.type === 'image' || reply.type === 'video') {
                      if (reply.url) {
                        await whatsappService.sendMediaMessage(formatForWhatsApp(fromNumber), reply.url, reply.type, reply.caption, null, -2);
                      }
                    }

                    // Pacing delay (1.5s) so media messages arrive cleanly in order
                    await new Promise(resolve => setTimeout(resolve, 1500));
                  } catch (sendErr) {
                    logger.error(`Error sending campaign auto-reply to ${fromNumber}:`, sendErr.message);
                  }
                }
              }
            }

            // Automatically mark handled customer messages as read (unless human handoff is needed)
            try {
              await messageService.markHandledByChatbot(fromNumber);
            } catch (handledErr) {
              logger.warn(`Error marking handled messages by chatbot for ${fromNumber}:`, handledErr.message);
            }

          } catch (err) {
            logger.error(`Error processing message from ${fromNumber}:`, err.message);
          }
        }
      }
    }
  } catch (err) {
    logger.error('Error handling webhook event:', err.message);
  }
};

/**
 * Internal API: Get all customers with their last message info
 */
const getCustomers = async (req, res) => {
  try {
    const options = {
      limit: req.query.limit,
      page: req.query.page,
      search: req.query.search,
      tab: req.query.tab
    };
    const customers = await messageService.getAllChatCustomers(req.user, options);
    res.json(customers);
  } catch (err) {
    logger.error('API Error (getCustomers):', err.message);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
};

/**
 * Internal API: Get chat history for a specific customer
 */
const getHistory = async (req, res) => {
  const phone = normalizePhone(req.params.phone);
  try {
    const history = await messageService.getChatHistory(phone, req.user);
    res.json(history);
  } catch (err) {
    logger.error('API Error (getHistory):', err.message);
    res.status(500).json({ error: 'Failed to fetch chat history' });
  }
};

/**
 * Internal API: Send a manual reply from the agent (supports text and media)
 */
const sendReply = async (req, res) => {
  const { phone, message, mediaData, mimeType, reply_to_chat_id, is_forwarded, quick_reply_shortcut, quick_reply_name } = req.body;
  const staffUserId = req.user ? (req.user.id || req.user.user_id) : null;
  const qrName = quick_reply_shortcut || quick_reply_name || null;

  if (!phone || (!message && !mediaData)) {
    return res.status(400).json({ error: 'Phone and either message or media are required' });
  }

  try {
    // Retrieve the Meta message ID to quote/reply to the message on WhatsApp
    let cleanReplyToChatId = (reply_to_chat_id && !isNaN(parseInt(reply_to_chat_id))) ? parseInt(reply_to_chat_id) : null;
    let replyToMessageId = null;
    if (cleanReplyToChatId) {
      const [replyRows] = await pool.query('SELECT message_id FROM chat_messages WHERE chat_id = ?', [cleanReplyToChatId]);
      if (replyRows.length > 0) {
        replyToMessageId = replyRows[0].message_id;
      }
    }

    // Determine type: text vs media
    const category = mimeType ? (mimeType.startsWith('image') ? 'image' : (mimeType.startsWith('video') ? 'video' : (mimeType.startsWith('audio') ? 'audio' : 'document'))) : null;

    // 1. Handle Media Sending
    let sendResult = null;
    if (mediaData && category) {
      let mediaId;
      let mediaBuffer = null;
      if (typeof mediaData === 'string' && (mediaData.startsWith('http') || mediaData.startsWith('/api/media/') || mediaData.includes('quick-replies/') || mediaData.includes('chats/'))) {
        mediaId = mediaData;
      } else if (typeof mediaData === 'string' && mediaData.includes(',')) {
        const base64Data = mediaData.split(',')[1];
        mediaBuffer = Buffer.from(base64Data, 'base64');
        mediaId = await whatsappService.uploadMedia(mediaBuffer, mimeType, category, message || 'file');
      } else if (typeof mediaData === 'string') {
        mediaBuffer = Buffer.from(mediaData, 'base64');
        mediaId = await whatsappService.uploadMedia(mediaBuffer, mimeType, category, message || 'file');
      } else if (Buffer.isBuffer(mediaData)) {
        mediaBuffer = mediaData;
        mediaId = await whatsappService.uploadMedia(mediaBuffer, mimeType, category, message || 'file');
      }

      const waPhone = formatForWhatsApp(phone);
      sendResult = await whatsappService.sendMediaMessage(waPhone, mediaId, category, message, replyToMessageId, staffUserId, mediaBuffer, mimeType, qrName, cleanReplyToChatId);
    }
    // 2. Handle Text Sending
    else if (message) {
      const waPhone = formatForWhatsApp(phone);
      sendResult = await whatsappService.sendMessage(waPhone, message, replyToMessageId, staffUserId, qrName, cleanReplyToChatId);
    }

    const waMessageId = sendResult?.messages?.[0]?.id || null;

    // Auto-pause active chatbot session when human agent sends a manual reply
    try {
      const FlowEngine = require('../services/FlowEngine');
      await FlowEngine.pauseSessionForAgent(phone);
    } catch (pauseErr) {
      console.warn('Auto bot pause error:', pauseErr.message);
    }

    // Automatically mark previous incoming customer messages as read upon human executive reply
    try {
      await messageService.markMessagesAsRead(phone);
    } catch (readErr) {
      logger.warn('Error marking messages as read on reply:', readErr.message);
    }

    res.json({ success: true, waMessageId, status: 'sent' });
  } catch (err) {
    logger.error('API Error (sendReply):', err);
    res.status(500).json({ error: 'Failed to send message: ' + err.message, stack: err.stack });
  }
};

/**
 * Internal API: Serve media data from the database
 */
const getMedia = async (req, res) => {
  const { chatId } = req.params;
  try {
    const db = require('../config/db');
    const [rows] = await db.execute('SELECT media_data, media_url, mime_type FROM chat_messages WHERE chat_id = ?', [chatId]);
    if (rows.length === 0) {
      return res.status(404).send('Media not found');
    }

    const { media_data, media_url, mime_type } = rows[0];

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    // Priority 1: Cloudflare R2 / Storage Service
    if (media_url) {
      const storageService = require('../services/storage.service');
      const key = storageService.extractKeyFromUrl(media_url);
      try {
        const r2Data = await storageService.downloadObject({ key });
        res.setHeader('Content-Type', r2Data.contentType || mime_type || 'application/octet-stream');
        res.setHeader('Content-Length', r2Data.contentLength);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(r2Data.buffer);
      } catch (r2Err) {
        logger.warn(`R2 fetch failed for key '${key}', attempting fallback redirect: ${r2Err.message}`);
        if (media_url.startsWith('http') && !media_url.includes('.r2.cloudflarestorage.com')) {
          return res.redirect(media_url);
        }
      }
    }

    // Priority 2: Database BLOB (Legacy)
    if (media_data) {
      res.setHeader('Content-Type', mime_type || 'application/octet-stream');
      return res.send(media_data);
    }

    res.status(404).send('Media content is empty');
  } catch (err) {
    logger.error('API Error (getMedia):', err.message);
    res.status(500).send('Error retrieving media');
  }
};

/**
 * Public Streamer: Fetch & stream media from Meta Graph API using WhatsApp Cloud Token
 */
const getMetaMedia = async (req, res) => {
  try {
    const { mediaId } = req.params;
    if (!mediaId) return res.status(400).send('Missing media ID');

    const cleanId = String(mediaId).split('/').pop().replace(/\D/g, '');
    if (!cleanId) return res.status(400).send('Invalid media ID');

    const whatsappService = require('../services/whatsapp.service');
    const { buffer, mimeType } = await whatsappService.downloadMedia(cleanId);

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Content-Type', mimeType || 'image/jpeg');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (err) {
    logger.error(`Error streaming Meta media (${req.params.mediaId}):`, err.message);
    res.status(500).send('Failed to load media');
  }
};

const deleteMessage = async (req, res) => {
  try {
    const { chatId } = req.params;
    const deleteType = req.query.deleteType || req.body?.deleteType || 'for_me';

    if (deleteType === 'for_everyone') {
      const db = require('../config/db');
      const [rows] = await db.execute('SELECT chat_id, message_id, sender_type FROM chat_messages WHERE chat_id = ?', [chatId]);
      if (rows.length > 0) {
        const msg = rows[0];
        if (msg.message_id) {
          try {
            await whatsappService.deleteMessageForEveryone(msg.message_id);
          } catch (waErr) {
            logger.warn(`Could not delete message on WhatsApp API: ${waErr.message}`);
          }
        }
      }
    }

    await messageService.deleteChatMessage(chatId);
    res.json({ success: true, message: deleteType === 'for_everyone' ? 'Message deleted for everyone' : 'Message deleted for me' });
  } catch (err) {
    logger.error(`Error deleting message ${req.params.chatId}:`, err.message);
    res.status(500).json({ error: 'Failed to delete message' });
  }
};

const getQuickReplies = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM whatsapp_quick_replies ORDER BY shortcut ASC');
    const storageService = require('../services/storage.service');
    const processedRows = rows.map(row => {
      if (row.media_url) {
        try {
          const parsed = JSON.parse(row.media_url);
          if (Array.isArray(parsed)) {
            const formatted = parsed.map(url => {
              if (!url) return url;
              if (url.startsWith('/api/media/')) return url;
              const key = storageService.extractKeyFromUrl(url);
              return `/api/media/${key}`;
            });
            return { ...row, media_url: JSON.stringify(formatted) };
          }
        } catch (e) {}
      }
      return row;
    });
    res.json(processedRows);
  } catch (err) {
    logger.error('Error fetching quick replies:', err.message);
    res.status(500).json({ error: 'Failed to fetch quick replies' });
  }
};

const saveQuickReply = async (req, res) => {
  try {
    const { id, shortcut, message, mediaData, mimeType } = req.body;
    const cleanShortcut = String(shortcut || '')
      .trim()
      .toLowerCase()
      .replace(/^\/+/, '')
      .replace(/[^a-z0-9_-]/g, '');

    if (!cleanShortcut) {
      return res.status(400).json({ error: 'Shortcut is required' });
    }

    let mediaUrl = null;
    let mediaType = null;

    if (mediaData !== undefined) {
      const storageService = require('../services/storage.service');
      const dataArray = Array.isArray(mediaData) ? mediaData : (mediaData ? [mediaData] : []);
      const typeArray = Array.isArray(mimeType) ? mimeType : (mimeType ? [mimeType] : []);

      let uploadedUrls = [];
      let mappedTypes = [];

      for (let i = 0; i < dataArray.length; i++) {
        const mData = dataArray[i];
        if (!mData || typeof mData !== 'string') continue;
        const mType = typeArray[i] || 'application/octet-stream';
        const typeStr = String(mType).toLowerCase();
        const normalizedType = typeStr.startsWith('image') ? 'image' :
          typeStr.startsWith('video') ? 'video' :
            typeStr.startsWith('audio') ? 'audio' : 'document';

        // Check if this is an existing media URL/path (not a base64 data URI)
        const isBase64 = mData.startsWith('data:') || mData.includes(';base64,');
        if (!isBase64) {
          uploadedUrls.push(mData.trim());
          mappedTypes.push(normalizedType);
          continue;
        }

        // It is a newly uploaded base64 data string
        const base64Data = mData.includes(',') ? mData.split(',')[1] : mData;
        const buffer = Buffer.from(base64Data, 'base64');
        let extension = 'bin';
        if (mType.includes('/')) {
          extension = mType.split('/')[1].split(';')[0].trim();
        } else if (mType) {
          extension = mType.trim();
        }
        if (extension === 'jpeg') extension = 'jpg';
        if (!extension || extension === 'octet-stream') {
          extension = normalizedType === 'image' ? 'jpg' :
            normalizedType === 'video' ? 'mp4' :
              normalizedType === 'audio' ? 'mp3' : 'bin';
        }

        const fileName = `quick-replies/${Date.now()}-${cleanShortcut}-${i}.${extension}`;

        const uploadResult = await storageService.uploadObject({
          key: fileName,
          body: buffer,
          contentType: mType
        });

        uploadedUrls.push(uploadResult.publicUrl || `/api/media/${fileName}`);
        mappedTypes.push(normalizedType);
      }

      mediaUrl = JSON.stringify(uploadedUrls);
      mediaType = JSON.stringify(mappedTypes);
    }

    if (id) {
      if (mediaData !== undefined) {
        await pool.query('UPDATE whatsapp_quick_replies SET shortcut=?, message=?, media_url=?, media_type=? WHERE id=?', [cleanShortcut, message, mediaUrl, mediaType, id]);
        res.json({ id: Number(id), shortcut: cleanShortcut, message, media_url: mediaUrl, media_type: mediaType });
      } else {
        await pool.query('UPDATE whatsapp_quick_replies SET shortcut=?, message=? WHERE id=?', [cleanShortcut, message, id]);
        const [rows] = await pool.query('SELECT * FROM whatsapp_quick_replies WHERE id=?', [id]);
        res.json(rows[0]);
      }
    } else {
      const [result] = await pool.query('INSERT INTO whatsapp_quick_replies (shortcut, message, media_url, media_type) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE message=VALUES(message), media_url=VALUES(media_url), media_type=VALUES(media_type)', [cleanShortcut, message, mediaUrl || '[]', mediaType || '[]']);
      res.json({ id: result.insertId, shortcut: cleanShortcut, message, media_url: mediaUrl || '[]', media_type: mediaType || '[]' });
    }
  } catch (err) {
    logger.error('Error saving quick reply:', err.message);
    res.status(500).json({ error: 'Failed to save quick reply' });
  }
};

const deleteQuickReply = async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM whatsapp_quick_replies WHERE id=?', [id]);
    res.json({ success: true, waMessageId, status: 'sent' });
  } catch (err) {
    logger.error('Error deleting quick reply:', err.message);
    res.status(500).json({ error: 'Failed to delete quick reply' });
  }
};

const markRead = async (req, res) => {
  try {
    const { phone } = req.params;
    await messageService.markMessagesAsRead(phone);
    res.json({ success: true, waMessageId, status: 'sent' });
  } catch (err) {
    logger.error('Error in markRead:', err.message);
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
};

const markUnread = async (req, res) => {
  try {
    const { phone } = req.params;
    await messageService.markMessagesAsUnread(phone);
    res.json({ success: true, waMessageId, status: 'sent' });
  } catch (err) {
    logger.error('Error in markUnread:', err.message);
    res.status(500).json({ error: 'Failed to mark messages as unread' });
  }
};

/**
 * Verify a customer's payment screenshot for Blade Protector order
 */
const verifyPayment = async (req, res) => {
  const { phone, orderId, notes } = req.body;
  const staffUserId = req.user ? (req.user.id || req.user.user_id) : null;
  const phoneTen = phone ? String(phone).replace(/\D/g, '').slice(-10) : '';

  try {
    // 1. Update orders table
    if (orderId) {
      await pool.query(
        'UPDATE orders SET order_status = "confirmed", balance_amount = 0, advance_amount = total_amount, updated_at = NOW() WHERE order_id = ?',
        [orderId]
      );
    } else if (phoneTen) {
      await pool.query(
        'UPDATE orders SET order_status = "confirmed", balance_amount = 0, advance_amount = total_amount, updated_at = NOW() WHERE purchase_source = "whatsapp_chatbot" AND phone LIKE ? AND order_status = "in_review"',
        [`%${phoneTen}`]
      );
    }

    // 2. Update chatbot_sessions: complete session and clear handoff flags
    if (phoneTen) {
      const [sessions] = await pool.query(
        'SELECT session_id, variables FROM chatbot_sessions WHERE phone LIKE ? ORDER BY session_id DESC LIMIT 1',
        [`%${phoneTen}`]
      );
      if (sessions.length > 0) {
        let vars = {};
        try {
          vars = typeof sessions[0].variables === 'string' ? JSON.parse(sessions[0].variables) : (sessions[0].variables || {});
        } catch (e) {}
        vars.payment_verification_status = 'verified';
        vars.payment_verified_at = new Date().toISOString();
        vars.payment_verified_by = staffUserId;
        vars.payment_verified_notes = notes || null;
        vars.needs_payment_verification = false;
        delete vars.is_call_support;
        delete vars.call_support_requested;
        delete vars.handoff_reason;

        await pool.query(
          'UPDATE chatbot_sessions SET status = "completed", completed_at = NOW(), paused_at = NULL, variables = ? WHERE session_id = ?',
          [JSON.stringify(vars), sessions[0].session_id]
        );
      }

      // Ensure any other active or paused sessions for this phone are also closed
      await pool.query(
        'UPDATE chatbot_sessions SET status = "completed", completed_at = NOW(), paused_at = NULL WHERE (phone LIKE ? OR phone = ?) AND (status = "paused_for_human" OR status = "active")',
        [`%${phoneTen}`, phoneTen]
      );

      // 3. Update lead status out of human_needed to converted/assigned
      await pool.query(
        'UPDATE leads SET status = CASE WHEN status = "human_needed" THEN "converted" ELSE status END WHERE phone_number LIKE ?',
        [`%${phoneTen}`]
      );
    }

    logger.info(`[Payment Verification] Verified payment for phone ${phone || phoneTen}, orderId: ${orderId}`);
    res.json({ success: true, message: 'Payment verified successfully. Order confirmed.' });
  } catch (err) {
    logger.error('Error verifying payment:', err.message);
    res.status(500).json({ error: 'Failed to verify payment', details: err.message });
  }
};

/**
 * Reject a customer's payment screenshot for Blade Protector order
 */
const rejectPayment = async (req, res) => {
  const { phone, orderId, reason } = req.body;
  const staffUserId = req.user ? (req.user.id || req.user.user_id) : null;
  const phoneTen = phone ? String(phone).replace(/\D/g, '').slice(-10) : '';

  try {
    // 1. Update orders table
    if (orderId) {
      await pool.query(
        'UPDATE orders SET order_status = "cancelled", updated_at = NOW() WHERE order_id = ?',
        [orderId]
      );
    } else if (phoneTen) {
      await pool.query(
        'UPDATE orders SET order_status = "cancelled", updated_at = NOW() WHERE purchase_source = "whatsapp_chatbot" AND phone LIKE ? AND order_status = "in_review"',
        [`%${phoneTen}`]
      );
    }

    // 2. Update chatbot_sessions: complete session and clear handoff flags
    if (phoneTen) {
      const [sessions] = await pool.query(
        'SELECT session_id, variables FROM chatbot_sessions WHERE phone LIKE ? ORDER BY session_id DESC LIMIT 1',
        [`%${phoneTen}`]
      );
      if (sessions.length > 0) {
        let vars = {};
        try {
          vars = typeof sessions[0].variables === 'string' ? JSON.parse(sessions[0].variables) : (sessions[0].variables || {});
        } catch (e) {}
        vars.payment_verification_status = 'rejected';
        vars.payment_rejected_at = new Date().toISOString();
        vars.payment_rejected_reason = reason || 'Payment screenshot rejected by staff';
        vars.payment_rejected_by = staffUserId;
        vars.needs_payment_verification = false;
        delete vars.is_call_support;
        delete vars.call_support_requested;
        delete vars.handoff_reason;

        await pool.query(
          'UPDATE chatbot_sessions SET status = "completed", completed_at = NOW(), paused_at = NULL, variables = ? WHERE session_id = ?',
          [JSON.stringify(vars), sessions[0].session_id]
        );
      }

      // Ensure any other active or paused sessions for this phone are also closed
      await pool.query(
        'UPDATE chatbot_sessions SET status = "completed", completed_at = NOW(), paused_at = NULL WHERE (phone LIKE ? OR phone = ?) AND (status = "paused_for_human" OR status = "active")',
        [`%${phoneTen}`, phoneTen]
      );

      // 3. Clear human_needed from lead
      await pool.query(
        'UPDATE leads SET status = CASE WHEN status = "human_needed" THEN "assigned" ELSE status END WHERE phone_number LIKE ?',
        [`%${phoneTen}`]
      );

      // 4. Send WhatsApp rejection message to customer
      try {
        const whatsappService = require('../services/whatsapp.service');
        const rejectMsg = `⚠️ *Payment Verification Update*\n\nYour payment screenshot could not be verified.\n*Reason:* ${reason || 'Invalid screenshot or payment not received'}.\n\nPlease send a clear payment screenshot or contact our support team.`;
        await whatsappService.sendMessage(phone || phoneTen, rejectMsg, null, -1);
      } catch (msgErr) {
        logger.error('[Payment Verification] Rejection message error:', msgErr.message);
      }
    }

    logger.info(`[Payment Verification] Rejected payment for phone ${phone || phoneTen}, orderId: ${orderId}, reason: ${reason}`);
    res.json({ success: true, message: 'Payment marked as rejected. Order cancelled.' });
  } catch (err) {
    logger.error('Error rejecting payment:', err.message);
    res.status(500).json({ error: 'Failed to reject payment', details: err.message });
  }
};

/**
 * Get summary of pending payment verifications for live floating alerts & topbar counts
 */
const getPendingPaymentSummary = async (req, res) => {
  try {
    const [countRows] = await pool.query(
      "SELECT COUNT(DISTINCT phone) AS total_pending FROM orders WHERE purchase_source = 'whatsapp_chatbot' AND order_status = 'in_review'"
    );
    const count = countRows[0] ? parseInt(countRows[0].total_pending) : 0;

    let pending = [];
    let latest = null;

    if (count > 0) {
      const [latestRows] = await pool.query(`
        SELECT 
          o.order_id,
          o.phone,
          o.customer_name,
          o.total_amount,
          o.order_status,
          o.created_at,
          o.updated_at,
          cs.variables
        FROM orders o
        LEFT JOIN (
          SELECT phone, MAX(session_id) as max_session_id
          FROM chatbot_sessions
          GROUP BY phone
        ) cs_max ON (cs_max.phone COLLATE utf8mb4_unicode_ci = o.phone COLLATE utf8mb4_unicode_ci OR cs_max.phone COLLATE utf8mb4_unicode_ci LIKE CONCAT('%', RIGHT(o.phone, 10)) COLLATE utf8mb4_unicode_ci)
        LEFT JOIN chatbot_sessions cs ON cs.session_id = cs_max.max_session_id
        WHERE o.purchase_source = 'whatsapp_chatbot' AND o.order_status = 'in_review'
        ORDER BY GREATEST(COALESCE(o.updated_at, '1970-01-01'), COALESCE(o.created_at, '1970-01-01')) DESC, o.order_id DESC
        LIMIT 10
      `);

      for (const row of latestRows) {
        let screenshotUrl = null;
        let customerName = row.customer_name || 'WhatsApp Customer';
        if (row.variables) {
          try {
            const v = typeof row.variables === 'string' ? JSON.parse(row.variables) : row.variables;
            if (v.customer_name) customerName = v.customer_name;
            screenshotUrl = v.payment_screenshot_url || null;
          } catch (e) {}
        }

        // Try getting actual image from chat_messages if available
        const phoneTen = String(row.phone || '').replace(/\D/g, '').slice(-10);
        if (phoneTen) {
          const [cmRows] = await pool.query(
            "SELECT cm.chat_id, cm.media_url FROM chat_messages cm JOIN chat_sessions cs ON cm.session_id = cs.session_id JOIN leads l ON cs.lead_id = l.lead_id WHERE (l.phone_number LIKE ? OR l.phone_number = ?) AND cm.sender_type = 'user' AND cm.message_type = 'image' ORDER BY cm.chat_id DESC LIMIT 1",
            [`%${phoneTen}`, row.phone]
          );
          if (cmRows.length > 0 && cmRows[0].media_url) {
            screenshotUrl = cmRows[0].media_url;
          }
        }

        if (screenshotUrl && screenshotUrl.includes('graph.facebook.com')) {
          const mediaId = screenshotUrl.split('/').pop().replace(/\D/g, '');
          if (mediaId) {
            screenshotUrl = `/api/whatsapp/meta-media/${mediaId}`;
          }
        }

        pending.push({
          order_id: row.order_id,
          order_number: `SGB-${row.order_id}`,
          customer_name: customerName,
          phone: row.phone,
          total_amount: parseFloat(row.total_amount) || 600,
          screenshot_url: screenshotUrl,
          created_at: row.created_at,
          updated_at: row.updated_at
        });
      }

      latest = pending.length > 0 ? pending[0] : null;
    }

    // Also include verified/marked WhatsApp payment proofs from lead_advances (deduplicated by lead_id)
    let advancesCount = 0;
    try {
      const [advRows] = await pool.query(`
        SELECT MAX(la.advance_id) as advance_id, la.lead_id, MAX(la.amount) as amount,
               MAX(la.payment_mode) as payment_mode, MAX(la.utr_number) as utr_number,
               MAX(la.screenshot_url) as screenshot_url, MAX(la.status) as status,
               MAX(la.created_at) as created_at,
               l.customer_name, l.phone_number
        FROM lead_advances la
        LEFT JOIN leads l ON la.lead_id = l.lead_id
        GROUP BY la.lead_id, l.customer_name, l.phone_number
        ORDER BY created_at DESC
        LIMIT 20
      `);
      advancesCount = advRows.length;
      for (const adv of advRows) {
        pending.push({
          advance_id: adv.advance_id,
          lead_id: adv.lead_id,
          order_id: adv.lead_id,
          order_number: `LEAD-${adv.lead_id}`,
          customer_name: adv.customer_name || 'Lead Customer',
          phone: adv.phone_number || '',
          total_amount: parseFloat(adv.amount) || 0,
          utr_number: adv.utr_number || null,
          screenshot_url: adv.screenshot_url || null,
          status: adv.status || 'verified',
          source: 'lead_advances',
          created_at: adv.created_at,
          updated_at: adv.created_at
        });
      }
      if (!latest && pending.length > 0) latest = pending[0];
    } catch (advErr) {
      logger.warn('lead_advances summary fetch skipped:', advErr.message);
    }

    res.json({
      success: true,
      count: count + advancesCount,
      pending,
      latest
    });
  } catch (err) {
    logger.error('Error fetching pending payment summary:', err.message);
    res.status(500).json({ error: 'Failed to fetch pending payment summary' });
  }
};

/**
 * Internal API: Get list of favorited phone numbers for current user
 */
const getFavorites = async (req, res) => {
  try {
    const userId = req.user ? (req.user.id || req.user.user_id) : null;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const [rows] = await pool.query(
      'SELECT phone FROM whatsapp_user_favorites WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    res.json({ favorites: rows.map(r => r.phone) });
  } catch (err) {
    logger.error('Error fetching favorites:', err.message);
    res.status(500).json({ error: 'Failed to fetch favorites' });
  }
};

/**
 * Internal API: Toggle favorite status for a phone number
 */
const toggleFavorite = async (req, res) => {
  try {
    const userId = req.user ? (req.user.id || req.user.user_id) : null;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });
    const rawPhone = req.body.phone;
    if (!rawPhone) return res.status(400).json({ error: 'Phone is required' });
    const phone = String(rawPhone).trim();

    const [existing] = await pool.query(
      'SELECT id FROM whatsapp_user_favorites WHERE user_id = ? AND phone = ?',
      [userId, phone]
    );

    if (existing.length > 0) {
      await pool.query(
        'DELETE FROM whatsapp_user_favorites WHERE user_id = ? AND phone = ?',
        [userId, phone]
      );
      return res.json({ isFavorite: false, phone });
    } else {
      await pool.query(
        'INSERT IGNORE INTO whatsapp_user_favorites (user_id, phone) VALUES (?, ?)',
        [userId, phone]
      );
      return res.json({ isFavorite: true, phone });
    }
  } catch (err) {
    logger.error('Error toggling favorite:', err.message);
    res.status(500).json({ error: 'Failed to toggle favorite' });
  }
};

/**
 * POST /api/whatsapp/react
 * Sends an emoji reaction (or removes it) on a specific WhatsApp message
 */
const sendReaction = async (req, res) => {
  const { chatId, phone, emoji } = req.body;
  const senderId = req.user ? (req.user.id || req.user.user_id || null) : null;

  if (!chatId || !phone) {
    return res.status(400).json({ error: 'chatId and phone are required' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT chat_id, message_id FROM chat_messages WHERE chat_id = ? LIMIT 1',
      [chatId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Target message not found' });
    }

    const target = rows[0];
    if (!target.message_id || !String(target.message_id).startsWith('wamid.')) {
      return res.status(400).json({ error: 'Cannot react: WhatsApp message ID is missing for this message' });
    }

    const cleanEmoji = emoji ? String(emoji).trim() : '';
    const apiRes = await whatsappService.sendReaction(phone, target.message_id, cleanEmoji);
    const metaMsgId = apiRes?.messages?.[0]?.id || null;

    await pool.query('UPDATE chat_messages SET reaction = ? WHERE chat_id = ?', [cleanEmoji || null, target.chat_id]);

    const logText = cleanEmoji ? `Reacted ${cleanEmoji}` : 'Removed reaction';
    await messageService.logChatMessage(
      phone,
      'outgoing',
      'reaction',
      logText,
      null,
      null,
      senderId,
      metaMsgId,
      'sent',
      target.chat_id,
      0,
      null,
      cleanEmoji || null
    ).catch(e => logger.error('Error logging outgoing reaction:', e.message));

    res.json({ success: true, chatId: target.chat_id, emoji: cleanEmoji || null });
  } catch (err) {
    logger.error('sendReaction error:', err.message);
    res.status(500).json({ error: err.message || 'Failed to send reaction' });
  }
};

const markMessageAsPaymentProof = async (req, res) => {
  try {
    const { chatId } = req.params;
    const [rows] = await pool.query(
      `SELECT cm.*, cs.lead_id AS session_lead_id, l.phone_number AS lead_phone
       FROM chat_messages cm
       LEFT JOIN chat_sessions cs ON cm.session_id = cs.session_id
       LEFT JOIN leads l ON cs.lead_id = l.lead_id
       WHERE cm.chat_id = ?`,
      [chatId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }
    const msg = rows[0];
    if (msg.is_payment_proof && msg.payment_proof_key) {
      const [existingProof] = await pool.query(
        'SELECT utr_number, amount FROM lead_advances WHERE screenshot_url = ? ORDER BY advance_id DESC LIMIT 1',
        [msg.payment_proof_key]
      ).catch(() => [[]]);
      if (existingProof[0]?.utr_number) {
        return res.json({
          success: true,
          alreadyMarked: true,
          proofKey: msg.payment_proof_key,
          utr_number: existingProof[0].utr_number,
          amount: existingProof[0].amount || 0,
          message: 'Already marked as payment proof'
        });
      }
    }
    const storageService = require('../services/storage.service');

    let imageBuffer = null;
    let contentType = 'image/jpeg';
    if (msg.media_url && !msg.media_url.startsWith('http')) {
      const dl = await storageService.downloadObject({ key: msg.media_url });
      imageBuffer = dl.body;
      contentType = dl.contentType || contentType;
    } else if (msg.media_url && msg.media_url.startsWith('http')) {
      const axios = require('axios');
      const resp = await axios.get(msg.media_url, { responseType: 'arraybuffer', timeout: 10000 });
      imageBuffer = Buffer.from(resp.data);
      contentType = resp.headers['content-type'] || contentType;
    }

    if (!imageBuffer) {
      return res.status(400).json({ success: false, message: 'No image media found on this message' });
    }

    const cleanPhone = String(msg.lead_phone || msg.phone_number || 'unknown').replace(/\D/g, '').slice(-10) || 'unknown';
    const ext = contentType.includes('png') ? 'png' : 'jpg';
    const proofKey = `payment-proof/${cleanPhone}/${Date.now()}_proof.${ext}`;

    await storageService.uploadObject({
      key: proofKey,
      body: imageBuffer,
      contentType,
      metadata: { chatId: String(chatId), phone: cleanPhone }
    });

    // Free local OCR via tesseract.js (no API key / no external cost)
    let utrNumber = null;
    let extractedAmount = parseFloat(req.body?.amount) || 0;
    try {
      const Tesseract = require('tesseract.js');
      const ocrResult = await Promise.race([
        Tesseract.recognize(imageBuffer, 'eng'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 6000))
      ]);
      const text = ocrResult?.data?.text || '';
      if (text) {
        const utrMatch =
          text.match(/UTR[:\s#-]*([A-Z0-9]{10,25})/i) ||
          text.match(/Transaction\s*ID[:\s#-]*([A-Z0-9]{10,30})/i) ||
          text.match(/\b(\d{12})\b/);
        if (utrMatch) {
          utrNumber = utrMatch[1].trim();
        }
        if (!extractedAmount) {
          const explicitAmt = text.match(/(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
          if (explicitAmt) {
            extractedAmount = parseFloat(explicitAmt[1].replace(/,/g, '')) || 0;
          } else {
            const fallbackAmt = text.match(/\b([0-9,]+\.[0-9]{2})\b/) || text.match(/\b([0-9]{1,3}(?:,[0-9]{3})+)\b/);
            if (fallbackAmt) {
              let rawNum = fallbackAmt[1].replace(/,/g, '');
              // Tesseract eng often misreads the ₹ glyph as a leading '2' (e.g. ₹103.84 -> 2103.84)
              if (/^2\d{3,}\.\d{2}$/.test(rawNum)) {
                rawNum = rawNum.slice(1);
              }
              extractedAmount = parseFloat(rawNum) || 0;
            }
          }
        }
      }
    } catch (ocrErr) {
      logger.warn('Local Tesseract OCR warning:', ocrErr.message);
    }

    // Link to session lead or latest lead for this phone
    let leadId = msg.session_lead_id || null;
    if (!leadId && cleanPhone !== 'unknown') {
      const [leadRows] = await pool.query(
        'SELECT lead_id FROM leads WHERE phone_number LIKE ? ORDER BY lead_id DESC LIMIT 1',
        [`%${cleanPhone}%`]
      );
      leadId = leadRows[0]?.lead_id || null;
    }

    await pool.query('ALTER TABLE lead_advances ADD COLUMN IF NOT EXISTS utr_number VARCHAR(100) NULL').catch(() => {});
    await pool.query('ALTER TABLE lead_advances ADD COLUMN IF NOT EXISTS used_in_order_id INT NULL').catch(() => {});

    if (utrNumber) {
      const cleanUtr = String(utrNumber).trim();
      if (!/^[A-Za-z0-9]{8,22}$/.test(cleanUtr)) {
        return res.status(400).json({
          success: false,
          message: `Invalid UTR format "${cleanUtr}". UTR must be 8-22 alphanumeric characters.`
        });
      }
      const [existingUtr] = await pool.query(
        'SELECT advance_id, lead_id FROM lead_advances WHERE utr_number = ? LIMIT 1',
        [cleanUtr]
      );
      if (existingUtr.length > 0) {
        return res.status(409).json({
          success: false,
          message: `Duplicate UTR #${cleanUtr} already exists (Lead #${existingUtr[0].lead_id}).`
        });
      }
    }

    if (leadId) {
      await pool.query(
        `INSERT INTO lead_advances (lead_id, amount, payment_mode, utr_number, screenshot_url, status, created_at)
         VALUES (?, ?, 'UPI', ?, ?, 'pending', NOW())`,
        [leadId, extractedAmount, utrNumber ? String(utrNumber).trim() : null, proofKey]
      );
    }

    await pool.query('ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_payment_proof TINYINT(1) DEFAULT 0').catch(() => {});
    await pool.query('ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS payment_proof_key VARCHAR(500) NULL').catch(() => {});
    await pool.query('UPDATE chat_messages SET is_payment_proof = 1, payment_proof_key = ? WHERE chat_id = ?', [proofKey, chatId]).catch(() => {});

    res.json({
      success: true,
      proofKey,
      leadId,
      utr_number: utrNumber,
      amount: extractedAmount
    });
  } catch (err) {
    logger.error('markMessageAsPaymentProof error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

const unmarkMessageAsPaymentProof = async (req, res) => {
  try {
    const { chatId } = req.params;
    const [rows] = await pool.query('SELECT payment_proof_key FROM chat_messages WHERE chat_id = ?', [chatId]).catch(() => [[]]);
    const proofKey = rows[0]?.payment_proof_key;
    if (proofKey) {
      const storageService = require('../services/storage.service');
      await storageService.deleteObject({ key: proofKey }).catch(e => logger.warn('R2 deleteObject warning:', e.message));
      await pool.query('DELETE FROM lead_advances WHERE screenshot_url = ?', [proofKey]).catch(() => {});
    }
    await pool.query('UPDATE chat_messages SET is_payment_proof = 0, payment_proof_key = NULL WHERE chat_id = ?', [chatId]).catch(() => {});
    res.json({ success: true, message: 'Payment proof unmarked and removed from R2' });
  } catch (err) {
    logger.error('unmarkMessageAsPaymentProof error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * Export text-only chat messages for a phone number (Admin & Super Admin only)
 * Format:
 * customer : <message>
 * sgb : <message>
 */
const exportChat = async (req, res) => {
  try {
    const role = (req.user?.role_name || req.user?.role || '').replace(/[-_]/g, ' ').toLowerCase().trim();
    if (role !== 'admin' && role !== 'super admin' && role !== 'superadmin') {
      return res.status(403).json({ error: 'Only Admin and Super Admin can export chats.' });
    }

    const phone = String(req.params.phone || '').replace(/\D/g, '').slice(-10);
    if (!phone) {
      return res.status(400).json({ error: 'Valid phone number is required.' });
    }

    const [rows] = await pool.query(
      `SELECT cm.sender_type, cm.message
       FROM chat_messages cm
       JOIN chat_sessions cs ON cm.session_id = cs.session_id
       JOIN leads l ON cs.lead_id = l.lead_id
       WHERE l.phone_number LIKE ?
         AND cm.message_type = 'text'
         AND cm.message IS NOT NULL
         AND TRIM(cm.message) != ''
       ORDER BY cm.timestamp ASC`,
      [`%${phone}`]
    );

    const lines = rows.map(r => `${r.sender_type === 'user' ? 'customer' : 'sgb'} : ${r.message}`);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chat_export.txt"');
    return res.send(lines.join('\n'));
  } catch (err) {
    console.error('[exportChat Error]', err);
    return res.status(500).json({ error: 'Failed to export chat.' });
  }
};

const exportBulkChats = async (req, res) => {
  try {
    const role = (req.user?.role_name || req.user?.role || '').replace(/[-_]/g, ' ').toLowerCase().trim();
    if (role !== 'admin' && role !== 'super admin' && role !== 'superadmin') {
      return res.status(403).json({ error: 'Only Admin and Super Admin can export chats.' });
    }

    const phones = Array.isArray(req.body?.phones) ? req.body.phones : [];
    const cleanPhones = [...new Set(phones.map(p => String(p || '').replace(/\D/g, '').slice(-10)).filter(Boolean))];
    if (cleanPhones.length === 0) {
      return res.status(400).json({ error: 'Select at least one contact to export.' });
    }

    const phoneVariants = [];
    for (const p of cleanPhones) {
      phoneVariants.push(p, `91${p}`, `+91${p}`);
    }

    const [rows] = await pool.query(
      `SELECT RIGHT(l.phone_number, 10) AS phone10, cm.sender_type, cm.message
       FROM chat_messages cm
       JOIN chat_sessions cs ON cm.session_id = cs.session_id
       JOIN leads l ON cs.lead_id = l.lead_id
       WHERE l.phone_number IN (?)
         AND cm.message_type = 'text'
         AND cm.message IS NOT NULL
         AND TRIM(cm.message) != ''
       ORDER BY cm.timestamp ASC`,
      [phoneVariants]
    );

    const grouped = new Map();
    for (const p of cleanPhones) grouped.set(p, []);
    for (const r of rows) {
      const arr = grouped.get(r.phone10);
      if (arr) arr.push(`${r.sender_type === 'user' ? 'customer' : 'sgb'} : ${r.message}`);
    }

    const sections = cleanPhones.map((p, i) => `=== Chat ${i + 1} ===\n${(grouped.get(p) || []).join('\n')}`);

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="chat_export_bulk.txt"');
    return res.send(sections.join('\n\n'));
  } catch (err) {
    console.error('[exportBulkChats Error]', err);
    return res.status(500).json({ error: 'Failed to export chats.' });
  }
};

/**
 * Real-time SSE stream for WhatsApp message status ticks (SENT / DELIVERED / READ / FAILED)
 */
const streamEvents = (req, res) => {
  const { whatsappEvents } = require('../services/whatsappEvents');

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);

  const onEvent = (payload) => {
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch (e) { /* client disconnected */ }
  };

  whatsappEvents.on('event', onEvent);

  const heartbeat = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (e) { /* client disconnected */ }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    whatsappEvents.off('event', onEvent);
  });
};

module.exports = {
  exportChat,
  exportBulkChats,
  verifyWebhook,
  receiveMessage,
  getCustomers,
  getHistory,
  sendReply,
  streamEvents,
  getMedia,
  getMetaMedia,
  deleteMessage,
  getQuickReplies,
  saveQuickReply,
  deleteQuickReply,
  markRead,
  markUnread,
  verifyPayment,
  rejectPayment,
  getPendingPaymentSummary,
  getFavorites,
  toggleFavorite,
  sendReaction,
  markMessageAsPaymentProof,
  unmarkMessageAsPaymentProof
};
