import express from 'express';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';
import { db } from '../config/db.js';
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
    logger.info('[WEBHOOK MASUK] AutoGoPay Webhook raw request body:', req.body);
    
    const settings = await db.getSettings();
    const gopay = settings.payment?.autogopay || {};

    // Verify header X-Signature using HMAC-SHA256 with API Key as secret
    const signature = req.headers['x-signature'];
    
    if (gopay.apiKey && gopay.apiKey !== 'gopay_test_key_123' && gopay.enabled) {
      if (!signature) {
        logger.warn('[WEBHOOK MASUK] Missing X-Signature header. Rejecting webhook.');
        return res.status(401).json({ success: false, error: 'Missing X-Signature header' });
      }

      const hmac = crypto.createHmac('sha256', gopay.apiKey);
      const calculatedSignature = hmac.update(JSON.stringify(req.body)).digest('hex');

      if (signature !== calculatedSignature) {
        logger.warn(`[WEBHOOK MASUK] Signature invalid! Signature header: ${signature}, Calculated: ${calculatedSignature}`);
        return res.status(401).json({ success: false, error: 'Invalid signature' });
      }
      logger.info('[WEBHOOK MASUK] Signature verified successfully.');
    } else {
      logger.info('[WEBHOOK MASUK] Bypass signature check in [TEST MODE] or when API Key is not set.');
    }

    const result = await AutoGoPayService.processWebhook(req.body);
    res.status(200).json(result);
  } catch (err) {
    logger.error('Failed processing AutoGoPay Webhook callback', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
