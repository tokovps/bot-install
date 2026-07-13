import express from 'express';
import { logger } from '../utils/logger.js';
import { AutoGoPayService } from '../services/autogopay.js';

const router = express.Router();

// --- API ROUTE: Health Check ---
router.get('/api/health', async (req, res) => {
  try {
    const { getBotStatus } = await import('../index.js');
    const status = getBotStatus();
    res.json(status);
  } catch (err) {
    logger.error('Failed to retrieve health status', err);
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// --- API ROUTE: AutoGoPay Webhook ---
router.post('/api/webhooks/gopay', async (req, res) => {
  try {
    logger.info('AutoGoPay Webhook raw request body:', req.body);
    const result = await AutoGoPayService.processCallback(req.body);
    res.json(result);
  } catch (err) {
    logger.error('Failed processing AutoGoPay Webhook callback', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
