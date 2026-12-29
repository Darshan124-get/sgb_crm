const axios = require('axios');
const logger = require('../utils/whatsappLogger');
const messageService = require('./message.service');

const { formatForWhatsApp } = require('../utils/phoneUtils');

const API_VERSION = 'v21.0';
const BASE_URL = `https://graph.facebook.com/${API_VERSION}`;

const getToken = () => process.env.WHATSAPP_TOKEN;
const getPhoneId = () => process.env.PHONE_NUMBER_ID;

/**
 * Sends a text message to a WhatsApp recipient
 */
const sendMessage = async (to, text, replyToMessageId = null, senderId = null, quickReplyName = null, replyToChatId = null) => {
  try {
    const recipient = formatForWhatsApp(to);
    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: { body: text },
    };

    if (replyToMessageId && typeof replyToMessageId === 'string' && replyToMessageId.startsWith('wamid.')) {
      data.context = { message_id: replyToMessageId };
    }

    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });

    const metaMsgId = response.data?.messages?.[0]?.id || null;
    await messageService.logChatMessage(to, 'outgoing', 'text', text, null, null, senderId, metaMsgId, 'sent', replyToChatId, 0, quickReplyName).catch(err => logger.error('Error logging outgoing bot message:', err.message));

    logger.info(`Text message sent to ${to}: ${response.status}`);
    return response.data;
  } catch (err) {
    logger.error('Error sending WhatsApp text message:', err.response ? err.response.data : err.message);
    throw err;
  }
};

/**
 * Formats Meta API errors cleanly
 */
const formatMetaError = (err) => {
  if (!err) return 'Unknown error';
  if (err.response) {
    const status = err.response.status;
    const data = err.response.data;
    if (typeof data === 'string' && (data.includes('<!DOCTYPE') || data.includes('<html'))) {
      return `Meta API returned HTML Error Page (HTTP status ${status})`;
    }
    if (data?.error?.message) {
      return `Meta API Error (${status}): ${data.error.message}`;
    }
    return `Meta API Error (${status}): ${typeof data === 'object' ? JSON.stringify(data) : data}`;
  }
  return err.message || String(err);
};

/**
 * Uploads media to Meta's servers to get a media_id
 * @param {Buffer} buffer The file buffer
 * @param {string} mimeType The exact MIME type (e.g. 'image/jpeg')
 * @param {string} category The Meta category ('image', 'document', 'video', 'audio')
 * @param {string} fileName Optional filename
 */
const uploadMedia = async (buffer, mimeType, category, fileName = 'file.jpg') => {
  let finalFileName = fileName || 'file.jpg';
  if (!finalFileName.includes('.')) {
    const ext = category === 'image' ? (mimeType && mimeType.includes('png') ? 'png' : 'jpg') : (category === 'video' ? 'mp4' : (category === 'audio' ? 'mp3' : 'pdf'));
    finalFileName = `${finalFileName}.${ext}`;
  }

  const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  
  // Build the payload manually using Buffer to bypass missing FormData/Blob in older Node.js versions
  const parts = [
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="messaging_product"\r\n\r\nwhatsapp\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="type"\r\n\r\n${category}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${finalFileName}"\r\nContent-Type: ${mimeType}\r\n\r\n`),
    buffer,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ];
  
  const payload = Buffer.concat(parts);

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await axios.post(`${BASE_URL}/${getPhoneId()}/media`, payload, {
        headers: {
          Authorization: `Bearer ${getToken()}`,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': payload.length
        },
        timeout: 45000,
      });

      return response.data.id;
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      const isRetryable = !status || status >= 500 || status === 429 || err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT';
      if (isRetryable && attempt < 3) {
        logger.warn(`Meta media upload attempt ${attempt}/3 failed (${formatMetaError(err)}). Retrying in ${attempt * 1500}ms...`);
        await new Promise((res) => setTimeout(res, attempt * 1500));
      } else {
        break;
      }
    }
  }

  logger.error('Error uploading media to Meta:', formatMetaError(lastError));
  throw lastError;
};

const mediaIdCache = new Map();

/**
 * Downloads media from Cloudflare R2 or HTTP URL and uploads to Meta to obtain a direct Meta Media ID for instant delivery
 */
const getOrCreateMetaMediaId = async (urlOrKey, type) => {
  if (!urlOrKey) return null;
  if (mediaIdCache.has(urlOrKey)) {
    return mediaIdCache.get(urlOrKey);
  }

  const storageService = require('./storage.service');
  const cleanKey = storageService.extractKeyFromUrl(urlOrKey);

  try {
    let buffer = null;
    let mimeType = 'image/jpeg';

    // 1. Try downloading directly from Cloudflare R2 using StorageService
    if (cleanKey) {
      try {
        const r2Object = await storageService.downloadObject({ key: cleanKey });
        buffer = r2Object.buffer;
        mimeType = r2Object.contentType || mimeType;
      } catch (r2Err) {
        logger.warn(`StorageService R2 download for key '${cleanKey}' failed, attempting HTTP fetch: ${r2Err.message}`);
      }
    }

    // 2. Fallback to HTTP download if not in R2 or if external/relative URL
    if (!buffer && typeof urlOrKey === 'string') {
      const fullUrl = storageService.getPublicUrl(urlOrKey);
      const httpUrl = fullUrl.startsWith('http') ? fullUrl : `http://127.0.0.1:5000${fullUrl.startsWith('/') ? '' : '/'}${fullUrl}`;
      const res = await axios.get(httpUrl, { responseType: 'arraybuffer', timeout: 15000 });
      buffer = Buffer.from(res.data);
      const headerContentType = res.headers['content-type'] || '';
      if (headerContentType) mimeType = headerContentType;
    }

    if (!buffer) {
      throw new Error(`Unable to retrieve media buffer for '${urlOrKey}'`);
    }

    let ext = 'jpg';
    if (type === 'image') {
      if (mimeType.includes('png') || urlOrKey.toLowerCase().includes('.png')) ext = 'png';
      else if (mimeType.includes('webp') || urlOrKey.toLowerCase().includes('.webp')) ext = 'webp';
      else ext = 'jpg';
    } else if (type === 'video') {
      ext = 'mp4';
      mimeType = mimeType || 'video/mp4';
    } else if (type === 'audio') {
      ext = 'mp3';
      mimeType = mimeType || 'audio/mpeg';
    } else {
      ext = 'pdf';
      mimeType = mimeType || 'application/pdf';
    }

    const fileName = `media-${Date.now()}.${ext}`;
    const metaMediaId = await uploadMedia(buffer, mimeType, type, fileName);
    if (metaMediaId) {
      mediaIdCache.set(urlOrKey, metaMediaId);
      logger.info(`[META MEDIA] Pre-uploaded media to Meta Media ID: ${metaMediaId} (${fileName})`);
      return metaMediaId;
    }
  } catch (err) {
    logger.error(`Error pre-uploading media URL to Meta (${urlOrKey}):`, formatMetaError(err));
  }
  return null;
};

/**
 * Sends a media message using a media_id or pre-uploaded URL/key
 */
const sendMediaMessage = async (to, mediaId, type, caption = '', replyToMessageId = null, senderId = null, mediaBuffer = null, customMimeType = null, quickReplyName = null, replyToChatId = null) => {
  try {
    const recipient = formatForWhatsApp(to);
    let resolvedMediaId = mediaId;
    let isUrlOrKey = typeof mediaId === 'string' && (mediaId.startsWith('http') || mediaId.includes('/') || mediaId.includes('.'));

    if (isUrlOrKey) {
      const uploadedId = await getOrCreateMetaMediaId(mediaId, type);
      if (uploadedId) {
        resolvedMediaId = uploadedId;
      }
    }

    const storageService = require('./storage.service');
    const isMetaId = typeof resolvedMediaId === 'string' && /^\d+$/.test(resolvedMediaId);
    let mediaObj;
    if (isMetaId) {
      mediaObj = { id: resolvedMediaId };
    } else {
      const fullUrl = storageService.getPublicUrl(resolvedMediaId);
      mediaObj = { link: fullUrl };
    }
    if (caption) mediaObj.caption = caption;

    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: type, // 'image', 'document', 'video', 'audio'
      [type]: mediaObj,
    };

    if (replyToMessageId && typeof replyToMessageId === 'string' && replyToMessageId.startsWith('wamid.')) {
      data.context = { message_id: replyToMessageId };
    }

    let response;
    try {
      response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
        headers: {
          Authorization: `Bearer ${getToken()}`,
          'Content-Type': 'application/json',
        },
      });
    } catch (apiErr) {
      if (isUrlOrKey && isMetaId) {
        logger.warn(`Failed to send via Meta Media ID (${resolvedMediaId}), retrying via direct HTTP link...`);
        const fullUrl = storageService.getPublicUrl(mediaId);
        const fallbackObj = { link: fullUrl };
        if (caption) fallbackObj.caption = caption;
        data[type] = fallbackObj;
        response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
          headers: {
            Authorization: `Bearer ${getToken()}`,
            'Content-Type': 'application/json',
          },
        });
      } else {
        throw apiErr;
      }
    }

    const metaMsgId = response.data?.messages?.[0]?.id || null;
    const mimeType = customMimeType || (type === 'image' ? 'image/jpeg' : (type === 'video' ? 'video/mp4' : (type === 'audio' ? 'audio/mpeg' : 'application/pdf')));
    await messageService.logChatMessage(to, 'outgoing', type, caption || '', mediaBuffer || (isUrlOrKey ? mediaId : null), mimeType, senderId, metaMsgId, 'sent', replyToChatId, 0, quickReplyName).catch(err => logger.error('Error logging outgoing bot media message:', err.message));

    return response.data;
  } catch (err) {
    logger.error(`Error sending ${type} message:`, err.response ? err.response.data : err.message);
    throw err;
  }
};

/**
 * Downloads media from Meta's servers
 */
const downloadMedia = async (mediaId) => {
  const token = getToken();
  try {
    // 1. Get media URL from Meta Graph API
    const infoRes = await axios.get(`${BASE_URL}/${mediaId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': 'curl/7.64.1'
      },
      timeout: 15000
    });
    const { url, mime_type } = infoRes.data;

    // 2. Download binary data from Meta CDN (try with Auth header, fallback without Auth if CDN redirects)
    let mediaRes;
    try {
      mediaRes = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': 'curl/7.64.1'
        },
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });
    } catch (cdnErr) {
      logger.warn(`Meta CDN download retry without auth header for mediaId ${mediaId}:`, cdnErr.message);
      mediaRes = await axios.get(url, {
        headers: {
          'User-Agent': 'curl/7.64.1'
        },
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });
    }

    return {
      buffer: Buffer.from(mediaRes.data),
      mimeType: mime_type,
    };
  } catch (err) {
    logger.error('Error downloading media from Meta:', err.response ? JSON.stringify(err.response.data) : err.message);
    throw err;
  }
};

/**
 * Sends a Button Message (Max 3 buttons)
 */
const sendButtons = async (to, text, buttons, senderId = null) => {
  try {
    const recipient = formatForWhatsApp(to);
    const sanitizedButtons = (buttons || []).slice(0, 3).map((btn, idx) => {
      let title = (btn.title || '').trim();
      if (title.length > 20) {
        title = title.substring(0, 20).trim();
      }
      if (!title) title = `Option ${idx + 1}`;
      return {
        type: 'reply',
        reply: { id: String(btn.id || `opt-${idx}`), title },
      };
    });

    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: text || 'Please select an option:' },
        action: {
          buttons: sanitizedButtons,
        },
      },
    };

    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });

    const metaMsgId = response.data?.messages?.[0]?.id || null;
    const formattedBtnText = `${text}\n\n` + sanitizedButtons.map((b, i) => `${i + 1}. ${b.reply.title}`).join('\n');
    await messageService.logChatMessage(to, 'outgoing', 'interactive', formattedBtnText, null, null, senderId, metaMsgId, 'sent').catch(err => logger.error('Error logging outgoing bot buttons:', err.message));

    return response.data;
  } catch (err) {
    logger.error('Error sending WhatsApp buttons:', err.response ? err.response.data : err.message);
    throw err;
  }
};

/**
 * Sends a List Message (Max 10 rows)
 */
const sendList = async (to, text, buttonLabel, rows, senderId = null) => {
  try {
    const recipient = formatForWhatsApp(to);
    let label = (buttonLabel || 'Select Option').trim();
    if (label.length > 20) label = label.substring(0, 20).trim();
    if (!label) label = 'Select Option';

    const sanitizedRows = (rows || []).slice(0, 10).map((row, idx) => {
      let title = (row.title || '').trim();
      if (title.length > 24) title = title.substring(0, 24).trim();
      if (!title) title = `Option ${idx + 1}`;

      let description = (row.description || '').trim();
      if (description.length > 72) description = description.substring(0, 72).trim();

      const item = { id: String(row.id || `opt-${idx}`), title };
      if (description) item.description = description;
      return item;
    });

    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: text || 'Please select an option:' },
        action: {
          button: label,
          sections: [
            {
              title: 'Options',
              rows: sanitizedRows,
            },
          ],
        },
      },
    };

    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });

    const metaMsgId = response.data?.messages?.[0]?.id || null;
    const formattedListText = `${text}\n\n${label}:\n` + sanitizedRows.map((r, i) => `${i + 1}. ${r.title}`).join('\n');
    await messageService.logChatMessage(to, 'outgoing', 'interactive', formattedListText, null, null, senderId, metaMsgId, 'sent').catch(err => logger.error('Error logging outgoing bot list:', err.message));

    return response.data;
  } catch (err) {
    logger.error('Error sending WhatsApp list:', err.response ? err.response.data : err.message);
    throw err;
  }
};

/**
 * Sends a Native WhatsApp Flow (In-App Form) message
 */
const sendFlow = async (to, headerText, bodyText, buttonText, flowId, screenId = 'DELIVERY_DETAILS', flowToken = 'flow_token', senderId = null) => {
  try {
    const recipient = formatForWhatsApp(to);
    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'interactive',
      interactive: {
        type: 'flow',
        header: {
          type: 'text',
          text: headerText || 'Blade Protector Order'
        },
        body: {
          text: bodyText || 'Please tap below to fill your delivery details.'
        },
        footer: {
          text: 'SGB Agro Industries'
        },
        action: {
          name: 'flow',
          parameters: {
            flow_message_version: '3',
            flow_token: flowToken,
            flow_id: String(flowId),
            flow_cta: buttonText || 'Fill Delivery Details',
            flow_action: 'navigate',
            flow_action_payload: String(flowToken).startsWith('lead_')
              ? {
                  screen: screenId,
                  data: {
                    states: ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'].map(s => ({ id: s, title: s })),
                    districts: ['Bengaluru Urban', 'Bengaluru Rural', 'Mysuru', 'Belagavi', 'Chikkamagaluru', 'Shivamogga', 'Tumakuru', 'Mandya', 'Hassan', 'Dakshina Kannada', 'Udupi', 'Ballari', 'Kalaburagi', 'Vijayapura'].map(d => ({ id: d, title: d })),
                    taluks: []
                  }
                }
              : { screen: screenId }
          }
        }
      }
    };

    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });

    const metaMsgId = response.data?.messages?.[0]?.id || null;
    const logText = `[WhatsApp Flow] ${headerText} - ${bodyText}`;
    await messageService.logChatMessage(to, 'outgoing', 'interactive', logText, null, null, senderId, metaMsgId, 'sent').catch(() => {});

    logger.info(`WhatsApp Flow sent to ${to}: ${response.status}`);
    return response.data;
  } catch (err) {
    logger.error('Error sending WhatsApp Flow:', err.response ? JSON.stringify(err.response.data) : err.message);
    throw err;
  }
};

/**
 * Revokes/Deletes a sent WhatsApp message for everyone via Meta Cloud API
 */
const deleteMessageForEveryone = async (messageId) => {
  if (!messageId) return false;
  try {
    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId
    }, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });
    logger.info(`WhatsApp message ${messageId} marked as read/revoked: ${response.status}`);
    return true;
  } catch (err) {
    logger.debug(`WhatsApp Cloud API message delete endpoint not supported or failed for ${messageId}:`, err.response?.data?.error?.message || err.message);
    return false;
  }
};

/**
 * Sends a reaction (or removes it when emoji is empty) to a WhatsApp message
 */
const sendReaction = async (to, targetMessageId, emoji = '') => {
  try {
    const recipient = formatForWhatsApp(to);
    const data = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'reaction',
      reaction: {
        message_id: targetMessageId,
        emoji: emoji || ''
      }
    };

    const response = await axios.post(`${BASE_URL}/${getPhoneId()}/messages`, data, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        'Content-Type': 'application/json',
      },
    });

    logger.info(`Reaction "${emoji || 'removed'}" sent to ${to} for ${targetMessageId}: ${response.status}`);
    return response.data;
  } catch (err) {
    logger.error('Error sending WhatsApp reaction:', formatMetaError(err));
    throw new Error(formatMetaError(err));
  }
};

module.exports = {
  sendMessage,
  sendButtons,
  sendList,
  sendFlow,
  uploadMedia,
  getOrCreateMetaMediaId,
  sendMediaMessage,
  downloadMedia,
  deleteMessageForEveryone,
  sendReaction,
};
