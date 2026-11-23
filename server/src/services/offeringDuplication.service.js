// #24 duplicate the offerings of a previous term into an existing target term, as unpublished drafts.
import mongoose from 'mongoose';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';

const timeLabel = (minute) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const termLabel = (term) => `${term.academicYear} ${term.season}`;
const slotLabel = (code, slot) => `${code} ${slot.type} group ${slot.groupNumber}`;

const overlaps = (a, b) => a.day === b.day && a.startMinute < b.endMinute && b.startMinute < a.endMinute;

// Meetings (with their owner's instructors) of every offering in the target term, for conflict checks.
function meetingsOf(offerings) {
  return offerings.flatMap((offering) => offering.slots.flatMap((slot) => slot.sessions.map((session) => ({
    ...session,
    label: slotLabel(offering.course.code, slot),
    offeringId: String(offering._id),
    instructors: offering.instructors,
  }))));
}

// Room and instructor clashes between copied meetings and everything already in the target term
// (or other copies). Conflicts are flagged for the administrator, never silently resolved.
function findConflicts(copiedMeetings, existingMeetings) {
  const conflicts = [];
  const seen = new Set();
  const report = (type, mine, other, detail) => {
    const key = [type, mine.label, other.label, mine.day, mine.startMinute].join('|');
    const mirror = [type, other.label, mine.label, other.day, other.startMinute].join('|');
    if (seen.has(key) || seen.has(mirror)) return;
    seen.add(key);
    conflicts.push({
      type,
      message: `${detail}: ${mine.label} and ${other.label} overlap on ${mine.day} ${timeLabel(Math.max(mine.startMinute, other.startMinute))}–${timeLabel(Math.min(mine.endMinute, other.endMinute))}.`,
    });
  };
  copiedMeetings.forEach((mine, index) => {
    for (const other of [...existingMeetings, ...copiedMeetings.slice(index + 1)]) {
      if (mine.offeringId === other.offeringId && mine.label === other.label) continue;
      if (!overlaps(mine, other)) continue;
      if (mine.room === other.room) report('room', mine, other, `Room ${mine.room} is double-booked`);
      const shared = mine.instructors.find((name) => other.instructors.includes(name));
      if (shared) report('instructor', mine, other, `${shared} is teaching two groups at once`);
    }
  });
  return conflicts;
}

export async function duplicateOfferings({ sourceTermId, targetTermId }) {
  if (sourceTermId === targetTermId) {
    throw new BadRequestError('Choose a different source and target term. A term cannot be copied into itself.');
  }
  const [source, target] = await Promise.all([
    AcademicTerm.findById(sourceTermId).select('academicYear season termStartDate').lean(),
    AcademicTerm.findById(targetTermId).select('academicYear season termStartDate').lean(),
  ]);
  if (!source) throw new NotFoundError('The source term no longer exists. Refresh the term list and choose again.');
  if (!target) throw new NotFoundError('The target term no longer exists. Refresh the term list and choose again.');
  if (source.season !== target.season) {
    throw new BadRequestError(`Offerings can only be copied between terms of the same season. ${termLabel(source)} cannot be copied into ${termLabel(target)}.`);
  }
  if (source.termStartDate >= target.termStartDate) {
    throw new BadRequestError(`${termLabel(source)} is not before ${termLabel(target)}. Copy offerings from a previous term.`);
  }

  const [sourceOfferings, targetOfferings] = await Promise.all([
    CourseOffering.find({ term: source._id }).populate('course', 'code offeringSeasons').lean(),
    CourseOffering.find({ term: target._id }).populate('course', 'code').lean(),
  ]);
  const candidates = sourceOfferings.filter((offering) => offering.course);
  if (candidates.length === 0) {
    throw new BadRequestError(`${termLabel(source)} has no course offerings to copy.`);
  }

  const alreadyOffered = new Set(targetOfferings.map((offering) => String(offering.course._id)));
  const skipped = [];
  const drafts = [];
  for (const offering of candidates.sort((a, b) => a.course.code.localeCompare(b.course.code))) {
    if (alreadyOffered.has(String(offering.course._id))) {
      skipped.push({ courseCode: offering.course.code, reason: `Already offered in ${termLabel(target)}; left unchanged.` });
    } else if (!offering.course.offeringSeasons.includes(target.season)) {
      skipped.push({ courseCode: offering.course.code, reason: `Not offered in the ${target.season} season.` });
    } else {
      drafts.push({
        course: offering.course._id,
        term: target._id,
        instructors: offering.instructors,
        eligibleGroups: offering.eligibleGroups.map(({ major, semester }) => ({ major, semester })),
        isPublished: false,
        // Structure only: no students, counts or assignments are carried over.
        slots: offering.slots.map((slot) => ({
          type: slot.type,
          groupNumber: slot.groupNumber,
          capacity: slot.capacity,
          assignedCount: 0,
          sessions: slot.sessions.map(({ day, startMinute, endMinute, room }) => ({ day, startMinute, endMinute, room })),
        })),
        _courseCode: offering.course.code,
      });
    }
  }

  let created = [];
  if (drafts.length > 0) {
    try {
      created = await mongoose.connection.transaction(async (session) => CourseOffering.insertMany(
        drafts.map(({ _courseCode, ...draft }) => draft), { session }));
    } catch (error) {
      if (error?.code === 11000) {
        throw new ConflictError('Another change added offerings to the target term while copying. Nothing was copied; try again.');
      }
      throw error;
    }
  }

  const codeById = new Map(candidates.map((offering) => [String(offering.course._id), offering.course.code]));
  const copied = created.map((offering) => ({ ...offering.toObject(), course: { _id: offering.course, code: codeById.get(String(offering.course)) } }));
  const conflicts = findConflicts(meetingsOf(copied), meetingsOf(targetOfferings));

  return {
    source: { _id: source._id, academicYear: source.academicYear, season: source.season },
    target: { _id: target._id, academicYear: target.academicYear, season: target.season },
    copiedCount: created.length,
    copied: copied.map((offering) => offering.course.code).sort(),
    skipped,
    conflicts,
  };
}
