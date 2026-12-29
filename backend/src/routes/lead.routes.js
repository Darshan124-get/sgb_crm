const express = require('express');
const router = express.Router();
const leadController = require('../controllers/lead.controller');
const leadConversionController = require('../controllers/leadConversion.controller');
const { authenticateToken, isAdminOrSales } = require('../middleware/auth.middleware');

router.get('/', authenticateToken, leadController.getLeads);
router.get('/stats', authenticateToken, leadController.getStats);
router.post('/bulk-assign', authenticateToken, leadController.bulkAssign);
router.post('/bulk-unassign', authenticateToken, leadController.bulkUnassign);
router.post('/auto-assign', authenticateToken, leadController.autoAssign);
router.get('/assign-messages', authenticateToken, leadController.getAssignMessages);
router.put('/assign-messages/:userId', authenticateToken, leadController.saveAssignMessage);

router.get('/:id', authenticateToken, leadController.getLeadById);
router.post('/', authenticateToken, isAdminOrSales, leadController.createLead);
router.put('/:id', authenticateToken, isAdminOrSales, leadController.updateLead);
router.patch('/:id/assign', authenticateToken, isAdminOrSales, leadController.assignLead);
router.post('/:id/transfer', authenticateToken, isAdminOrSales, leadController.transferLead);
router.delete('/:id', authenticateToken, isAdminOrSales, leadController.deleteLead);
router.get('/:id/notes', authenticateToken, leadController.getLeadNotes);
router.post('/:id/notes', authenticateToken, leadController.addLeadNote);
router.put('/:id/de-state', authenticateToken, leadController.updateDecisionEngineState);
router.put('/:id/conversion-draft', authenticateToken, isAdminOrSales, leadConversionController.saveConversionDraft);
router.post('/:id/conversion-followup', authenticateToken, isAdminOrSales, leadConversionController.scheduleConversionFollowup);
router.post('/:id/conversion-close', authenticateToken, isAdminOrSales, leadConversionController.closeConversionLead);
router.post('/:id/conversion-order', authenticateToken, isAdminOrSales, leadConversionController.createConversionOrder);
router.get('/:id/conversion-payment', authenticateToken, leadConversionController.getConversionPayment);
router.post('/:id/send-address-whatsapp', authenticateToken, isAdminOrSales, leadConversionController.sendAddressWhatsAppForm);

module.exports = router;
