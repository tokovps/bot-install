import mongoose from 'mongoose';

const SettingsSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'global' },
  autoGoPayApiKey: { type: String, default: '' },
  autoGoPayQris: { type: String, default: '' },
  autoGoPayWebhook: { type: String, default: '/api/webhooks/gopay' },
  pricePterodactyl: { type: Number, default: 15000 },
  priceMysql: { type: Number, default: 5000 },
  prices: {
    type: Map,
    of: Number,
    default: {
      'install:panel': 15000,
      'install:mysql': 5000,
      'install:wings': 10000,
      'install:docker': 8000,
      'install:nginx': 5000,
      'install:ssl': 3000,
      'install:nodejs': 7000
    }
  },
  updatedAt: { type: Date, default: Date.now }
});

SettingsSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

export const Settings = mongoose.models.Settings || mongoose.model('Settings', SettingsSchema);
