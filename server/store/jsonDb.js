import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger.js';

const dbPath = path.join(process.cwd(), 'server', 'store', 'local_db.json');

// In-memory cache
let data = {
  users: [],
  settings: {
    key: 'global',
    autoGoPayApiKey: 'gopay_test_key_123',
    autoGoPayQris: '00020101021126570014ID102022115656501134567890123456785204000053033605802ID5914AutoGoPay Test6005Bogor61051610062070703A016304A1B2',
    autoGoPayWebhook: '/api/webhooks/gopay',
    pricePterodactyl: 15000,
    priceMysql: 5000,
    prices: {
      'install:panel': 15000,
      'install:mysql': 5000,
      'install:wings': 10000,
      'install:docker': 8000,
      'install:nginx': 5000,
      'install:ssl': 3000,
      'install:nodejs': 7000
    }
  },
  transactions: []
};

// Ensure directory exists
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

// Load data if exists
if (fs.existsSync(dbPath)) {
  try {
    const raw = fs.readFileSync(dbPath, 'utf8');
    const parsed = JSON.parse(raw);
    data = { ...data, ...parsed };
    logger.info('Local JSON DB loaded successfully!');
  } catch (err) {
    logger.error('Failed to parse local JSON DB, using clean state.', err);
  }
}

function saveToDisk() {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    logger.error('Failed to write local JSON DB to disk', err);
  }
}

export const jsonDb = {
  // USER METHODS
  getUser: (telegramId) => {
    const user = data.users.find(u => u.telegramId === telegramId);
    if (!user) return null;
    return { ...user };
  },
  
  createUser: (userData) => {
    const newUser = {
      telegramId: userData.telegramId,
      username: userData.username || '',
      balance: userData.balance || 0,
      anchorMessageId: userData.anchorMessageId || null,
      anchorChatId: userData.anchorChatId || null,
      currentPage: userData.currentPage || 'home',
      navigationHistory: userData.navigationHistory || [],
      role: userData.role || 'user',
      isInstalling: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    data.users.push(newUser);
    saveToDisk();
    return { ...newUser };
  },
  
  updateUser: (telegramId, updateData) => {
    let index = data.users.findIndex(u => u.telegramId === telegramId);
    if (index === -1) {
      // Create user if they don't exist
      const user = jsonDb.createUser({ telegramId, ...updateData });
      return user;
    }
    
    data.users[index] = {
      ...data.users[index],
      ...updateData,
      updatedAt: new Date().toISOString()
    };
    saveToDisk();
    return { ...data.users[index] };
  },

  getAllUsers: () => {
    return [...data.users];
  },

  // SETTINGS METHODS
  getSettings: () => {
    return { ...data.settings };
  },

  updateSettings: (updateData) => {
    data.settings = {
      ...data.settings,
      ...updateData,
      updatedAt: new Date().toISOString()
    };
    saveToDisk();
    return { ...data.settings };
  },

  // TRANSACTION METHODS
  getTransaction: (txId) => {
    const tx = data.transactions.find(t => t.txId === txId);
    if (!tx) return null;
    return { ...tx };
  },

  createTransaction: (txData) => {
    const newTx = {
      txId: txData.txId,
      telegramId: txData.telegramId,
      amount: txData.amount,
      type: txData.type,
      status: txData.status || 'pending',
      description: txData.description || '',
      qrUrl: txData.qrUrl || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    data.transactions.push(newTx);
    saveToDisk();
    return { ...newTx };
  },

  updateTransaction: (txId, updateData) => {
    const index = data.transactions.findIndex(t => t.txId === txId);
    if (index === -1) return null;
    data.transactions[index] = {
      ...data.transactions[index],
      ...updateData,
      updatedAt: new Date().toISOString()
    };
    saveToDisk();
    return { ...data.transactions[index] };
  },

  getTransactionsByUserId: (telegramId) => {
    return data.transactions.filter(t => t.telegramId === telegramId);
  },

  getAllTransactions: () => {
    return [...data.transactions];
  }
};
