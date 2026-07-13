import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: process.env.PORT || 3000,
  telegramToken: process.env.TELEGRAM_BOT_TOKEN || '',
  adminId: parseInt(process.env.ADMIN_ID || '0', 10),
  mongodbUri: process.env.MONGODB_URI || '',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  
  // Default values before database settings are populated
  defaults: {
    pricePterodactyl: 15000, // IDR
    priceMysql: 5000,       // IDR
    autoGoPayApiKey: '',
    autoGoPayQris: '',
    autoGoPayWebhook: '/api/webhooks/gopay'
  }
};
