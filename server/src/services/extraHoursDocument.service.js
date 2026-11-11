import { WALLET_CURRENCY, WALLET_MINOR_UNIT_FACTOR } from '../constants/academicRules.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { NotFoundError } from '../utils/errors.js';
import { requireAdvisingStudent } from './extraHoursSettlement.service.js';

export async function getExtraHoursDocument(id, actor) {
  await requireAdvisingStudent(actor);
  const request = await ExtraHoursRequest.findOne({ _id: id, student: actor.id }).select('settlementOption').lean();
  if (!request) throw new NotFoundError('This extra-hours request was not found.');
  const settlement = { request: id, student: actor.id };
  const metadata = { requestId: String(request._id), currency: WALLET_CURRENCY, minorUnitFactor: WALLET_MINOR_UNIT_FACTOR };

  if (request.settlementOption === 'payNow') {
    const payment = await ExtraHoursPayment.findOne({ ...settlement, status: 'succeeded' })
      .select('amount method reference completedAt').lean();
    if (payment) {
      const { amount, method, reference, completedAt } = payment;
      return { document: { ...metadata, kind: 'paymentReceipt', amount, method, reference, completedAt } };
    }
  } else if (request.settlementOption === 'deferred') {
    const charge = await DeferredCharge.findOne({ ...settlement, status: 'outstanding' })
      .select('amount installment reference confirmedAt').lean();
    if (charge) {
      const { amount, installment, reference, confirmedAt } = charge;
      return { document: { ...metadata, kind: 'installmentConfirmation', amount, reference, confirmedAt, installment: {
        label: installment.label, dueDate: new Date(installment.dueDate).toISOString().slice(0, 10),
      } } };
    }
  }
  return { document: null };
}
