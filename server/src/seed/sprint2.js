// Sprint 2 dummy data: slot-change requests, mandatory-course removal requests, extra-hours
// requests (+ payments, deferred charge, reversal), calendar connections, bachelor project
// and a few dedupe-keyed notifications. Called from index.js.
import mongoose from 'mongoose';
import { SlotChangeRequest } from '../models/SlotChangeRequest.js';
import { MandatoryCourseRemovalRequest } from '../models/MandatoryCourseRemovalRequest.js';
import { ExtraHoursRequest } from '../models/ExtraHoursRequest.js';
import { ExtraHoursPayment } from '../models/ExtraHoursPayment.js';
import { DeferredCharge } from '../models/DeferredCharge.js';
import { ExtraHoursReversal } from '../models/ExtraHoursReversal.js';
import { CalendarConnection } from '../models/CalendarConnection.js';
import { Wallet } from '../models/Wallet.js';
import { WalletTransaction } from '../models/WalletTransaction.js';
import { ScheduleActivity } from '../models/ScheduleActivity.js';
import { Notification } from '../models/Notification.js';
import { EXTRA_HOUR_PRICES_PIASTRES } from '../constants/academicRules.js';
import { advisingStudents } from './people.js';
import { entryFor } from './timetable.js';

export const SPRINT2_MODELS = [
  SlotChangeRequest, MandatoryCourseRemovalRequest, ExtraHoursRequest, ExtraHoursPayment,
  DeferredCharge, ExtraHoursReversal, CalendarConnection, ScheduleActivity,
];

const newId = () => new mongoose.Types.ObjectId();
const advisingIndex = (name) => advisingStudents.findIndex((s) => s.fullName === name);

// Request ids are fixed up front because schedule entries (built before insert) reference them.
const REQ = { mostafa: newId(), karim: newId() };

// Run BEFORE schedules are inserted and seats counted: adds the Sprint 2 schedule fields.
export function prepareSprint2Schedules({ users, offerings, schedules }) {
  const electives = offerings.filter((o) => o.courseType === 'elective');
  if (electives.length < 4) throw new Error('Sprint 2 seed needs at least 4 elective offerings');
  const scheduleOf = (userId) => schedules.find((s) => String(s.student) === String(userId));

  const mostafa = scheduleOf(users.advising[advisingIndex('Mostafa Wael')]._id);
  mostafa.entries.push({ ...entryFor(electives[2], 1), extraHoursRequest: REQ.mostafa });
  mostafa.bachelorProject = { season: 'winter', addedBy: users.advisors.dina._id };

  const karim = scheduleOf(users.advising[advisingIndex('Karim Mostafa')]._id);
  karim.entries.push({ ...entryFor(electives[3], 1), extraHoursRequest: REQ.karim });
}

function pickSlotChange(schedule, offeringById, type) {
  for (const entry of schedule.entries) {
    const current = entry[`${type}Slot`];
    if (!current) continue;
    const alternatives = offeringById.get(String(entry.offering)).slots.filter(
      (s) => s.type === type && String(s._id) !== String(current)
    );
    if (alternatives.length) return { offering: entry.offering, currentSlot: current, replacementSlot: alternatives[0]._id };
  }
  throw new Error(`No ${type} slot with an alternative found for the Sprint 2 seed`);
}

export async function seedSprint2({ users, term, offerings, schedules, courseDocs }) {
  const offeringById = new Map(offerings.map((o) => [String(o.course), o]).concat(offerings.map((o) => [String(o._id), o])));
  const scheduleOf = (name) => schedules.find((s) => String(s.student) === String(users.advising[advisingIndex(name)]._id));
  const studentId = (name) => users.advising[advisingIndex(name)]._id;
  const advisorOf = (name) => users.advisors[advisingStudents[advisingIndex(name)].advisor]._id;
  const coordinator = users.coordinator._id;
  const electives = offerings.filter((o) => o.courseType === 'elective');
  const courseById = new Map(courseDocs.map((c) => [String(c._id), c]));
  const day = (iso) => new Date(iso);

  // ---- Slot-change requests (#40) ----------------------------------------------------------
  const mariamTutorial = pickSlotChange(scheduleOf('Mariam Hassan'), offeringById, 'tutorial');
  const hanaTutorial = pickSlotChange(scheduleOf('Hana Ibrahim'), offeringById, 'tutorial');
  const slotChanges = [
    {
      student: studentId('Mariam Hassan'), term: term._id, advisor: advisorOf('Mariam Hassan'),
      offering: mariamTutorial.offering, slotType: 'tutorial', currentSlot: mariamTutorial.currentSlot,
      preferenceNote: 'The tutorial clashes with my part-time job.', status: 'pending',
    },
    {
      student: studentId('Hana Ibrahim'), term: term._id, advisor: advisorOf('Hana Ibrahim'),
      offering: hanaTutorial.offering, slotType: 'tutorial', currentSlot: hanaTutorial.currentSlot,
      preferenceNote: 'Would like an earlier group.', status: 'approved',
      replacementSlot: hanaTutorial.replacementSlot, responseNote: 'Approved, seat available.',
      respondedBy: advisorOf('Hana Ibrahim'), respondedAt: day('2026-09-24'),
    },
  ];
  // A second, rejected request for Mariam (history; only one pending per course component is allowed)
  try {
    const lab = pickSlotChange(scheduleOf('Mariam Hassan'), offeringById, 'lab');
    slotChanges.push({
      student: studentId('Mariam Hassan'), term: term._id, advisor: advisorOf('Mariam Hassan'),
      offering: lab.offering, slotType: 'lab', currentSlot: lab.currentSlot, status: 'rejected',
      responseNote: 'Requested group is full.', respondedBy: advisorOf('Mariam Hassan'), respondedAt: day('2026-09-23'),
    });
  } catch { /* no lab with alternatives: skip */ }
  await SlotChangeRequest.insertMany(slotChanges);

  // ---- Mandatory-course removal requests (#64) ---------------------------------------------
  const mandatoryFor = (name) => {
    const { major, semester } = advisingStudents[advisingIndex(name)];
    return courseDocs.filter((c) => c.type !== 'elective' && c.curriculum.some((p) => p.major === major && p.semester === semester));
  };
  const removals = [
    {
      student: studentId('Mariam Hassan'), course: mandatoryFor('Mariam Hassan')[0]._id, term: term._id,
      requestedBy: advisorOf('Mariam Hassan'), reasonCategory: 'incorrectDesignation',
      reason: 'The course was wrongly marked mandatory; the student is eligible for first makeup.',
    },
    {
      student: studentId('Karim Mostafa'), course: mandatoryFor('Karim Mostafa')[0]._id, term: term._id,
      requestedBy: advisorOf('Karim Mostafa'), reasonCategory: 'deferral',
      reason: 'Student requests deferral of a restricted course pair.',
      decision: 'rejected', decisionNote: 'Restricted pair does not apply to this student.',
      decidedBy: coordinator, decidedAt: day('2026-09-22'),
    },
    {
      student: studentId('Salma Tarek'), course: mandatoryFor('Salma Tarek')[0]._id, term: term._id,
      requestedBy: advisorOf('Salma Tarek'), reasonCategory: 'deferral',
      reason: 'Student has completed more than 157 credit hours.',
      decision: 'approved', decisionNote: 'Approved after checking the transcript.',
      decidedBy: coordinator, decidedAt: day('2026-09-21'),
    },
  ];
  await MandatoryCourseRemovalRequest.insertMany(removals);

  // ---- Extra-hours requests (#83–#102). Money in piastres ----------------------------------
  const item = (offering, kind, hours) => {
    const unitPrice = EXTRA_HOUR_PRICES_PIASTRES[kind];
    const h = hours ?? courseById.get(String(offering.course)).creditHours;
    return { course: offering.course, hours: h, kind, unitPrice, subtotal: h * unitPrice };
  };
  const request = (name, items, extra = {}) => ({
    student: studentId(name), term: term._id, requestedBy: advisorOf(name), items,
    totalHours: items.reduce((n, i) => n + i.hours, 0),
    totalAmount: items.reduce((n, i) => n + i.subtotal, 0),
    eligibility: { allowanceHours: 28, graduatingWithinYear: false },
    ...extra,
  });
  const approved = (at) => ({
    decision: 'approved', decisionNote: 'Approved.', decidedBy: coordinator, decidedAt: day(at),
  });

  const mostafa = request('Mostafa Wael', [item(electives[2], 'new')], {
    _id: REQ.mostafa, ...approved('2026-09-22'), settlementOption: 'payNow', activatedAt: day('2026-09-23'),
  });
  const karim = request('Karim Mostafa', [item(electives[3], 'new')], {
    _id: REQ.karim, ...approved('2026-09-22'), settlementOption: 'deferred', activatedAt: day('2026-09-23'),
  });
  const mariam = request('Mariam Hassan', [item(electives[0], 'repeated', 2)], approved('2026-09-24')); // awaiting payment choice
  const nour = request('Nour Samy', [item(electives[1], 'new', 3)]); // pending
  const youssef = request('Youssef Adel', [item(electives[0], 'new', 3)], {
    eligibility: { allowanceHours: 25, graduatingWithinYear: false },
    decision: 'rejected', decisionNote: 'Students on probation cannot receive extra hours.',
    decidedBy: coordinator, decidedAt: day('2026-09-21'),
  });
  const hanaId = newId();
  const hana = request('Hana Ibrahim', [item(electives[2], 'repeated', 2)], {
    _id: hanaId, ...approved('2026-09-22'), settlementOption: 'payNow',
    activatedAt: day('2026-09-23'), revokedAt: day('2026-09-28'),
    cancelledAt: day('2026-09-28'), cancelledBy: coordinator, cancelReason: 'Student changed their plan.',
  });
  const withdrawn = request('Salma Tarek', [item(electives[1], 'new', 1)], { withdrawnAt: day('2026-09-20') });
  await ExtraHoursRequest.insertMany([mostafa, karim, mariam, nour, youssef, hana, withdrawn]);

  // ---- Wallet movements, payments, deferred charge and reversal ----------------------------
  const mostafaWallet = await Wallet.findOne({ student: mostafa.student });
  const hanaWallet = await Wallet.findOne({ student: hana.student });
  const topUp = { _id: newId(), wallet: mostafaWallet._id, type: 'refundCredit', amount: 500000, balanceAfter: 500000 };
  const debit = { _id: newId(), wallet: mostafaWallet._id, type: 'paymentDebit', amount: mostafa.totalAmount, balanceAfter: 500000 - mostafa.totalAmount };
  const refund = { _id: newId(), wallet: hanaWallet._id, type: 'refundCredit', amount: hana.totalAmount, balanceAfter: hana.totalAmount };
  await WalletTransaction.insertMany([topUp, debit, refund], { ordered: true });
  await Wallet.updateOne({ _id: mostafaWallet._id }, { balance: debit.balanceAfter });
  await Wallet.updateOne({ _id: hanaWallet._id }, { balance: refund.balanceAfter });

  const payments = [
    {
      _id: newId(), request: mostafa._id, student: mostafa.student, attempt: 1, method: 'wallet',
      amount: mostafa.totalAmount, status: 'succeeded', reference: 'PAY-2026-000001',
      walletTransaction: debit._id, completedAt: day('2026-09-23'),
    },
    { // Hana: first gateway attempt failed, the retry succeeded, then the request was cancelled and refunded
      _id: newId(), request: hanaId, student: hana.student, attempt: 1, method: 'gateway',
      amount: hana.totalAmount, status: 'failed', completedAt: day('2026-09-22'),
    },
    {
      _id: newId(), request: hanaId, student: hana.student, attempt: 2, method: 'gateway',
      amount: hana.totalAmount, status: 'succeeded', reference: 'PAY-2026-000002', completedAt: day('2026-09-23'),
    },
  ];
  await ExtraHoursPayment.insertMany(payments);

  await DeferredCharge.insertMany([{
    request: karim._id, student: karim.student, amount: karim.totalAmount,
    installment: { label: 'Winter 2026/2027 - Installment 2', dueDate: day(process.env.UNIVERSITY_NEXT_INSTALLMENT_DUE_DATE) },
    reference: 'DEF-2026-000001', confirmedAt: day('2026-09-23'),
  }]);

  await ExtraHoursReversal.insertMany([{
    request: hanaId, student: hana.student, kind: 'refund', payment: payments[2]._id,
    walletTransaction: refund._id, amount: hana.totalAmount, performedBy: coordinator,
    reason: 'Request cancelled by the coordinator.',
  }]);

  // ---- Calendar connections (#116). Tokens are fake placeholders ---------------------------
  const normalUser = users.normal[0]; // Ali Hamdy
  const aliSchedule = schedules.find((s) => String(s.student) === String(normalUser._id));
  const syncedEvents = aliSchedule.entries.slice(0, 2).flatMap((entry, i) =>
    [entry.lectureSlot].filter(Boolean).map((slot) => ({ offering: entry.offering, slot, providerEventId: `evt-dummy-${i}` }))
  );
  await CalendarConnection.insertMany([
    {
      user: normalUser._id, provider: 'google', accountEmail: 'ali.hamdy@gmail.com',
      accessToken: 'dummy-access-token', refreshToken: 'dummy-refresh-token',
      tokenExpiresAt: day('2027-01-01'), scopes: ['https://www.googleapis.com/auth/calendar.events'],
      status: 'connected', lastSyncedAt: day('2026-09-26'), syncedEvents,
    },
    {
      user: studentId('Mariam Hassan'), provider: 'microsoft', accountEmail: 'mariam.hassan@outlook.com',
      status: 'revoked', scopes: ['Calendars.ReadWrite'],
    },
    {
      user: studentId('Hana Ibrahim'), provider: 'google', accountEmail: 'hana.ibrahim@gmail.com',
      accessToken: 'dummy-access-token', refreshToken: 'dummy-refresh-token',
      tokenExpiresAt: day('2026-09-01'), scopes: ['https://www.googleapis.com/auth/calendar.events'],
      status: 'error', lastSyncError: 'The calendar provider rejected the refresh token.',
    },
  ]);

  // ---- Schedule activity history (#123) -----------------------------------------------------
  const act = (name, action, scheduleVersion, at, extra = {}) => ({
    student: studentId(name), term: term._id, action, scheduleVersion,
    performedBy: coordinator, performedByRole: 'coordinator', createdAt: day(at), ...extra,
  });
  const activities = [
    // Omar: processed, reopened for a correction, then processed again
    act('Omar Khaled', 'processed', 1, '2026-09-25'),
    act('Omar Khaled', 'reopened', 1, '2026-09-27', { reopenReason: 'Student needs a lab group change after a clash.' }),
    act('Omar Khaled', 'processed', 2, '2026-09-29'),
    act('Salma Tarek', 'processed', 1, '2026-09-25'),
    act('Mostafa Wael', 'processed', 1, '2026-09-25'),
    act('Mostafa Wael', 'reopened', 1, '2026-09-26', { reopenReason: 'Add extra-hours course before final processing.' }),
    act('Mostafa Wael', 'processed', 2, '2026-09-27'),
  ];
  await ScheduleActivity.insertMany(activities);

  // ---- Notifications with idempotency keys -------------------------------------------------
  const notifications = [
    { recipient: advisorOf('Mariam Hassan'), title: 'New slot-change request', message: 'Mariam Hassan asked to change a tutorial slot.', dedupeKey: `slotChange:${term._id}:${studentId('Mariam Hassan')}` },
    { recipient: studentId('Hana Ibrahim'), title: 'Slot change approved', message: 'Your tutorial slot change was approved.', dedupeKey: `slotChangeApproved:${term._id}:${studentId('Hana Ibrahim')}` },
    { recipient: studentId('Mariam Hassan'), title: 'Extra hours approved', message: 'Choose how to pay for your extra hours.', dedupeKey: `extraHoursApproved:${term._id}:${studentId('Mariam Hassan')}` },
    { recipient: studentId('Youssef Adel'), title: 'Extra hours rejected', message: 'Students on probation cannot receive extra hours.', dedupeKey: `extraHoursRejected:${term._id}:${studentId('Youssef Adel')}` },
    { recipient: users.normal[0]._id, title: 'Advising deadline reminder', message: 'The advising deadline is approaching.', dedupeKey: `advisingDeadline:${term._id}:${users.normal[0]._id}` },
  ];
  await Notification.insertMany(notifications);

  return {
    slotChangeRequests: slotChanges.length,
    mandatoryRemovalRequests: removals.length,
    extraHoursRequests: 7,
    extraHoursPayments: payments.length,
    deferredCharges: 1,
    extraHoursReversals: 1,
    calendarConnections: 3,
    scheduleActivities: activities.length,
    sprint2Notifications: notifications.length,
  };
}
