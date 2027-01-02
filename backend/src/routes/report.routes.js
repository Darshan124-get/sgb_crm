const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { authenticateToken } = require('../middleware/auth.middleware');

router.get('/dashboard-stats', authenticateToken, reportController.getDashboardStats);
router.get('/leads', authenticateToken, reportController.exportLeads);
router.get('/orders', authenticateToken, reportController.exportOrders);
router.get('/campaign-analytics', authenticateToken, reportController.getCampaignAnalytics);
router.get('/telecaller-performance', authenticateToken, reportController.getTelecallerPerformance);
router.get('/locations', authenticateToken, reportController.getLocations);
router.get('/telecaller/daily-summary', authenticateToken, reportController.getDailyTelecallerSummary);
router.get('/telecaller/daily-pdf', authenticateToken, reportController.getDailyTelecallerPdf);
router.get('/monthly-analysis', authenticateToken, reportController.getMonthlyAnalysis);
router.get('/leaderboard', authenticateToken, reportController.getLeaderboard);
router.get('/my-achievements', authenticateToken, reportController.getMyAchievements);
router.get('/leaderboard/celebration', authenticateToken, reportController.getLeaderboardCelebration);
router.post('/leaderboard/celebration/seen', authenticateToken, reportController.markCelebrationSeen);
router.post('/leaderboard/celebration/message', authenticateToken, reportController.submitWinnerMessage);
router.post('/leaderboard/celebration/read-messages', authenticateToken, reportController.markWinnerMessagesRead);
router.post('/monthly-analysis/sync-meta', authenticateToken, reportController.syncMonthlyMetaAds);
router.get('/monthly-analysis/settings', authenticateToken, reportController.getMonthlyAnalysisSettings);
router.post('/monthly-analysis/settings', authenticateToken, reportController.saveMonthlyAnalysisSettings);
router.post('/monthly-analysis/roas-entry', authenticateToken, reportController.saveMonthlyRoasEntry);

module.exports = router;
