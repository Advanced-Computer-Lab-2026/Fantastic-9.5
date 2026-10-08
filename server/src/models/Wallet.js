import mongoose from 'mongoose';

// Balance is in piastres (integer minor units) to avoid floating-point errors.
// Change it only with an atomic $inc in the same transaction that appends the
// matching WalletTransaction.
const walletSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  },
  { timestamps: true }
);

export const Wallet = mongoose.model('Wallet', walletSchema);
