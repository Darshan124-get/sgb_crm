const express = require('express');
const router = express.Router();
const whatsappController = require('../controllers/whatsapp.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

// Protected Internal API Endpoints
router.get('/events', authenticateToken, whatsappController.streamEvents);
router.get('/customers', authenticateToken, whatsappController.getCustomers);
router.put('/customers/:phone/read', authenticateToken, whatsappController.markRead);
router.put('/customers/:phone/unread', authenticateToken, whatsappController.markUnread);
router.get('/history/:phone', authenticateToken, whatsappController.getHistory);
router.get('/export/:phone', authenticateToken, whatsappController.exportChat);
router.post('/export-bulk', authenticateToken, whatsappController.exportBulkChats);
router.post('/send', authenticateToken, whatsappController.sendReply);
router.post('/react', authenticateToken, whatsappController.sendReaction);
router.get('/media/:chatId', authenticateToken, whatsappController.getMedia);
router.get('/message/:chatId', authenticateToken, whatsappController.getMedia); // just correcting an earlier comment if any, but wait, there was getMedia
router.get('/meta-media/:mediaId', whatsappController.getMetaMedia);
router.post('/messages/:chatId/payment-proof', authenticateToken, whatsappController.markMessageAsPaymentProof);
router.delete('/messages/:chatId/payment-proof', authenticateToken, whatsappController.unmarkMessageAsPaymentProof);
router.delete('/message/:chatId', authenticateToken, whatsappController.deleteMessage);

// Payment Verification Endpoints (Blade Protector Flow)
router.get('/payments/pending-summary', authenticateToken, whatsappController.getPendingPaymentSummary);
router.post('/payments/verify', authenticateToken, whatsappController.verifyPayment);
router.post('/payments/reject', authenticateToken, whatsappController.rejectPayment);

// Quick Replies Endpoints
router.get('/quick-replies', authenticateToken, whatsappController.getQuickReplies);
router.post('/quick-replies', authenticateToken, whatsappController.saveQuickReply);
router.delete('/quick-replies/:id', authenticateToken, whatsappController.deleteQuickReply);

// Favorites Endpoints
router.get('/favorites', authenticateToken, whatsappController.getFavorites);
router.post('/favorites/toggle', authenticateToken, whatsappController.toggleFavorite);

const whatsappFlowController = require('../controllers/whatsappFlow.controller');
router.post('/flow-endpoint', whatsappFlowController.handleFlowDataExchange);

module.exports = router;
