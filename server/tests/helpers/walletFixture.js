import mongoose from 'mongoose';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { Wallet } from '../../src/models/Wallet.js';
import { WalletTransaction } from '../../src/models/WalletTransaction.js';
import { ids } from './templateFixture.js';

function query(read, observe = {}) {
  let fields; let max = Infinity;
  const chain = {
    select: (value) => { fields = value.split(' '); observe.selection = value; return chain; },
    session: (value) => { observe.session = value; return chain; },
    sort: (value) => { observe.sort = value; return chain; },
    limit: (value) => { max = value; observe.limit = value; return chain; },
    lean: async () => {
      const result = structuredClone(read());
      const select = (record) => !record || !fields ? record
        : Object.fromEntries(Object.entries(record).filter(([key]) => key === '_id' || fields.includes(key)));
      return Array.isArray(result) ? result.slice(0, max).map(select) : select(result);
    },
    then: (resolve, reject) => Promise.resolve(read()).then(resolve, reject),
  };
  return chain;
}

export function walletFixture(t) {
  const state = { role: 'student', active: true, snapshots: 0, writes: [],
    profile: { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'advising', major: 'CS', currentSemester: 3,
      faculty: 'MET', academicStanding: 'probation', advisingReason: 'probation', enrollmentStatus: 'active' },
    wallets: [{ _id: ids.template, student: ids.user, balance: 40001, updatedAt: new Date('2026-10-02T10:00:00Z') },
      { _id: ids.offering, student: ids.other, balance: 999999 }],
    transactions: [
      { _id: ids.lecture, wallet: ids.template, type: 'refundCredit', amount: 50001, balanceAfter: 50001,
        related: { kind: 'extraHoursRequest', item: ids.course }, createdAt: new Date('2026-10-01T10:00:00Z') },
      { _id: ids.tutorial, wallet: ids.template, type: 'paymentDebit', amount: 10000, balanceAfter: 40001,
        related: { kind: 'payment', item: ids.term }, createdAt: new Date('2026-10-02T10:00:00Z') },
      { _id: ids.other, wallet: ids.offering, type: 'refundCredit', amount: 999999, balanceAfter: 999999,
        related: null, createdAt: new Date('2026-10-03T10:00:00Z') },
    ],
  };
  t.mock.method(User, 'findById', () => query(() => ({ _id: ids.user, role: state.role, isActive: state.active,
    fullName: 'Omar Khaled', email: 'omar@student.guc.edu.eg' })));
  t.mock.method(StudentProfile, 'findOne', (filter) => {
    state.profileFilter = filter; return query(() => state.profile);
  });
  t.mock.method(Wallet, 'findOne', (filter) => {
    state.walletFilter = filter; state.walletQuery = {};
    return query(() => state.wallets.find((wallet) => String(wallet.student) === String(filter.student)) ?? null, state.walletQuery);
  });
  t.mock.method(WalletTransaction, 'find', (filter) => {
    state.historyFilter = filter; state.historyQuery = {};
    return query(() => state.transactions.filter((item) => {
      if (String(item.wallet) !== String(filter.wallet)) return false;
      if (!filter.$or) return true;
      const date = new Date(item.createdAt).getTime();
      return date < filter.$or[0].createdAt.$lt.getTime()
        || (date === filter.$or[1].createdAt.getTime() && String(item._id) < filter.$or[1]._id.$lt);
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || String(b._id).localeCompare(String(a._id))), state.historyQuery);
  });
  t.mock.method(mongoose.connection, 'transaction', async (callback, options) => {
    state.snapshots += 1; state.snapshotOptions = options; state.session = { isolatedReadSnapshot: true };
    return callback(state.session);
  });
  // Any wallet/ledger write during a view is a test failure; no shared DB is used.
  for (const model of [Wallet, WalletTransaction]) {
    for (const method of ['create', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'insertMany', 'bulkWrite']) {
      t.mock.method(model, method, () => { state.writes.push(method); throw new Error('Wallet view attempted a write'); });
    }
    t.mock.method(model.prototype, 'save', () => { state.writes.push('save'); throw new Error('Wallet view attempted a save'); });
  }
  return state;
}
