import mongoose from 'mongoose';
import { fixture, ids, payload } from './templateFixture.js';
import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { ScheduleTemplate } from '../../src/models/ScheduleTemplate.js';
import { Schedule } from '../../src/models/Schedule.js';
import { StudentProfile } from '../../src/models/StudentProfile.js';
import { User } from '../../src/models/User.js';

function query(value) {
  const chain = { session: () => chain, select: () => chain, sort: () => chain, populate: () => chain,
    lean: async () => structuredClone(value()), then: (resolve, reject) => Promise.resolve(value()).then(resolve, reject) };
  return chain;
}

export function assignmentFixture(t) {
  const state = fixture(t);
  state.profile = { _id: ids.other, user: ids.user, studentId: '64-12345', studentType: 'normal',
    major: 'CS', currentSemester: 1, enrollmentStatus: 'active', __v: 0 };
  state.student = { _id: ids.user, fullName: 'Malak Ashraf', email: 'malak@student.guc.edu.eg', isActive: true };
  state.template.isPublished = true;
  state.terms[0].termStartDate = new Date('2026-09-01'); state.terms[0].termEndDate = new Date('2027-01-31');
  state.offerings[0].slots[0].assignedCount = 0;
  state.templates = [state.template]; state.schedule = null; state.seatWrites = []; state.transactions = 0;
  t.mock.method(StudentProfile, 'findOne', () => query(() => state.profile));
  t.mock.method(User, 'findOne', () => query(() => state.student));
  t.mock.method(AcademicTerm, 'find', () => query(() => state.terms));
  t.mock.method(AcademicTerm, 'exists', () => query(() => state.termExists ? { _id: ids.term } : null));
  t.mock.method(ScheduleTemplate, 'findById', (id) => query(() => state.templates.find((item) => String(item._id) === String(id)) ?? null));
  t.mock.method(ScheduleTemplate, 'find', (filter) => query(() => state.templates.filter((item) =>
    Object.entries(filter).every(([key, value]) => String(item[key]) === String(value)))));
  t.mock.method(Schedule, 'findOne', () => query(() => state.schedule));
  t.mock.method(CourseOffering, 'find', (filter) => query(() => state.offerings.filter((item) => filter._id.$in.map(String).includes(String(item._id)))));
  t.mock.method(StudentProfile, 'updateOne', async (filter, update, options) => {
    if (!options.session) throw new Error('Profile write outside transaction');
    if (update.$inc) state.profile.__v += update.$inc.__v;
    if (update.$set) {
      if (state.profileFailure) throw new Error('Simulated profile failure');
      Object.assign(state.profile, update.$set);
    }
    return { modifiedCount: 1 };
  });
  t.mock.method(ScheduleTemplate, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options.session) throw new Error('Template lock outside transaction');
    const template = state.templates.find((item) => String(item._id) === String(filter._id));
    if (state.templateRace || !template?.isPublished) return null;
    template.__v = (template.__v ?? 0) + update.$inc.__v;
    return structuredClone(template);
  });
  t.mock.method(CourseOffering, 'updateOne', async (filter, update, options) => {
    if (!options.session) throw new Error('Seat write outside transaction');
    state.seatWrites.push({ filter, update });
    const offering = state.offerings.find((item) => String(item._id) === String(filter._id));
    const match = filter.slots.$elemMatch;
    const slot = offering?.slots.find((item) => String(item._id) === String(match._id));
    if (!slot || (filter.isPublished && !offering.isPublished)) return { modifiedCount: 0 };
    if (match.capacity !== undefined && slot.capacity !== match.capacity) return { modifiedCount: 0 };
    if (match.assignedCount.$lt !== undefined && (slot.assignedCount >= match.assignedCount.$lt || state.seatRace)) return { modifiedCount: 0 };
    if (match.assignedCount.$gte !== undefined && slot.assignedCount < match.assignedCount.$gte) return { modifiedCount: 0 };
    slot.assignedCount += update.$inc['slots.$.assignedCount']; return { modifiedCount: 1 };
  });
  t.mock.method(Schedule, 'create', async ([input], options) => {
    if (!options.session) throw new Error('Schedule write outside transaction');
    if (state.scheduleFailure) throw state.scheduleFailure;
    const doc = new Schedule({ _id: ids.other, ...input, __v: 0 }); await doc.validate();
    state.schedule = JSON.parse(JSON.stringify(doc)); return [state.schedule];
  });
  t.mock.method(Schedule, 'findOneAndUpdate', async (filter, update, options) => {
    if (!options.session) throw new Error('Schedule write outside transaction');
    if (state.scheduleRace) return null;
    if (state.scheduleFailure) throw state.scheduleFailure;
    const doc = new Schedule({ ...state.schedule, ...update.$set, __v: (state.schedule.__v ?? 0) + 1 });
    await doc.validate(); state.schedule = JSON.parse(JSON.stringify(doc)); return state.schedule;
  });
  // Serialize simulated transactions and restore persisted documents on failure.
  // These tests never connect to or write the shared database.
  let tail = Promise.resolve();
  t.mock.method(mongoose.connection, 'transaction', async (callback) => {
    const before = tail; let release; tail = new Promise((resolve) => { release = resolve; }); await before;
    state.transactions += 1;
    const saved = structuredClone({ profile: state.profile, templates: state.templates, offerings: state.offerings, schedule: state.schedule });
    try { return await callback({ testTransaction: true }); }
    catch (error) { Object.assign(state, saved); throw error; }
    finally { release(); }
  });
  return state;
}

export function existingAssignment(state) {
  state.schedule = { _id: ids.other, student: ids.user, term: ids.term, template: ids.template,
    entries: payload().entries, __v: 0, processedAt: '2026-10-01T10:00:00Z', lastUpdatedBy: ids.user };
  state.profile.studyGroup = 3;
  for (const slot of state.offerings[0].slots) slot.assignedCount = 1;
}
