import axios from 'axios';
import { db } from '../config/db.js';
import { logger } from '../utils/logger.js';

/**
 * CRC16 CCITT Calculation helper for Dynamic QRIS
 */
function crc16(str) {
  let crc = 0xFFFF;
  for (let c = 0; c < str.length; c++) {
    let charCode = str.charCodeAt(c);
    let x = ((crc >> 8) ^ charCode) & 0xFF;
    x ^= x >> 4;
    crc = ((crc << 8) ^ (x << 12) ^ (x << 5) ^ x) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Generate Dynamic QRIS with exact amount from Static QRIS
 */
export function generateDynamicQris(staticQris, amount) {
  if (!staticQris) return '';
  
  try {
    // Remove existing CRC (last 4 characters + tag 6304)
    let qrisWithoutCrc = staticQris.slice(0, -4);
    if (qrisWithoutCrc.endsWith('6304')) {
      qrisWithoutCrc = qrisWithoutCrc.slice(0, -4);
    } else if (staticQris.includes('6304')) {
      qrisWithoutCrc = staticQris.split('6304')[0];
    }
    
    // Check if tag 54 (amount) already exists. If so, remove it to replace.
    // QRIS structure: tag (2 chars) + length (2 chars) + value
    // Let's do a simple clean-up or insert
    const amountTag = '54' + String(amount).length.toString().padStart(2, '0') + amount;
    
    let processedQris = qrisWithoutCrc;
    const tag54Index = processedQris.indexOf('540');
    if (tag54Index !== -1) {
      // Find length of existing tag 54
      const len = parseInt(processedQris.substr(tag54Index + 2, 2), 10);
      processedQris = processedQris.substring(0, tag54Index) + processedQris.substring(tag54Index + 4 + len);
    }
    
    // Tag 58 (Country code "ID") usually starts with "5802ID". Let's insert tag 54 before tag 58
    const tag58Index = processedQris.indexOf('5802ID');
    if (tag58Index !== -1) {
      processedQris = processedQris.substring(0, tag58Index) + amountTag + processedQris.substring(tag58Index);
    } else {
      // Fallback: append
      processedQris += amountTag;
    }
    
    // Re-add tag 6304
    processedQris += '6304';
    
    // Calculate new CRC
    const newCrc = crc16(processedQris);
    return processedQris + newCrc;
  } catch (err) {
    logger.error('Error generating dynamic QRIS', err);
    return staticQris; // fallback to static
  }
}

export const AutoGoPayService = {
  /**
   * Create an invoice/payment QRIS
   * @param {number} telegramId - User's Telegram ID
   * @param {number} amount - TopUp amount
   * @returns {Promise<Object>} - Invoice details
   */
  createInvoice: async (telegramId, amount) => {
    const settings = await db.getSettings();
    const txId = 'TX' + Date.now() + Math.floor(100 + Math.random() * 900);
    
    logger.info(`Creating invoice for user ${telegramId}, amount: ${amount}, TX: ${txId}`);

    // Fallback: If no API Key is set, or we are in mock mode, use our Dynamic QRIS generator
    let qrContent = settings.autoGoPayQris || '';
    
    if (settings.autoGoPayApiKey && settings.autoGoPayApiKey !== 'gopay_test_key_123') {
      try {
        // Real AutoGoPay API Request
        // Endpoint structure depends on AutoGoPay service docs
        const response = await axios.post('https://api.autogopay.com/v1/invoice', {
          api_key: settings.autoGoPayApiKey,
          amount: amount,
          unique_id: txId,
          callback_url: settings.autoGoPayWebhook
        }, { timeout: 5000 });

        if (response.data && response.data.qr_data) {
          qrContent = response.data.qr_data;
        }
      } catch (err) {
        logger.error('AutoGoPay API request failed, falling back to local Dynamic QRIS generator', err);
      }
    }

    // Generate dynamic QRIS from static QRIS if available
    let qrUrl = '';
    if (qrContent) {
      const dynamicQris = generateDynamicQris(qrContent, amount);
      qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&data=${encodeURIComponent(dynamicQris)}`;
    } else {
      // Mock QR code if nothing configured
      qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&data=MOCK_INVOICE_${txId}_AMOUNT_${amount}`;
    }

    // Create pending transaction in DB
    const tx = await db.createTransaction({
      txId,
      telegramId,
      amount,
      type: 'topup',
      status: 'pending',
      description: `Top Up Saldo via QRIS`,
      qrUrl
    });

    return tx;
  },

  /**
   * Process a payment webhook callback (from AutoGoPay)
   * @param {Object} callbackData - Raw webhook request body
   * @returns {Promise<Object>} - Status of execution
   */
  processCallback: async (callbackData) => {
    logger.info('Received AutoGoPay Webhook callback:', callbackData);
    
    // Parse callback details based on standard AutoGoPay schema
    // Normally contains: { unique_id, amount, status, signature, etc. }
    const txId = callbackData.unique_id || callbackData.txId || callbackData.external_id;
    const amount = parseInt(callbackData.amount || callbackData.price || '0', 10);
    const status = callbackData.status; // 'success' / 'completed' etc.

    if (!txId) {
      logger.warn('Webhook callback missing transaction unique ID');
      return { success: false, message: 'Missing unique ID' };
    }

    const tx = await db.getTransaction(txId);
    if (!tx) {
      logger.warn(`Transaction not found for ID: ${txId}`);
      return { success: false, message: 'Transaction not found' };
    }

    if (tx.status === 'completed') {
      logger.info(`Transaction ${txId} was already processed`);
      return { success: true, message: 'Already processed' };
    }

    // Update Transaction status in DB
    const finalStatus = (status === 'success' || status === 'completed' || status === 'SUCCESS' || !status) ? 'completed' : 'failed';
    
    if (finalStatus === 'completed') {
      // 1. Mark transaction as completed
      await db.updateTransaction(txId, { status: 'completed' });
      
      // 2. Add balance to user
      const user = await db.getUser(tx.telegramId);
      const newBalance = (user.balance || 0) + tx.amount;
      await db.updateUser(tx.telegramId, { balance: newBalance });
      
      logger.info(`Successfully credited ${tx.amount} to user ${tx.telegramId}. New balance: ${newBalance}`);

      // 3. Notify user via Telegram Bot!
      try {
        const { botInstance } = await import('../server.js');
        if (botInstance) {
          const formatIDR = (val) => new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0
          }).format(val);

          await botInstance.telegram.sendMessage(tx.telegramId, `
✅ <b>Top Up Berhasil!</b>

Saldo sebesar <b>${formatIDR(tx.amount)}</b> telah berhasil ditambahkan ke akun Anda.

💰 Saldo saat ini: <b>${formatIDR(newBalance)}</b>

Terima kasih telah bertransaksi! Gunakan /start untuk kembali ke menu utama.
`, { parse_mode: 'HTML' });
        }
      } catch (notifyErr) {
        logger.error(`Failed to notify user ${tx.telegramId} about successful payment`, notifyErr);
      }

      return { success: true, message: 'Payment completed successfully' };
    } else {
      await db.updateTransaction(txId, { status: 'failed' });
      logger.info(`Transaction ${txId} marked as failed`);
      return { success: true, message: 'Payment failed' };
    }
  }
};
