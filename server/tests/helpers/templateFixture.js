import { AcademicTerm } from '../../src/models/AcademicTerm.js';
import { CourseOffering } from '../../src/models/CourseOffering.js';
import { ScheduleTemplate } from '../../src/models/ScheduleTemplate.js';
import { Schedule } from '../../src/models/Schedule.js';
import { User } from '../../src/models/User.js';

export const ids = {
  term: '100000000000000000000001', offering: '200000000000000000000001',
  course: '300000000000000000000001', lecture: '400000000000000000000001',
  tutorial: '400000000000000000000002', other: '500000000000000000000001',
  user: '600000000000000000000001', template: '700000000000000000000001',
};

export function payload() {
  return { term: ids.term, major: 'CS', semester: 1, groupNumber: 3,
    entries: [{ offering: ids.offering, lectureSlot: ids.lecture, tutorialSlot: ids.tutorial }] };
}

export function fixture(t) {
  const state = {
    role: 'coordinator', active: true, termExists: true, duplicate: false, assigned: false,
    created: [], queries: [], updates: [], createError: null, updateError: null, concurrent: false,
    terms: [{ _id: ids.term, academicYear: '2026/2027', season: 'winter' }],
    template: { _id: ids.template, ...payload(), __v: 0, isPublished: false, updatedAt: new Date('2026-10-06T09:00:00Z') },
    offerings: [{
      _id: ids.offering, term: ids.term, isPublished: true,
      eligibleGroups: [{ major: 'CS', semester: 1 }],
      course: { _id: ids.course, code: 'CSEN 102', name: 'Introduction to Computer Science', creditHours: 4,
        lectureHours: 2, tutorialHours: 2, labHours: 0 },
      slots: [
        { _id: ids.lecture, type: 'lecture', groupNumber: 1, capacity: 20, assignedCount: 20,
          sessions: [{ day: 'saturday', startMinute: 480, endMinute: 600, room: 'C1' }] },
        { _id: ids.tutorial, type: 'tutorial', groupNumber: 1, capacity: 20, assignedCount: 0,
          sessions: [{ day: 'saturday', startMinute: 600, endMinute: 720, room: 'C2' }] },
      ],
    }],
  };
  t.mock.method(User, 'findById', () => ({ select: async () => ({
    _id: ids.user, role: state.role, isActive: state.active, fullName: 'Test Coordinator', email: 'test@guc.edu.eg',
  }) }));
  t.mock.method(AcademicTerm, 'exists', async () => state.termExists ? { _id: ids.term } : null);
  t.mock.method(AcademicTerm, 'find', () => ({ sort: () => ({ select: () => ({ lean: async () => state.terms }) }) }));
  t.mock.method(ScheduleTemplate, 'exists', async () => state.duplicate ? { _id: ids.other } : null);
  t.mock.method(ScheduleTemplate, 'findById', () => ({ lean: async () => state.template && structuredClone(state.template) }));
  t.mock.method(ScheduleTemplate, 'find', (filters) => ({ populate: () => ({ sort: () => ({ lean: async () => {
    state.listFilters = filters;
    return state.template && Object.entries(filters).every(([key, value]) => state.template[key] === value)
      ? [{ ...state.template, term: state.terms[0] }] : [];
  } }) }) }));
  t.mock.method(Schedule, 'exists', async () => state.assigned ? { _id: ids.other } : null);
  t.mock.method(CourseOffering, 'find', (query) => {
    state.queries.push(query);
    return { populate: () => ({ lean: async () => state.offerings.filter((offering) => {
      if (query._id) return query._id.$in.includes(String(offering._id));
      return String(offering.term) === query.term && offering.isPublished === query.isPublished
        && offering.eligibleGroups.some((group) => group.major === query.eligibleGroups.$elemMatch.major
          && group.semester === query.eligibleGroups.$elemMatch.semester);
    }) }) };
  });
  t.mock.method(ScheduleTemplate, 'create', async (input) => {
    if (state.createError) throw state.createError;
    const document = new ScheduleTemplate(input);
    await document.validate(); state.created.push(input); return document;
  });
  t.mock.method(ScheduleTemplate, 'findOneAndUpdate', async (query, update, options) => {
    if (state.updateError) throw state.updateError;
    state.atomicQuery = query; state.atomicOptions = options;
    if (state.concurrent) return null;
    const document = new ScheduleTemplate({ ...state.template, ...update.$set, __v: (state.template.__v ?? 0) + update.$inc.__v });
    await document.validate();
    state.updates.push(update); state.template = JSON.parse(JSON.stringify(document)); return document;
  });
  return state;
}
