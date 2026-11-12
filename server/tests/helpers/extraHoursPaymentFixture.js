import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { CourseRecord } from '../../src/models/CourseRecord.js';
import { DeferredCharge } from '../../src/models/DeferredCharge.js';
import { ExtraHoursPayment } from '../../src/models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../../src/models/ExtraHoursRequest.js';
import { Schedule } from '../../src/models/Schedule.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';
import { Wallet } from '../../src/models/Wallet.js';
import { WalletTransaction } from '../../src/models/WalletTransaction.js';
import { ids } from './templateFixture.js';

const copy = (value) => value == null ? value : JSON.parse(JSON.stringify(value));
function matches(row, filter) {
  return Object.entries(filter).every(([key, wanted]) => {
    if (key === '$or') return wanted.some((part) => matches(row, part));
    const actual = row[key];
    if (wanted === null) return actual == null;
    if (wanted?.$exists !== undefined) return (actual !== undefined) === wanted.$exists;
    if (wanted?.$in) return wanted.$in.some((item) => String(item) === String(actual));
    if (wanted?.$ne === null) return actual != null;
    if (wanted?.$gte !== undefined) return actual >= wanted.$gte;
    if (wanted?.$lte !== undefined) return actual <= wanted.$lte;
    if (wanted?.$elemMatch) return actual.some((item) => matches(item, wanted.$elemMatch));
    return String(actual) === String(wanted);
  });
}

function query(read) {
  let sort;
  const chain = {
    select: () => chain, populate: () => chain, session: () => chain,
    sort: (value) => { sort = value; return chain; },
    lean: async () => copy(read(sort)), then: (yes, no) => Promise.resolve().then(() => copy(read(sort))).then(yes, no),
  };
  return chain;
}

export function extraHoursPaymentFixture(t) {
  const oldOffering = '200000000000000000000004';
  const oldCourse = '300000000000000000000004';
  const amount = 160000;
  const s = {
    role: 'student', failScheduleWrite: false, failDeferredChargeWrite: false, returnUnknown: false,
    expireResponseLost: false, beforeExpire: null, calls: [], checkouts: new Map(),
    db: {
      profiles: [{ user: ids.user, studentType: 'advising', major: 'CS', currentSemester: 5, academicStanding: 'good' }],
      terms: [{ _id: ids.term, season: 'winter' }],
      requests: [{ _id: ids.template, student: ids.user, term: ids.term, items: [{ course: ids.course }], totalAmount: amount,
        totalHours: 2, decision: 'approved', settlementOption: 'payNow', activatedAt: null, __v: 1 }],
      wallets: [{ _id: ids.other, student: ids.user, balance: amount + 2500 }],
      schedules: [{ _id: '800000000000000000000001', student: ids.user, term: ids.term, __v: 4,
        entries: [{ offering: oldOffering, lectureSlot: ids.lecture }] }],
      offerings: [
        { _id: ids.offering, term: ids.term, isPublished: true, eligibleGroups: [{ major: 'CS', semester: 5 }],
          course: { _id: ids.course, code: 'CSEN 901', creditHours: 2, prerequisites: [], offeringSeasons: ['winter'] } },
        { _id: oldOffering, term: ids.term, isPublished: true, course: { _id: oldCourse, creditHours: 30 } },
      ],
      records: [], payments: [], ledger: [], charges: [],
    },
  };
  let session;
  const transactionContext = new AsyncLocalStorage();
  let tail = Promise.resolve();
  t.mock.method(mongoose.connection, 'transaction', (run) => {
    const transaction = tail.then(async () => {
      session = {};
      const snapshot = copy(s.db);
      try { return await transactionContext.run(session, () => run(session)); } catch (error) { s.db = snapshot; throw error; }
      finally { session = null; }
    });
    tail = transaction.catch(() => {});
    return transaction;
  });
  t.mock.method(User, 'findById', (id) => query(() => ({ _id: id, role: s.role, isActive: true })));
  function data(model, key) {
    const rows = () => s.db[key];
    const list = (filter) => rows().filter((row) => matches(key === 'offerings' ? { ...row, course: row.course._id } : row, filter));
    t.mock.method(model, 'find', (filter) => query(() => list(filter)));
    t.mock.method(model, 'findById', (id) => query(() => list({ _id: id })[0]));
    t.mock.method(model, 'findOne', (filter) => query((sort) => {
      const found = list(filter);
      return sort?.attempt === -1 ? found.sort((a, b) => b.attempt - a.attempt)[0] : found[0];
    }));
    t.mock.method(model, 'exists', (filter) => query(() => list(filter)[0]?._id ?? null));
    if (!['requests', 'wallets', 'payments', 'ledger', 'schedules', 'charges'].includes(key)) return;
    const update = (filter, changes, options) => {
      const choosing = key === 'requests' && filter.settlementOption === null
        && Object.keys(changes.$set ?? {}).length === 1 && changes.$set.settlementOption;
      if (key !== 'payments' && !choosing) assert.ok(session && options.session === session, `${key} write outside transaction`);
      const row = list(filter)[0];
      if (!row || (key === 'schedules' && s.failScheduleWrite)) return null;
      Object.assign(row, copy(changes.$set));
      for (const [field, value] of Object.entries(changes.$inc ?? {})) row[field] = (row[field] ?? 0) + value;
      if (changes.$push?.entries) row.entries.push(...copy(changes.$push.entries.$each));
      return row;
    };
    t.mock.method(model, 'findOneAndUpdate', (filter, changes, options) => query(() => update(filter, changes, options)));
    t.mock.method(model, 'updateOne', async (filter, changes, options) => ({ matchedCount: Number(Boolean(update(filter, changes, options))) }));
    t.mock.method(model, 'create', async (entries, options) => {
      assert.ok(session && options.session === session, `${key} create outside transaction`);
      if (key === 'charges' && s.failDeferredChargeWrite) throw Object.assign(new Error('Simulated charge insert conflict'), { code: 11000 });
      const created = [];
      for (const input of entries) {
        const document = new model(input);
        await document.validate();
        const row = { ...copy(document), createdAt: new Date().toISOString(), __v: 0 };
        created.push(row);
        rows().push(row);
      }
      return created;
    });
  }
  for (const [model, key] of [[StudentProfile, 'profiles'], [AcademicTerm, 'terms'], [ExtraHoursRequest, 'requests'],
    [Wallet, 'wallets'], [WalletTransaction, 'ledger'], [ExtraHoursPayment, 'payments'], [Schedule, 'schedules'],
    [CourseOffering, 'offerings'], [CourseRecord, 'records'], [DeferredCharge, 'charges']]) data(model, key);

  const nativeFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const endpoint = new URL(url);
    if (endpoint.origin !== 'https://api.stripe.com') return nativeFetch(url, options);
    assert.equal(transactionContext.getStore(), undefined, 'provider call must be outside the database transaction');
    s.calls.push({ url, options });
    if (endpoint.pathname.endsWith('/expire')) {
      const checkout = s.checkouts.get(endpoint.pathname.split('/').at(-2));
      s.beforeExpire?.(checkout);
      if (options.method !== 'POST' || checkout?.status !== 'open') return Response.json({}, { status: 400 });
      checkout.status = 'expired';
      if (checkout.payment_intent) checkout.payment_intent = { status: 'canceled', amount_received: 0 };
      if (s.expireResponseLost) throw new Error('Simulated network loss after expiration');
      return Response.json(checkout);
    }
    if (options.method === 'POST') {
      const attempt = options.body.get('client_reference_id');
      const id = `cs_test_${attempt}`;
      if (!s.checkouts.has(id)) s.checkouts.set(id, {
        id, client_reference_id: attempt, metadata: { extra_hours_request: options.body.get('metadata[extra_hours_request]') },
        currency: options.body.get('line_items[0][price_data][currency]'),
        amount_total: Number(options.body.get('line_items[0][price_data][unit_amount]')),
        livemode: false, status: 'open', mode: 'payment', payment_status: 'unpaid', url: `https://checkout.stripe.com/c/pay/${id}#sandbox`,
      });
      if (s.returnUnknown) throw new Error('Simulated network loss after checkout creation');
      return Response.json(s.checkouts.get(id));
    }
    return Response.json(s.checkouts.get(endpoint.pathname.split('/').at(-1)));
  });
  return s;
}
