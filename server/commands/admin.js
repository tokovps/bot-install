import { NavigationEngine } from '../core/navigation.js';
import { logger } from '../utils/logger.js';

export default {
  name: 'admin',
  execute: async (ctx, user) => {
    if (user.role !== 'admin') {
      return ctx.reply('⚠️ Anda tidak memiliki akses ke menu ini.');
    }
    
    // Clear user anchor message ID to force a fresh message on start admin if needed
    const { db } = await import('../config/db.js');
    const updatedUser = await db.updateUser(user.telegramId, {
      anchorMessageId: null,
      currentPage: 'admin:dashboard',
      navigationHistory: []
    });

    await NavigationEngine.navigateTo(ctx, 'admin:dashboard', updatedUser, { pushToHistory: false });
  }
};
