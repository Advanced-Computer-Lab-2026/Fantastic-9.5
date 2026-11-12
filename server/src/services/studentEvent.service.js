// #117: consume committed MongoDB changes, including producers owned by other workflows.
// Only inbox records are written. The unique recipient/event index makes replay safe.
import { Notification } from '../models/Notification.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { SwapRequest } from '../models/SwapRequest.js';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { Schedule } from '../models/Schedule.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { GraduationPlan } from '../models/GraduationPlan.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { getSwapCandidates } from './swapCandidates.service.js';

const names = new Map([SwapRequest, SlotChangeRequest, Schedule, ScheduleActivity, ExtraHoursRequest,
  ExtraHoursPayment, DeferredCharge, ExtraHoursReversal, GraduationPlan, ExitExamRequest].map(model => [model.collection.name, model.modelName]));
export const watchedCollections = [...names.keys()];

export function eventDescription(model, fields) {
  const decision = fields.decision;
  switch (model) {
    case 'SwapRequest':
      if (fields.status === 'open') return 'A matching group swap is open';
      if (fields.status === 'completed') return 'Your group swap was completed';
      break;
    case 'Schedule': if (fields.readyForReviewAt) return 'Your advising schedule is ready for review'; break;
    case 'ScheduleActivity': if (['processed','reopened'].includes(fields.action)) return 'Your advising schedule was ' + fields.action; break;
    case 'SlotChangeRequest': if (['approved','rejected'].includes(fields.status)) return 'Your slot-change request was ' + fields.status; break;
    case 'ExtraHoursRequest':
    case 'ExitExamRequest':
    case 'GraduationPlan':
      if (['accepted','approved','rejected'].includes(decision)) return 'Your ' + ({ExtraHoursRequest:'extra-hours request',ExitExamRequest:'exit-exam request',GraduationPlan:'graduation plan'})[model] + ' was ' + decision;
      break;
    case 'ExtraHoursPayment': if (['succeeded','failed'].includes(fields.status)) return 'Your extra-hours payment ' + fields.status; break;
    case 'DeferredCharge': if (fields.status === 'outstanding') return 'Your charge was deferred to the next installment'; break;
    case 'ExtraHoursReversal':
      if (fields.kind === 'refund') return 'Your extra-hours payment was refunded';
      if (fields.kind === 'deferredCancellation') return 'Your deferred extra-hours charge was cancelled';
      break;
  }
  return null;
}

export async function deliverStudentEvent(change) {
  const model = names.get(change.ns.coll);
  const doc = change.fullDocument;
  if (!doc) return;
  const fields = change.operationType === 'insert' ? doc : change.updateDescription?.updatedFields ?? {};
  const title = eventDescription(model, fields);
  if (!title) return;
  const swap = model === 'SwapRequest';
  const openSwap = swap && fields.status === 'open';
  const scope = openSwap ? { studyGroup: { $in: doc.desiredGroupNumbers }, user: { $ne: doc.student } }
    : { user: { $in: swap ? [doc.student, doc.completedWith].filter(Boolean) : [doc.student] } };
  const profiles = await StudentProfile.find({ studentType: swap ? 'normal' : 'advising', ...scope }).select('user').lean();
  for (const { user } of profiles) {
    if (openSwap) {
      const { requests } = await getSwapCandidates({ id: String(user), role: 'student' });
      if (!requests.some(r => r.id === String(doc._id))) continue;
    }
    const dedupeKey = 'studentEvent:' + change._id._data;
    const message = openSwap ? 'Open Swap groups to compare schedules.' : title + '. Check your student record for details.';
    await Notification.updateOne({ recipient: user, dedupeKey }, { $setOnInsert: { recipient: user, title, message, dedupeKey } }, { upsert: true });
  }
}
