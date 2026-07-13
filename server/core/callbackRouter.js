import { NavigationEngine } from './navigation.js';
import { db } from '../config/db.js';
import { logger } from '../utils/logger.js';
import { sessionStore } from '../store/session.js';

/**
 * Callback Router - Handles all inline button clicks
 */
export const CallbackRouter = {
  setup: (bot) => {
    // Single catch-all callback query handler
    bot.on('callback_query', async (ctx) => {
      const callbackData = ctx.callbackQuery.data;
      const telegramId = ctx.from.id;
      
      try {
        const user = await db.getUser(telegramId);
        
        logger.info(`Callback triggered by user ${telegramId}: "${callbackData}" (Current Page: ${user.currentPage})`);

        // Always answer the callback query to remove loading spinner in Telegram
        await ctx.answerCallbackQuery().catch(() => {});

        // 1. Check for standard Back operation
        if (callbackData === 'back') {
          return await NavigationEngine.goBack(ctx, user);
        }

        // 2. Check for standard Home operation
        if (callbackData === 'home') {
          // Clear any active wizard session
          sessionStore.clear(telegramId);
          return await NavigationEngine.navigateTo(ctx, 'home', user);
        }

        // 3. Clear wizard session and go home on Cancel
        if (callbackData === 'cancel_wizard') {
          sessionStore.clear(telegramId);
          return await NavigationEngine.navigateTo(ctx, 'home', user);
        }

        // --- DYNAMIC/PARAMETERIZED CALLBACKS ---
        
        // A. Create Top Up invoice callback
        if (callbackData.startsWith('topup:pay:')) {
          const amount = parseInt(callbackData.split(':')[2], 10);
          const { AutoGoPayService } = await import('../services/autogopay.js');
          const invoice = await AutoGoPayService.createInvoice(telegramId, amount);
          sessionStore.set(telegramId, 'activeInvoiceId', invoice.txId);
          return await NavigationEngine.navigateTo(ctx, 'topup:invoice', user);
        }

        // B. Check invoice status manually callback
        if (callbackData.startsWith('topup:check:')) {
          const txId = callbackData.split(':')[2];
          const tx = await db.getTransaction(txId);
          if (!tx) {
            return await ctx.answerCallbackQuery('⚠️ Invoice tidak ditemukan.', { show_alert: true });
          }
          if (tx.status === 'completed') {
            await ctx.answerCallbackQuery('✅ Pembayaran berhasil! Saldo Anda telah bertambah.', { show_alert: true });
            return await NavigationEngine.navigateTo(ctx, 'balance', user);
          } else {
            // For testing: we can let the user simulate payment completion when checking!
            // This is a BRILLIANT developer convenience for previewing in AI Studio without actual payments!
            // We can ask: "Simulate payment completion?" or just say pending.
            // Let's check if they are checking in developer mode or let them simulate it!
            const settings = await db.getSettings();
            if (!settings.autoGoPayApiKey || settings.autoGoPayApiKey === 'gopay_test_key_123') {
              // Auto-approve in test mode so the user can easily test the entire flow!
              const { AutoGoPayService } = await import('../services/autogopay.js');
              await AutoGoPayService.processCallback({ unique_id: txId, status: 'success' });
              await ctx.answerCallbackQuery('🧪 [TEST MODE] Pembayaran disimulasikan berhasil!', { show_alert: true });
              return await NavigationEngine.navigateTo(ctx, 'balance', user);
            } else {
              return await ctx.answerCallbackQuery('⏳ Pembayaran belum masuk. Silakan selesaikan pembayaran.', { show_alert: true });
            }
          }
        }

        // C. Wizard quick-presets callbacks
        if (callbackData.startsWith('wizard:')) {
          const { WizardEngine } = await import('./wizard.js');
          const handled = await WizardEngine.handleCallback(ctx, user, callbackData);
          if (handled) return;
        }

        // D. Start MySQL Installation Wizard
        if (callbackData === 'install:mysql:start') {
          sessionStore.clear(telegramId);
          sessionStore.set(telegramId, 'wizard', 'mysql');
          sessionStore.set(telegramId, 'step', 'input_ip');
          
          const keyboard = Keyboard.create([], { cancelCallback: 'cancel_wizard', currentPage: 'wizard' });
          const { EditorEngine } = await import('./editor.js');
          await EditorEngine.editMessage(ctx, {
            text: `▶️ <b>Memulai Wizard Konfigurasi MySQL</b>\n\nSilakan ketik dan kirimkan <b>IP Address VPS</b> Anda (Contoh: <code>103.123.45.67</code>):`,
            keyboard
          }, user);
          return;
        }

        // E. Start Pterodactyl Panel Installation Wizard
        if (callbackData === 'install:panel:start') {
          sessionStore.clear(telegramId);
          sessionStore.set(telegramId, 'wizard', 'pterodactyl');
          sessionStore.set(telegramId, 'step', 'input_ip');
          
          const keyboard = Keyboard.create([], { cancelCallback: 'cancel_wizard', currentPage: 'wizard' });
          const { EditorEngine } = await import('./editor.js');
          await EditorEngine.editMessage(ctx, {
            text: `▶️ <b>Memulai Wizard Konfigurasi Pterodactyl</b>\n\nSilakan ketik dan kirimkan <b>IP Address VPS</b> Anda (Contoh: <code>103.123.45.67</code>):`,
            keyboard
          }, user);
          return;
        }

        // F. Confirm & Fire MySQL Installation
        if (callbackData === 'install:mysql:confirm') {
          if (user.isInstalling) {
            return await ctx.answerCallbackQuery('⚠️ Anda sedang menjalankan proses instalasi lain!', { show_alert: true });
          }
          
          const price = 5000;
          if ((user.balance || 0) < price) {
            return await ctx.answerCallbackQuery('⚠️ Saldo Anda tidak cukup!', { show_alert: true });
          }

          // Lock user's install state in DB
          await db.updateUser(telegramId, { isInstalling: true });

          // Extract credentials from session
          const host = sessionStore.get(telegramId, 'ip');
          const port = sessionStore.get(telegramId, 'port');
          const username = sessionStore.get(telegramId, 'username');
          const password = sessionStore.get(telegramId, 'password');
          const mysqlRootPassword = sessionStore.get(telegramId, 'mysqlPassword');

          // Clean up session
          sessionStore.clear(telegramId);

          // Close the active anchor (navigate user home first so they don't get stuck)
          await NavigationEngine.navigateTo(ctx, 'home', user, { pushToHistory: false });

          // Start SSH execution in the background!
          const { MysqlInstaller } = await import('../services/mysqlInstaller.js');
          // Non-blocking background launch
          MysqlInstaller.start(bot, user, { host, port, username, password, mysqlRootPassword });
          return;
        }

        // G. Confirm & Fire Pterodactyl Installation
        if (callbackData === 'install:panel:confirm') {
          if (user.isInstalling) {
            return await ctx.answerCallbackQuery('⚠️ Anda sedang menjalankan proses instalasi lain!', { show_alert: true });
          }

          const price = 15000;
          if ((user.balance || 0) < price) {
            return await ctx.answerCallbackQuery('⚠️ Saldo Anda tidak cukup!', { show_alert: true });
          }

          // Lock state
          await db.updateUser(telegramId, { isInstalling: true });

          // Extract credentials
          const host = sessionStore.get(telegramId, 'ip');
          const port = sessionStore.get(telegramId, 'port');
          const username = sessionStore.get(telegramId, 'username');
          const password = sessionStore.get(telegramId, 'password');
          const panelDomain = sessionStore.get(telegramId, 'panelDomain');
          const panelEmail = sessionStore.get(telegramId, 'panelEmail');
          const panelPassword = sessionStore.get(telegramId, 'panelPassword');

          // Clear session
          sessionStore.clear(telegramId);

          // Navigate home
          await NavigationEngine.navigateTo(ctx, 'home', user, { pushToHistory: false });

          // Fire Panel Installer!
          const { PterodactylInstaller } = await import('../services/panelInstaller.js');
          PterodactylInstaller.start(bot, user, {
            host, port, username, password, panelDomain, panelEmail, panelPassword
          });
          return;
        }

        // --- ADMIN SPECIFIC SETTINGS CALLBACKS ---
        if (callbackData.startsWith('admin:set')) {
          if (user.role !== 'admin') {
            return await ctx.answerCallbackQuery('⚠️ Akses ditolak!', { show_alert: true });
          }

          const action = callbackData.split(':')[1]; // e.g. 'setprice' or 'setgopay'
          const key = callbackData.split(':')[2];    // e.g. 'pterodactyl', 'mysql', 'apikey', 'qris'

          sessionStore.clear(telegramId);
          const { EditorEngine } = await import('./editor.js');
          const keyboard = Keyboard.create([], { cancelCallback: `admin:${action === 'setprice' ? 'prices' : 'autogopay'}`, currentPage: 'admin_edit' });

          if (action === 'setprice' && key === 'pterodactyl') {
            sessionStore.set(telegramId, 'state', 'awaiting_price_pterodactyl');
            await EditorEngine.editMessage(ctx, {
              text: '✏️ <b>Atur Harga - Pterodactyl Panel</b>\n\nSilakan ketikkan nominal harga baru dalam rupiah (tanpa titik/koma) dan kirimkan di chat ini:\nContoh: <code>20000</code>',
              keyboard
            }, user);
            return;
          }

          if (action === 'setprice' && key === 'mysql') {
            sessionStore.set(telegramId, 'state', 'awaiting_price_mysql');
            await EditorEngine.editMessage(ctx, {
              text: '✏️ <b>Atur Harga - MySQL Server</b>\n\nSilakan ketikkan nominal harga baru dalam rupiah (tanpa titik/koma) dan kirimkan di chat ini:\nContoh: <code>6000</code>',
              keyboard
            }, user);
            return;
          }

          if (action === 'setgopay' && key === 'apikey') {
            sessionStore.set(telegramId, 'state', 'awaiting_gopay_apikey');
            await EditorEngine.editMessage(ctx, {
              text: '✏️ <b>Atur AutoGoPay - API Key</b>\n\nSilakan paste/ketik API Key AutoGoPay baru Anda dan kirimkan di chat ini:',
              keyboard
            }, user);
            return;
          }

          if (action === 'setgopay' && key === 'qris') {
            sessionStore.set(telegramId, 'state', 'awaiting_gopay_qris');
            await EditorEngine.editMessage(ctx, {
              text: '✏️ <b>Atur AutoGoPay - QRIS Static String</b>\n\nSilakan paste string data QRIS static Anda (yang diawali dengan <code>000201...</code>) dan kirimkan di chat ini:',
              keyboard
            }, user);
            return;
          }
        }

        // 4. Handle Custom Page Navigation / Actions
        // We directly pass page ID if it matches callback data
        await NavigationEngine.navigateTo(ctx, callbackData, user);

      } catch (err) {
        logger.error(`Error in CallbackRouter for action: ${callbackData}`, err);
      }
    });
  }
};
