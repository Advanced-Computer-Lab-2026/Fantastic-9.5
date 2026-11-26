import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { ExtraHoursPayment } from '../../src/models/ExtraHoursPayment.js';
import { DeferredCharge } from '../../src/models/DeferredCharge.js';
import { ExtraHoursReversal } from '../../src/models/ExtraHoursReversal.js';

export const financeIds = {
  payment: '800000000000000000000031',
  refundedPayment: '800000000000000000000032',
  charge: '800000000000000000000033',
  walletTransaction: '900000000000000000000031',
  request: '700000000000000000000031',
  term: '600000000000000000000031',
  course: '500000000000000000000031',
  student: '400000000000000000000031',
  advisor: '400000000000000000000032',
  coordinator: '400000000000000000000033',
  profile: '300000000000000000000031',
};

function query(value, populates = []) {
  const chain = {
    populate: (path) => { populates.push(typeof path === 'string' ? path : path.path); return chain; },
    select: () => chain, sort: () => chain, session: () => chain,
    lean: async () => { const current = value(); return current ? structuredClone(current) : null; },
  };
  return chain;
}

// Read-only mocks for the #101 record details. The populated documents are built
// here, so the service only has to read them. These tests never touch the database.
export function extraHoursFinanceFixture(t) {
  const request = {
    _id: financeIds.request,
    term: { _id: financeIds.term, academicYear: '2026/2027', season: 'winter' },
    totalHours: 4,
    totalAmount: 320000,
    decision: 'approved',
    decisionNote: 'Approved for the retake.',
    decidedBy: { _id: financeIds.coordinator, fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg', role: 'coordinator' },
    decidedAt: new Date('2026-10-20T09:00:00Z'),
    requestedBy: { _id: financeIds.advisor, fullName: 'Amr Talaat', email: 'amr.talaat@guc.edu.eg', role: 'advisor' },
    settlementOption: 'payNow',
    activatedAt: new Date('2026-10-22T09:00:00Z'),
    revokedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    cancelReason: null,
    items: [
      { course: { _id: financeIds.course, code: 'CSEN 301', name: 'Data Structures and Algorithms', creditHours: 6 },
        hours: 2, kind: 'repeated', unitPrice: 100000, subtotal: 200000 },
      { course: { _id: '500000000000000000000032', code: 'MATH 301', name: 'Mathematics III', creditHours: 8 },
        hours: 2, kind: 'new', unitPrice: 80000, subtotal: 160000 },
    ],
  };

  const state = {
    actor: { _id: financeIds.coordinator, role: 'coordinator' },
    request,
    profile: { _id: financeIds.profile, user: financeIds.student, studentId: '64-12345', major: 'CS' },
    student: { _id: financeIds.student, fullName: 'Omar Khaled', email: 'omar.khaled@student.guc.edu.eg' },
    payment: {
      _id: financeIds.payment, request: request._id, student: financeIds.student, attempt: 1,
      method: 'wallet', amount: 320000, status: 'succeeded', reference: 'PAY-2026-000001',
      walletTransaction: { _id: financeIds.walletTransaction, type: 'paymentDebit', amount: 320000,
        balanceAfter: 0, createdAt: new Date('2026-10-22T09:00:00Z') },
      completedAt: new Date('2026-10-22T09:00:00Z'), createdAt: new Date('2026-10-22T08:59:00Z'),
    },
    refundedPayment: {
      _id: financeIds.refundedPayment, request: request._id, student: financeIds.student, attempt: 2,
      method: 'gateway', amount: 200000, status: 'succeeded', reference: 'PAY-2026-000002',
      walletTransaction: null, completedAt: new Date('2026-10-22T10:00:00Z'),
      createdAt: new Date('2026-10-22T09:59:00Z'),
    },
    charge: {
      _id: financeIds.charge, request: request._id, student: financeIds.student, amount: 320000,
      installment: { label: 'Winter 2026/2027 - Installment 2', dueDate: new Date('2026-11-15T00:00:00Z') },
      reference: 'DEF-2026-000001', status: 'outstanding',
      confirmedAt: new Date('2026-10-22T09:00:00Z'), cancelledAt: null,
      createdAt: new Date('2026-10-22T08:59:00Z'),
    },
    reversal: {
      _id: '800000000000000000000034', request: request._id, student: financeIds.student,
      kind: 'refund', payment: financeIds.refundedPayment, deferredCharge: undefined,
      walletTransaction: financeIds.walletTransaction, amount: 200000,
      performedBy: { _id: financeIds.coordinator, fullName: 'Mona Saleh', email: 'mona.saleh@guc.edu.eg', role: 'coordinator' },
      reason: 'Cancelled by administrator/coordinator', createdAt: new Date('2026-10-25T09:00:00Z'),
    },
  };

  const withRequest = (record) => ({ ...record, student: { ...state.student }, request });

  // The populated paths are recorded, so a test can prove that a deferred charge
  // never populates a path it does not have (a wallet payment only).
  state.populates = [];

  t.mock.method(User, 'findById', () => ({ select: async () => ({ ...state.actor, isActive: true,
    fullName: 'Test Actor', email: 'actor@guc.edu.eg' }) }));
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  t.mock.method(StudentProfile, 'find', ({ user }) => query(() =>
    user.$in.map(String).includes(state.profile.user) ? [state.profile] : []));
  const matchesDate = (record, filter) => (!filter.createdAt?.$gte || record.createdAt >= filter.createdAt.$gte)
    && (!filter.createdAt?.$lt || record.createdAt < filter.createdAt.$lt);
  t.mock.method(ExtraHoursPayment, 'find', (filter = {}) => query(() =>
    [state.payment, state.refundedPayment]
      .filter((payment) => (!filter.method || payment.method === filter.method) && matchesDate(payment, filter))
      .map(withRequest)));
  t.mock.method(DeferredCharge, 'find', (filter = {}) => query(() =>
    [state.charge].filter((charge) => matchesDate(charge, filter)).map(withRequest)));
  t.mock.method(ExtraHoursReversal, 'find', () => query(() => [state.reversal]));
  t.mock.method(ExtraHoursPayment, 'findById', (id) => query(() => {
    if (String(id) === financeIds.payment) return withRequest(state.payment);
    if (String(id) === financeIds.refundedPayment) return withRequest(state.refundedPayment);
    return null;
  }, state.populates));
  t.mock.method(DeferredCharge, 'findById', (id) => query(() => (
    String(id) === financeIds.charge ? withRequest(state.charge) : null), state.populates));
  t.mock.method(ExtraHoursReversal, 'findOne', (filter) => query(() => {
    const target = String(filter.payment ?? filter.deferredCharge);
    return target === String(state.reversal.payment ?? state.reversal.deferredCharge) ? state.reversal : null;
  }));
  return state;
}
