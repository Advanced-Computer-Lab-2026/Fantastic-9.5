import { WALLET_CURRENCY, WALLET_MINOR_UNIT_FACTOR } from '../constants/academicRules.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { deriveFinancialStatus, reversalKey } from './extraHoursFinance.service.js';
import { requireAdvisingStudent } from './extraHoursSettlement.service.js';

export async function getMyExtraHoursHistory(actor) {
  await requireAdvisingStudent(actor);
  const owner = { student: actor.id };
  const [payments, charges] = await Promise.all([
    ExtraHoursPayment.find(owner).select('attempt method amount status completedAt createdAt').lean(),
    DeferredCharge.find(owner).select('amount installment status confirmedAt createdAt').lean(),
  ]);
  const links = [];
  if (payments.length) links.push({ payment: { $in: payments.map(({ _id }) => _id) } });
  if (charges.length) links.push({ deferredCharge: { $in: charges.map(({ _id }) => _id) } });
  const reversals = links.length
    ? await ExtraHoursReversal.find({ ...owner, $or: links }).select('payment deferredCharge').lean()
    : [];
  const reversed = new Map(reversals.map((reversal) => [reversalKey(reversal), reversal]));
  const paymentRecords = payments.map((payment) => ({
    id: String(payment._id),
    settlementOption: 'payNow',
    status: deriveFinancialStatus('payment', payment, reversed.get(String(payment._id))),
    date: payment.completedAt ?? payment.createdAt,
    amount: payment.amount,
    method: payment.method,
    attempt: payment.attempt,
  }));
  const deferredRecords = charges.map((charge) => ({
    id: String(charge._id),
    settlementOption: 'deferred',
    status: deriveFinancialStatus('deferred', charge, reversed.get(String(charge._id))),
    date: charge.confirmedAt ?? charge.createdAt,
    amount: charge.amount,
    installment: {
      label: charge.installment.label,
      dueDate: new Date(charge.installment.dueDate).toISOString().slice(0, 10),
    },
  }));
  const records = [...paymentRecords, ...deferredRecords].sort((a, b) =>
    new Date(b.date) - new Date(a.date) || b.id.localeCompare(a.id));
  return { records, currency: WALLET_CURRENCY, minorUnitFactor: WALLET_MINOR_UNIT_FACTOR };
}
