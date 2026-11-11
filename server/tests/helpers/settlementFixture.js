import { User } from '../../src/models/User.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../../src/models/ExtraHoursPayment.js';
import { DeferredCharge } from '../../src/models/DeferredCharge.js';
import { ExtraHoursReversal } from '../../src/models/ExtraHoursReversal.js';
import { Wallet } from '../../src/models/Wallet.js';
import { WalletTransaction } from '../../src/models/WalletTransaction.js';
import { Schedule } from '../../src/models/Schedule.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { ids } from './templateFixture.js';

function query(read) {
  const chain = { select: () => chain, populate: () => chain, sort: () => chain,
    lean: async () => structuredClone(read()), then: (yes, no) => Promise.resolve().then(read).then(yes, no) };
  return chain;
}

export function settlementFixture(t) {
  const approved = { _id: ids.template, student: ids.user,
    term: { _id: ids.term, academicYear: '2026/2027', season: 'winter' },
    items: [{ course: { _id: ids.course, code: 'CSEN 901', name: 'Artificial Intelligence' },
      hours: 2, kind: 'new', unitPrice: 80000, subtotal: 160000 }], totalHours: 2, totalAmount: 160000,
    decision: 'approved', decisionNote: 'Eligible for the requested hours.', decidedAt: new Date(),
    settlementOption: null, withdrawnAt: null, activatedAt: null, revokedAt: null, cancelledAt: null,
    createdAt: new Date(), __v: 0 };
  const state = { active: true, role: 'student', profile: { studentType: 'advising' }, updates: [], reads: [],
    requests: [approved, { ...structuredClone(approved), _id: ids.offering, student: ids.other }], race: null };
  t.mock.method(User, 'findById', () => query(() => ({ _id: ids.user, isActive: state.active, role: state.role,
    fullName: 'Test Student', email: 'test.student@student.guc.edu.eg' })));
  t.mock.method(StudentProfile, 'findOne', (filter) => { state.profileFilter = filter; return query(() => state.profile); });
  t.mock.method(ExtraHoursRequest, 'find', (filter) => { state.reads.push(filter);
    return query(() => state.requests.filter((item) => item.student === filter.student && item.decision === filter.decision)); });
  t.mock.method(ExtraHoursRequest, 'findOne', (filter) => query(() => state.requests.find((item) =>
    item._id === filter._id && item.student === filter.student) ?? null));
  t.mock.method(ExtraHoursRequest, 'findOneAndUpdate', (filter, update, options) => {
    state.updates.push({ filter, update, options });
    return query(() => {
      const item = state.requests.find((record) => record._id === filter._id && record.student === filter.student);
      state.race?.(item); state.race = null;
      if (!item || item.decision !== filter.decision || item.settlementOption != null || item.withdrawnAt != null
        || item.activatedAt != null || item.revokedAt != null || item.cancelledAt != null
        || (item.__v ?? 0) !== (filter.__v ?? 0)) return null;
      Object.assign(item, update.$set); item.__v = (item.__v ?? 0) + update.$inc.__v;
      return item;
    });
  });
  for (const model of [Wallet, WalletTransaction, ExtraHoursPayment, DeferredCharge, ExtraHoursReversal, Schedule, CourseOffering]) {
    for (const method of ['create', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'insertMany', 'bulkWrite']) {
      t.mock.method(model, method, () => { throw new Error(`Choice attempted an unrelated ${model.modelName}.${method} write`); });
    }
    t.mock.method(model.prototype, 'save', () => { throw new Error('Choice attempted an unrelated save'); });
  }
  return state;
}
