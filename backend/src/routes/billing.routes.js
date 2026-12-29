const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billing.controller');
const paymentsReceivedController = require('../controllers/paymentsReceived.controller');
const bankingController = require('../controllers/banking.controller');
const { authenticateToken, isAdmin, hasPermission } = require('../middleware/auth.middleware');

const requireBilling = hasPermission('billing_billing');

// Dashboard & Lists
router.get('/stats', authenticateToken, requireBilling, billingController.getStats);
router.get('/pending', authenticateToken, requireBilling, billingController.getPendingOrders);
router.post('/orders/:id/cancel', authenticateToken, requireBilling, billingController.cancelPendingOrder);
router.delete('/orders/:id', authenticateToken, requireBilling, billingController.hardDeletePendingOrder);
// Sales Orders
router.get('/sales-orders', authenticateToken, requireBilling, billingController.getSalesOrders);
router.post('/sales-orders', authenticateToken, requireBilling, billingController.createManualSalesOrder);
router.get('/sales-orders/meta', authenticateToken, requireBilling, billingController.getSalesOrderMeta);
router.get('/sales-orders/gst-taxes', authenticateToken, requireBilling, billingController.getGstTaxesConfig);
router.get('/sales-orders/resolve-tax', authenticateToken, requireBilling, billingController.resolveGstTax);
router.get('/sales-orders/products', authenticateToken, requireBilling, billingController.getProductsForSalesOrder);
router.get('/sales-orders/customers/search', authenticateToken, requireBilling, billingController.searchSalesOrderCustomers);
router.get('/sales-orders/:id', authenticateToken, requireBilling, billingController.getSalesOrderDetails);
router.get('/sales-orders/:id/pdf', authenticateToken, requireBilling, billingController.getSalesOrderPdf);
router.post('/sales-orders/:id/sync', authenticateToken, requireBilling, billingController.retrySyncSalesOrder);
router.post('/sales-orders/:id/fulfill', authenticateToken, requireBilling, billingController.markSalesOrderFulfilled);
router.post('/sales-orders/:id/cancel-items', authenticateToken, requireBilling, billingController.cancelSalesOrderItems);
router.put('/sales-orders/:id', authenticateToken, requireBilling, billingController.updateSalesOrder);
router.delete('/sales-orders/:id', authenticateToken, requireBilling, billingController.deleteSalesOrder);
// Orders & Invoices
router.get('/orders', authenticateToken, requireBilling, billingController.getOrdersByStatus);
router.get('/invoices', authenticateToken, requireBilling, billingController.getAllInvoices);
router.get('/invoices/prepare-from-so/:soId', authenticateToken, requireBilling, billingController.prepareInvoiceFromSalesOrder);
router.post('/invoices/create-zoho-invoice', authenticateToken, requireBilling, billingController.createZohoInvoice);
router.get('/invoices/:id/details', authenticateToken, requireBilling, billingController.getZohoInvoiceDetails);
router.get('/invoices/:id/zoho-pdf', authenticateToken, requireBilling, billingController.getZohoInvoicePdf);
router.get('/invoices/:id/zoho-html', authenticateToken, requireBilling, billingController.getZohoInvoiceHtml);

// Order specifics
router.get('/zoho-sync-status', authenticateToken, requireBilling, billingController.getZohoSyncStatus);
router.get('/orders/:id', authenticateToken, requireBilling, billingController.getOrderForBilling);
router.patch('/orders/:id', authenticateToken, requireBilling, billingController.updateOrderItems);
router.post('/orders/:id/approve', authenticateToken, requireBilling, billingController.approveOrder);
router.post('/orders/:id/zoho-customer', authenticateToken, requireBilling, billingController.createZohoCustomer);
router.post('/orders/:id/zoho-salesorder', authenticateToken, requireBilling, billingController.createOrSyncZohoSalesOrder);

// Zoho Customers Directory & Details
router.get('/customers', authenticateToken, requireBilling, billingController.getZohoCustomers);
router.get('/customers/:contactId', authenticateToken, requireBilling, billingController.getZohoCustomerById);
router.get('/customers/:contactId/timeline', authenticateToken, requireBilling, billingController.getZohoCustomerTimeline);
router.put('/customers/:contactId', authenticateToken, requireBilling, billingController.updateZohoCustomer);
router.delete('/customers/:contactId', authenticateToken, requireBilling, billingController.deleteZohoCustomer);
router.post('/customers', authenticateToken, requireBilling, billingController.createDirectZohoCustomer);

// Invoicing
router.post('/orders/:id/invoice', authenticateToken, requireBilling, billingController.generateInvoice);
router.post('/invoices/:id/finalize', authenticateToken, requireBilling, billingController.finalizeInvoice);
router.delete('/invoices/:id', authenticateToken, requireBilling, billingController.deleteInvoice);
router.get('/invoices/:id', authenticateToken, requireBilling, billingController.getInvoiceById);
router.get('/invoices/:id/print', authenticateToken, requireBilling, billingController.printInvoice);

// Payments
router.get('/payments', authenticateToken, requireBilling, billingController.getPayments);
router.post('/payments', authenticateToken, requireBilling, billingController.addPayment);
router.patch('/payments/:id/verify', authenticateToken, requireBilling, billingController.verifyPayment);
router.patch('/payments/lead-advance/:id/verify', authenticateToken, requireBilling, billingController.verifyLeadAdvance);

// Zoho-style Payments Received (Invoice Payment & Customer Advance)
router.get('/payments-received', authenticateToken, requireBilling, paymentsReceivedController.listPaymentsReceived);
router.get('/payments-received/meta', authenticateToken, requireBilling, paymentsReceivedController.getMeta);
router.get('/payments-received/unpaid-invoices/:customerId', authenticateToken, requireBilling, paymentsReceivedController.getUnpaidInvoices);
router.post('/payments-received/sync', authenticateToken, requireBilling, paymentsReceivedController.syncFromZoho);
router.get('/payments-received/:id', authenticateToken, requireBilling, paymentsReceivedController.getPaymentReceivedById);
router.post('/payments-received', authenticateToken, requireBilling, paymentsReceivedController.createPaymentReceived);
router.put('/payments-received/:id', authenticateToken, requireBilling, paymentsReceivedController.updatePaymentReceived);
router.delete('/payments-received/:id', authenticateToken, requireBilling, paymentsReceivedController.deletePaymentReceived);

// Zoho Banking & Bank Statements
router.get('/banking/accounts', authenticateToken, requireBilling, bankingController.getBankAccounts);
router.get('/banking/accounts/:accountId/transactions', authenticateToken, requireBilling, bankingController.getBankTransactions);
router.get('/banking/transactions/:transactionId/matches', authenticateToken, requireBilling, bankingController.getMatchingTransactions);
router.post('/banking/transactions/:transactionId/match', authenticateToken, requireBilling, bankingController.matchTransaction);
router.post('/banking/transactions/:transactionId/categorize', authenticateToken, requireBilling, bankingController.categorizeTransaction);

// Settings
router.get('/settings', authenticateToken, requireBilling, billingController.getSettings);
router.patch('/settings', authenticateToken, isAdmin, billingController.updateSettings);

// Reports (Concept)
router.get('/reports/revenue', authenticateToken, requireBilling, billingController.getStats); // Reusing getStats for now

module.exports = router;
