import mongoose from 'mongoose';

const TransactionSchema = new mongoose.Schema({
  txId: { type: String, required: true, unique: true, index: true },
  telegramId: { type: Number, required: true, index: true },
  amount: { type: Number, required: true },
  type: { type: String, enum: ['topup', 'purchase'], required: true },
  status: { type: String, enum: ['pending', 'completed', 'failed'], default: 'pending' },
  description: { type: String, default: '' },
  qrUrl: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

TransactionSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

export const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', TransactionSchema);
