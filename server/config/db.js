import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { config } from './config.js';
import { User } from '../models/User.js';
import { Settings } from '../models/Settings.js';
import { Transaction } from '../models/Transaction.js';
import { jsonDb } from '../store/jsonDb.js';

let isMongoConnected = false;

export async function connectDB() {
  if (isMongoConnected) return true;

  if (!config.mongodbUri) {
    logger.warn('MONGODB_URI is not set. Bot will run with persistent Local JSON Database fallback.');
    return false;
  }

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(config.mongodbUri, {
      serverSelectionTimeoutMS: 3000,
    });
    isMongoConnected = true;
    logger.info('MongoDB connected successfully!');
    
    // Seed default settings if empty
    await seedSettings();
    return true;
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    logger.warn('MongoDB connection failed. Bot will run with persistent Local JSON Database fallback.');
    return false;
  }
}

async function seedSettings() {
  try {
    const existing = await Settings.findOne({ key: 'global' });
    if (!existing) {
      const defaultSettings = new Settings({
        key: 'global',
        pricePterodactyl: config.defaults.pricePterodactyl,
        priceMysql: config.defaults.priceMysql,
        autoGoPayWebhook: config.defaults.autoGoPayWebhook
      });
      await defaultSettings.save();
      logger.info('Seeded default settings in MongoDB.');
    }
  } catch (err) {
    logger.error('Failed to seed settings in MongoDB', err);
  }
}

// UNIFIED DB INTERFACE (Seamlessly switches between MongoDB and Local JSON Fallback)
export const db = {
  isMongo: () => isMongoConnected,

  // --- USER OPERATIONS ---
  getUser: async (telegramId) => {
    const id = parseInt(telegramId, 10);
    if (isMongoConnected) {
      try {
        let user = await User.findOne({ telegramId: id });
        if (!user) {
          // Check if admin
          const role = id === config.adminId ? 'admin' : 'user';
          user = new User({ telegramId: id, role });
          await user.save();
        }
        return user.toObject();
      } catch (err) {
        logger.error(`MongoDB error fetching user ${id}, falling back`, err);
        return jsonDb.getUser(id);
      }
    } else {
      let user = jsonDb.getUser(id);
      if (!user) {
        const role = id === config.adminId ? 'admin' : 'user';
        user = jsonDb.createUser({ telegramId: id, role });
      }
      return user;
    }
  },

  updateUser: async (telegramId, updateData) => {
    const id = parseInt(telegramId, 10);
    if (isMongoConnected) {
      try {
        // Ensure role is admin if telegramId match adminId
        if (id === config.adminId) {
          updateData.role = 'admin';
        }
        const user = await User.findOneAndUpdate(
          { telegramId: id },
          { $set: updateData },
          { new: true, upsert: true }
        );
        return user.toObject();
      } catch (err) {
        logger.error(`MongoDB error updating user ${id}, falling back`, err);
        return jsonDb.updateUser(id, updateData);
      }
    } else {
      if (id === config.adminId) {
        updateData.role = 'admin';
      }
      return jsonDb.updateUser(id, updateData);
    }
  },

  getAllUsers: async () => {
    if (isMongoConnected) {
      try {
        const users = await User.find({});
        return users.map(u => u.toObject());
      } catch (err) {
        logger.error('MongoDB error fetching all users, falling back', err);
        return jsonDb.getAllUsers();
      }
    } else {
      return jsonDb.getAllUsers();
    }
  },

  // --- SETTINGS OPERATIONS ---
  getSettings: async () => {
    if (isMongoConnected) {
      try {
        let settings = await Settings.findOne({ key: 'global' });
        if (!settings) {
          settings = new Settings({
            key: 'global',
            pricePterodactyl: config.defaults.pricePterodactyl,
            priceMysql: config.defaults.priceMysql,
            autoGoPayWebhook: config.defaults.autoGoPayWebhook
          });
          await settings.save();
        }
        return settings.toObject();
      } catch (err) {
        logger.error('MongoDB error fetching settings, falling back', err);
        return jsonDb.getSettings();
      }
    } else {
      return jsonDb.getSettings();
    }
  },

  updateSettings: async (updateData) => {
    if (isMongoConnected) {
      try {
        const settings = await Settings.findOneAndUpdate(
          { key: 'global' },
          { $set: updateData },
          { new: true, upsert: true }
        );
        return settings.toObject();
      } catch (err) {
        logger.error('MongoDB error updating settings, falling back', err);
        return jsonDb.updateSettings(updateData);
      }
    } else {
      return jsonDb.updateSettings(updateData);
    }
  },

  // --- TRANSACTION OPERATIONS ---
  getTransaction: async (txId) => {
    if (isMongoConnected) {
      try {
        const tx = await Transaction.findOne({ txId });
        return tx ? tx.toObject() : null;
      } catch (err) {
        logger.error(`MongoDB error fetching tx ${txId}, falling back`, err);
        return jsonDb.getTransaction(txId);
      }
    } else {
      return jsonDb.getTransaction(txId);
    }
  },

  createTransaction: async (txData) => {
    if (isMongoConnected) {
      try {
        const tx = new Transaction(txData);
        await tx.save();
        return tx.toObject();
      } catch (err) {
        logger.error('MongoDB error creating transaction, falling back', err);
        return jsonDb.createTransaction(txData);
      }
    } else {
      return jsonDb.createTransaction(txData);
    }
  },

  updateTransaction: async (txId, updateData) => {
    if (isMongoConnected) {
      try {
        const tx = await Transaction.findOneAndUpdate(
          { txId },
          { $set: updateData },
          { new: true }
        );
        return tx ? tx.toObject() : null;
      } catch (err) {
        logger.error(`MongoDB error updating tx ${txId}, falling back`, err);
        return jsonDb.updateTransaction(txId, updateData);
      }
    } else {
      return jsonDb.updateTransaction(txId, updateData);
    }
  },

  getTransactionsByUserId: async (telegramId) => {
    const id = parseInt(telegramId, 10);
    if (isMongoConnected) {
      try {
        const txs = await Transaction.find({ telegramId: id }).sort({ createdAt: -1 });
        return txs.map(t => t.toObject());
      } catch (err) {
        logger.error(`MongoDB error fetching user transactions for ${id}, falling back`, err);
        return jsonDb.getTransactionsByUserId(id);
      }
    } else {
      return jsonDb.getTransactionsByUserId(id);
    }
  },

  getAllTransactions: async () => {
    if (isMongoConnected) {
      try {
        const txs = await Transaction.find({}).sort({ createdAt: -1 });
        return txs.map(t => t.toObject());
      } catch (err) {
        logger.error('MongoDB error fetching all transactions, falling back', err);
        return jsonDb.getAllTransactions();
      }
    } else {
      return jsonDb.getAllTransactions();
    }
  }
};
