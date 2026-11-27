// #119 Advisor notifications: a new advising student is assigned to them, or an assigned student
// submits or withdraws a slot-change request. Callers run these after their own write commits,
// so a failed notification never undoes or fails the action that caused it.
import mongoose from 'mongoose';
import { CourseOffering } from '../models/CourseOffering.js';
import { StudentProfile } from '../models/StudentProfile.js';
import { User } from '../models/User.js';
import { createNotification } from './notification.service.js';

const SLOT_LABELS = { lecture: 'lecture', tutorial: 'tutorial', lab: 'lab' };

async function deliver(input) {
  if (!input.recipient || mongoose.connection.readyState !== 1) return null;
  try {
    return await createNotification(input);
  } catch (error) {
    console.error('Advisor notification failed:', error.message);
    return null;
  }
}

const studentLabel = (user, profile) => `${user?.fullName ?? 'A student'}${profile?.studentId ? ` (${profile.studentId})` : ''}`;

export async function notifyAdvisorAssigned({ advisorId, studentId, assignmentId }) {
  if (mongoose.connection.readyState !== 1) return null;
  const [user, profile] = await Promise.all([
    User.findById(studentId).select('fullName').lean(),
    StudentProfile.findOne({ user: studentId }).select('studentId').lean(),
  ]);
  return deliver({
    recipient: advisorId,
    title: 'New advising student assigned',
    message: `${studentLabel(user, profile)} is now one of your advising students.`,
    related: { kind: 'advisorAssignment', item: assignmentId },
    dedupeKey: `advisorAssignment:${assignmentId}`,
  });
}

// `event` is 'submitted' or 'withdrawn'. The recipient is the student's current Advisor.
export async function notifySlotChange({ requestId, studentId, offeringId, slotType, event }) {
  if (mongoose.connection.readyState !== 1) return null;
  const [user, profile, offering] = await Promise.all([
    User.findById(studentId).select('fullName').lean(),
    StudentProfile.findOne({ user: studentId }).select('studentId currentAdvisor').lean(),
    offeringId ? CourseOffering.findById(offeringId).select('course').populate('course', 'code').lean() : null,
  ]);
  if (!profile?.currentAdvisor) return null;
  const slot = SLOT_LABELS[slotType] ?? 'slot';
  const course = offering?.course?.code ? ` in ${offering.course.code}` : '';
  const submitted = event === 'submitted';
  return deliver({
    recipient: profile.currentAdvisor,
    title: submitted ? 'Slot-change request submitted' : 'Slot-change request withdrawn',
    message: submitted
      ? `${studentLabel(user, profile)} requested a change to their ${slot} slot${course}.`
      : `${studentLabel(user, profile)} withdrew their ${slot} slot-change request${course}.`,
    related: { kind: 'slotChangeRequest', item: requestId },
    dedupeKey: `slotChangeRequest:${requestId}:${event}`,
  });
}
