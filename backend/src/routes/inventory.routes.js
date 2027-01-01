const express = require('express');
const router = express.Router();
const multer = require('multer');
const inventoryController = require('../controllers/inventory.controller');
const { authenticateToken, isAdmin } = require('../middleware/auth.middleware');

const rawMatUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

router.get('/', authenticateToken, inventoryController.getInventory);
router.post('/adjust', authenticateToken, isAdmin, inventoryController.adjustStock);
router.get('/logs', authenticateToken, inventoryController.getInventoryLogs);
router.get('/low-stock', authenticateToken, inventoryController.getLowStockAlerts);
router.get('/search', authenticateToken, inventoryController.searchProducts);

// Raw Materials CRUD & Stock Adjustment
router.get('/raw-materials', authenticateToken, inventoryController.getRawMaterials);
router.post('/raw-materials', authenticateToken, isAdmin, rawMatUpload.single('image'), inventoryController.createRawMaterial);
router.put('/raw-materials/:id', authenticateToken, isAdmin, rawMatUpload.single('image'), inventoryController.updateRawMaterial);
router.post('/raw-materials/:id/adjust', authenticateToken, isAdmin, inventoryController.adjustRawMaterialStock);
router.delete('/raw-materials/:id', authenticateToken, isAdmin, inventoryController.deleteRawMaterial);

module.exports = router;
