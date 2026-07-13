import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  telegramId: { type: Number, required: true, unique: true, index: true },
  username: { type: String, default: '' },
  balance: { type: Number, default: 0 },
  anchorMessageId: { type: Number, default: null },
  anchorChatId: { type: Number, default: null },
  currentPage: { type: String, default: 'home' },
  navigationHistory: { type: [String], default: [] },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  isInstalling: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Update the updatedAt timestamp on save
UserSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// To handle case where database is not fully connected, we export the mongoose model
// If mongoose is not initialized or we are mocking, we can use a helper.
export const User = mongoose.models.User || mongoose.model('User', UserSchema);
