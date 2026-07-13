import { db } from '../config/db.js';
import { logger } from '../utils/logger.js';
import { sessionStore } from '../store/session.js';
import { NavigationEngine } from './navigation.js';

export const AdminInputEngine = {
  /**
   * Processes text inputs for admin settings
   * @param {Object} ctx - Telegraf context
   * @param {Object} user - User document (must be admin)
   * @param {string} text - Message text
   * @returns {Promise<boolean>} - True if handled, false otherwise
   */
  handleText: async (ctx, user, text) => {
    if (user.role !== 'admin') return false;

    const telegramId = user.telegramId;
    const state = sessionStore.get(telegramId, 'state');
    if (!state) return false;

    // A. Awaiting price for Pterodactyl
    if (state === 'awaiting_price_pterodactyl') {
      const price = parseInt(text.trim(), 10);
      if (isNaN(price) || price < 0) {
        await ctx.reply('⚠️ Harga tidak valid! Masukkan angka yang benar.');
        return true;
      }
      
      await db.updateSettings({ pricePterodactyl: price });
      sessionStore.clear(telegramId);
      await ctx.reply(`✅ Harga Install Pterodactyl berhasil diubah menjadi: Rp ${price}`);
      await NavigationEngine.navigateTo(ctx, 'admin:prices', user, { pushToHistory: false });
      return true;
    }

    // B. Awaiting price for MySQL
    if (state === 'awaiting_price_mysql') {
      const price = parseInt(text.trim(), 10);
      if (isNaN(price) || price < 0) {
        await ctx.reply('⚠️ Harga tidak valid! Masukkan angka yang benar.');
        return true;
      }
      
      await db.updateSettings({ priceMysql: price });
      sessionStore.clear(telegramId);
      await ctx.reply(`✅ Harga Install MySQL berhasil diubah menjadi: Rp ${price}`);
      await NavigationEngine.navigateTo(ctx, 'admin:prices', user, { pushToHistory: false });
      return true;
    }

    // C. Awaiting AutoGoPay API Key
    if (state === 'awaiting_gopay_apikey') {
      const apiKey = text.trim();
      await db.updateSettings({ autoGoPayApiKey: apiKey });
      sessionStore.clear(telegramId);
      await ctx.reply(`✅ API Key AutoGoPay berhasil diperbarui.`);
      await NavigationEngine.navigateTo(ctx, 'admin:autogopay', user, { pushToHistory: false });
      return true;
    }

    // D. Awaiting AutoGoPay QRIS string
    if (state === 'awaiting_gopay_qris') {
      const qris = text.trim();
      if (!qris.startsWith('000201')) {
        await ctx.reply('⚠️ String QRIS tidak valid! QRIS standar EMVCo harus diawali dengan <code>000201</code>. Silakan coba lagi.');
        return true;
      }
      
      await db.updateSettings({ autoGoPayQris: qris });
      sessionStore.clear(telegramId);
      await ctx.reply(`✅ QRIS Static String berhasil diperbarui.`);
      await NavigationEngine.navigateTo(ctx, 'admin:autogopay', user, { pushToHistory: false });
      return true;
    }

    // E. Awaiting broadcast message
    if (state === 'awaiting_broadcast_message') {
      const broadcastMsg = text.trim();
      if (broadcastMsg.length === 0) {
        await ctx.reply('⚠️ Pesan broadcast tidak boleh kosong.');
        return true;
      }

      sessionStore.clear(telegramId);
      await ctx.reply('⏳ Memulai proses broadcast ke seluruh pengguna...');

      const users = await db.getAllUsers();
      let successCount = 0;
      let failCount = 0;

      for (const u of users) {
        try {
          // Avoid broadcasting to self if wanted, but standard is to all
          await ctx.telegram.sendMessage(u.telegramId, `
📢 <b>PENGUMUMAN DARI ADMIN:</b>

${broadcastMsg}
`, { parse_mode: 'HTML' });
          successCount++;
          // Stagger slightly to prevent hitting Telegram rate limits
          await new Promise(resolve => setTimeout(resolve, 50));
        } catch (err) {
          failCount++;
          logger.warn(`Failed to send broadcast to user ${u.telegramId}: ${err.message}`);
        }
      }

      await ctx.reply(`✅ Broadcast selesai!\n• Sukses dikirim: ${successCount} user\n• Gagal: ${failCount} user`);
      await NavigationEngine.navigateTo(ctx, 'admin:dashboard', user, { pushToHistory: false });
      return true;
    }

    return false;
  }
};
