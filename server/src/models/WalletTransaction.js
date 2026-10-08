import mongoose from 'mongoose';
import { WALLET_TRANSACTION_TYPES } from '../constants/academicRules.js';
import { relatedRefSchema } from './sharedSchemas.js';

// Append-only ledger (#89). Never update or delete a transaction; correct mistakes
// with a new one. Amounts are positive piastres; `type` gives the direction.
const walletTransactionSchema = new mongoose.Schema(
  {
    wallet: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true },
    type: { type: String, enum: WALLET_TRANSACTION_TYPES, required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    balanceAfter: { type: Number, required: true, min: 0, validate: Number.isInteger },
    related: { type: relatedRefSchema, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

walletTransactionSchema.index({ wallet: 1, createdAt: -1 });

export const WalletTransaction = mongoose.model('WalletTransaction', walletTransactionSchema);
