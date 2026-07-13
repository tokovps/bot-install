import fs from 'fs';
import path from 'path';
import { db } from '../config/db.js';
import { logger } from '../utils/logger.js';
import { EditorEngine } from './editor.js';

// Page Registry
const pages = new Map();

/**
 * Autoloader for Pages
 */
export async function loadPages() {
  const pagesDir = path.join(process.cwd(), 'server', 'pages');
  
  if (!fs.existsSync(pagesDir)) {
    fs.mkdirSync(pagesDir, { recursive: true });
  }

  const files = fs.readdirSync(pagesDir);
  for (const file of files) {
    if (file.endsWith('.js') && file !== 'index.js') {
      try {
        const filePath = path.join(pagesDir, file);
        // Dynamic import using file:// protocol for compatibility on Windows/Linux
        const module = await import(`file://${filePath}`);
        const page = module.default || module;
        
        if (page && page.id && typeof page.render === 'function') {
          pages.set(page.id, page);
          logger.info(`Loaded page: ${page.id} (${file})`);
        } else {
          logger.warn(`Skipping invalid page file: ${file}`);
        }
      } catch (err) {
        logger.error(`Error loading page ${file}`, err);
      }
    }
  }
}

export const NavigationEngine = {
  /**
   * Navigate to a target page
   * @param {Object} ctx - Telegraf context
   * @param {string} pageId - Target page ID
   * @param {Object} user - User document
   * @param {Object} options - Navigation options
   */
  navigateTo: async (ctx, pageId, user, options = {}) => {
    const { pushToHistory = true } = options;
    
    const page = pages.get(pageId);
    if (!page) {
      logger.error(`Page not found: ${pageId}`);
      // Fallback to home
      if (pageId !== 'home') {
        return NavigationEngine.navigateTo(ctx, 'home', user, { pushToHistory: false });
      }
      return;
    }

    // Capture old page for history
    const oldPage = user.currentPage;
    let history = [...(user.navigationHistory || [])];

    if (pushToHistory && oldPage && oldPage !== pageId && oldPage !== 'home' && pageId !== 'home') {
      // Avoid duplicates in history
      if (history[history.length - 1] !== oldPage) {
        history.push(oldPage);
      }
    }

    // If navigating to home, clear history
    if (pageId === 'home') {
      history = [];
    }

    // Update user state first so render can use accurate navigation metadata
    const updatedUser = await db.updateUser(user.telegramId, {
      currentPage: pageId,
      navigationHistory: history
    });

    try {
      // Render the page
      const renderObj = await page.render(updatedUser);
      
      // Prepare options for Keyboard Engine
      const kbOptions = {
        currentPage: pageId,
        hasHistory: history.length > 0,
        cancelCallback: renderObj.cancelCallback || null
      };
      
      // Process keyboard using our Keyboard Engine
      if (renderObj.keyboard && typeof renderObj.keyboard.reply_markup === 'undefined') {
        // Keyboard needs builder processing
        const { Keyboard } = await import('./keyboard.js');
        renderObj.keyboard = Keyboard.create(renderObj.keyboard, kbOptions);
      }

      // Execute safe edit through Editor Engine
      await EditorEngine.editMessage(ctx, renderObj, updatedUser);
    } catch (err) {
      logger.error(`Failed to render page: ${pageId}`, err);
    }
  },

  /**
   * Go back to the previous page
   */
  goBack: async (ctx, user) => {
    const history = [...(user.navigationHistory || [])];
    if (history.length === 0) {
      return NavigationEngine.navigateTo(ctx, 'home', user, { pushToHistory: false });
    }

    const previousPage = history.pop();
    
    // Update user history
    const updatedUser = await db.updateUser(user.telegramId, {
      navigationHistory: history
    });

    await NavigationEngine.navigateTo(ctx, previousPage, updatedUser, { pushToHistory: false });
  },

  /**
   * Refresh current page
   */
  refresh: async (ctx, user) => {
    await NavigationEngine.navigateTo(ctx, user.currentPage, user, { pushToHistory: false });
  }
};
