// #89: read-only balance and ledger for the signed-in advising student.
import mongoose from 'mongoose';
import { StudentProfile } from '../models/StudentProfile.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { WALLET_CURRENCY, WALLET_MINOR_UNIT_FACTOR } from '../constants/academicRules.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';

const PAGE_SIZE = 20;

export async function getMyWallet(cursor, actor) {
  if (actor?.role !== 'student') throw new ForbiddenError('Only advising students can view their own wallet.');
  const profile = await StudentProfile.findOne({ user: actor.id }).lean();
  if (!profile) throw new NotFoundError('Your student profile is unavailable. Contact an Administrator.');
  if (profile.studentType !== 'advising') throw new ForbiddenError('Wallet access is available only to advising students.');
  // A snapshot keeps the balance and ledger consistent if a payment posts during this read.
  return mongoose.connection.transaction(async (session) => {
    const wallet = await Wallet.findOne({ student: actor.id }).session(session).select('balance updatedAt').lean();
    const metadata = { currency: WALLET_CURRENCY, minorUnitFactor: WALLET_MINOR_UNIT_FACTOR };
    if (!wallet) return { wallet: null, transactions: [], nextCursor: null, ...metadata };
    const filter = { wallet: wallet._id };
    if (cursor) filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
    ];
    const records = await WalletTransaction.find(filter).session(session)
      .select('type amount balanceAfter related createdAt').sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE + 1).lean();
    const transactions = records.slice(0, PAGE_SIZE);
    const last = transactions.at(-1);
    const nextCursor = records.length > PAGE_SIZE
      ? Buffer.from(JSON.stringify([new Date(last.createdAt).toISOString(), String(last._id)])).toString('base64url') : null;
    return { wallet, transactions, nextCursor, ...metadata };
  }, { readConcern: { level: 'snapshot' }, readPreference: 'primary' });
}
