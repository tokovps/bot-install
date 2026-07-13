import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { Telegraf } from 'telegraf';
import { config } from './server/config/config.js';
import { logger } from './server/utils/logger.js';
import { connectDB, db } from './server/config/db.js';
import { loadPages } from './server/core/navigation.js';
import { loadCommands } from './server/core/commandEngine.js';
import { CallbackRouter } from './server/core/callbackRouter.js';
import { AutoGoPayService } from './server/services/autogopay.js';

const app = express();
app.use(express.json());

// Global status states for our Web Dashboard
let botStatus = {
  initialized: false,
  username: null,
  error: 'Bot token not set. Configure TELEGRAM_BOT_TOKEN in secrets.',
  dbConnected: false
};

export let botInstance = null;

// Lazy bot starter
async function initTelegramBot(tokenToUse) {
  const token = tokenToUse || process.env.BOT_TOKEN || config.telegramToken;
  
  if (!token || token === 'YOUR_TELEGRAM_BOT_TOKEN') {
    const msg = 'BOT_TOKEN is missing or set to default placeholder. Bot is offline.';
    logger.warn(msg);
    botStatus.error = msg;
    botStatus.initialized = false;
    return null;
  }

  try {
    logger.info('Initializing Telegram Bot...');
    const bot = new Telegraf(token);
    
    // Register autoloader commands
    await loadCommands(bot);

    // Register single Callback Router
    CallbackRouter.setup(bot);

    // Capture generic text messages (for active Wizards and Admin inputs)
    bot.on('message', async (ctx) => {
      const text = ctx.message?.text;
      if (!text) return;
      if (text.startsWith('/')) return; // handled by command engine

      const telegramId = ctx.from.id;
      try {
        const user = await db.getUser(telegramId);
        
        // 1. Process Admin input state
        const { AdminInputEngine } = await import('./server/core/adminInput.js');
        const adminHandled = await AdminInputEngine.handleText(ctx, user, text);
        if (adminHandled) return;

        // 2. Process Wizard state
        const { WizardEngine } = await import('./server/core/wizard.js');
        const wizardHandled = await WizardEngine.handleText(ctx, user, text);
        if (wizardHandled) return;

        // If nothing handles it and user is in some state, let them know or ignore
        await ctx.reply('⚠️ Perintah tidak dikenal. Silakan ketik /start untuk ke menu utama.');
      } catch (err) {
        logger.error(`Error processing text message from ${telegramId}`, err);
      }
    });

    // Start bot polling
    bot.launch();
    
    const botInfo = await bot.telegram.getMe();
    logger.info(`Telegram Bot successfully launched: @${botInfo.username}`);
    
    botInstance = bot;
    botStatus.initialized = true;
    botStatus.username = botInfo.username;
    botStatus.error = null;
    return bot;
  } catch (err) {
    logger.error('Failed to launch Telegraf Bot:', err);
    botStatus.error = `Failed to connect to Telegram: ${err.message}`;
    botStatus.initialized = false;
    botInstance = null;
    return null;
  }
}

// Start full backend
async function startServer() {
  // 1. Connect database (MongoDB)
  const isMongo = await connectDB();
  
  if (isMongo) {
    botStatus.dbConnected = true;

    // 2. Load Page Engine Modules
    await loadPages();

    // 3. Initiate Telegram Bot (fails gracefully without crashing Express)
    try {
      const settings = await db.getSettings();
      await initTelegramBot(process.env.BOT_TOKEN);
    } catch (err) {
      logger.error('Failed to initialize bot settings:', err);
    }
  } else {
    botStatus.dbConnected = false;
    botStatus.error = 'Database connection failed: MONGODB_URI is not set or invalid.';
    logger.warn('CRITICAL: MongoDB is not connected. Bot will remain offline.');
  }

  // --- API ROUTE: AutoGoPay Webhook ---
  app.post('/api/webhooks/gopay', async (req, res) => {
    try {
      logger.info('AutoGoPay Webhook raw request body:', req.body);
      const result = await AutoGoPayService.processCallback(req.body);
      res.json(result);
    } catch (err) {
      logger.error('Failed processing AutoGoPay Webhook callback', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // --- API ROUTE: Health Check ---
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'OK',
      bot: botStatus.initialized ? 'Online' : 'Offline',
      botUsername: botStatus.username,
      database: botStatus.dbConnected ? 'Connected' : 'Disconnected'
    });
  });

  // Serve Frontend Assets (Vite Middleware in Dev, Static files in Prod)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    logger.info(`Full-stack server listening on http://0.0.0.0:${config.port}`);
  });
}

startServer();

// Enable graceful stop
process.once('SIGINT', () => {
  if (botInstance) botInstance.stop('SIGINT');
  process.exit();
});
process.once('SIGTERM', () => {
  if (botInstance) botInstance.stop('SIGTERM');
  process.exit();
});
