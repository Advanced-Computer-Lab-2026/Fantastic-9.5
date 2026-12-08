import mongoose from 'mongoose';
import { WEEK_DAYS } from '../constants/academicRules.js';

const newId = () => new mongoose.Types.ObjectId();

// GUC periods: 8:15, 10:00, 11:45, 13:45, 15:45 (90 minutes each)
const PERIODS = [[495, 585], [600, 690], [705, 795], [825, 915], [945, 1035]];
// Period-first order spreads each group's classes across the week
const CELLS = PERIODS.flatMap(([startMinute, endMinute]) =>
  WEEK_DAYS.map((day) => ({ day, startMinute, endMinute }))
);

export const STUDY_GROUPS = [1, 2];
const CAPACITY = { lecture: 150, tutorial: 30, lab: 25 };
const INSTRUCTORS = [
  'Dr. Slim Abdennadher', 'Dr. Haythem Ismail', 'Dr. Rimon Elias', 'Dr. Mervat Abuelkheir',
  'Dr. Wael Abouelsaadat', 'Dr. Mohammed Salem', 'Dr. Nourhan Ehab', 'Dr. Ahmed Abdelfattah',
];

const seasonOf = (semester) => (semester % 2 === 1 ? 'winter' : 'spring');
const sessionCount = (hours) => Math.ceil(hours / 2);

/**
 * Builds published offerings for every course taught in `term.season`, plus two
 * standard schedule templates (groups 1 and 2) per major/semester.
 * Slots never clash within a template, and no room is double-booked.
 */
export function buildTermTimetable(term, courses) {
  const busy = new Map(); // `${major}-${semester}-${group}` → Set of cell indexes
  const roomUse = new Map(); // `${type}-${cell}` → rooms used so far

  const occupants = CELLS.map(() => []); // per cell: the cohort keys already placed there

  const isFree = (keys, cell) => keys.every((key) => !busy.get(key)?.has(cell));

  // How much a cell is worth avoiding for these keys. A student retaking a failed course from one or
  // two semesters back needs it at times their current semester leaves free, and the other study
  // group should meet at different times so changing tutorial group is a real alternative.
  function overlapCost(keys, cell) {
    return keys.reduce((cost, key) => {
      const [major, semester, group] = key.split('-');
      return cost + occupants[cell].reduce((sum, other) => {
        const [otherMajor, otherSemester, otherGroup] = other.split('-');
        if (otherMajor !== major) return sum;
        const gap = Math.abs(Number(otherSemester) - Number(semester));
        if (gap === 0) return sum + (otherGroup === group ? 0 : 1);
        return sum + (gap <= 2 ? 3 : 0);
      }, 0);
    }, 0);
  }

  function reserve(keys, type) {
    let cell = -1;
    let best = Infinity;
    CELLS.forEach((_, i) => {
      if (!isFree(keys, i)) return;
      const cost = overlapCost(keys, i);
      if (cost < best) { best = cost; cell = i; }
    });
    if (cell === -1) throw new Error(`Timetable full for ${keys[0]}`);
    keys.forEach((key) => busy.set(key, (busy.get(key) ?? new Set()).add(cell)));
    occupants[cell].push(...keys);

    const roomNumber = (roomUse.get(`${type}-${cell}`) ?? 0) + 1;
    roomUse.set(`${type}-${cell}`, roomNumber);
    const room = { lecture: `H${roomNumber}`, tutorial: `C3.${200 + roomNumber}`, lab: `C7.${200 + roomNumber}` }[type];
    return { ...CELLS[cell], room };
  }

  const offerings = [];
  const pending = []; // { slot, keys, shared, count }
  courses
    .filter((course) => course.offeringSeasons.includes(term.season))
    .forEach((course, index) => {
      const inSeason = course.curriculum.filter((c) => seasonOf(c.semester) === term.season);
      const cohorts = inSeason.length ? inSeason : course.curriculum;
      const keysFor = (groups) => cohorts.flatMap((c) => groups.map((g) => `${c.major}-${c.semester}-${g}`));

      // Language courses have no hour breakdown, so they get lectures only
      const hasBreakdown = course.lectureHours + course.tutorialHours + course.labHours > 0;
      const hours = {
        lecture: hasBreakdown ? course.lectureHours : course.creditHours,
        tutorial: course.tutorialHours,
        lab: course.labHours,
      };
      // Electives run a single tutorial group shared by everyone
      const groupsFor = (type) => (type === 'lecture' || course.type === 'elective' ? [1] : STUDY_GROUPS);

      // Sessions are reserved below, once every course's slots are known.
      const slots = [];
      for (const type of ['lecture', 'tutorial', 'lab']) {
        if (!hours[type]) continue;
        for (const groupNumber of groupsFor(type)) {
          const shared = groupsFor(type).length === 1;
          const keys = shared ? keysFor(STUDY_GROUPS) : keysFor([groupNumber]);
          const slot = { _id: newId(), type, groupNumber, sessions: [], capacity: CAPACITY[type], assignedCount: 0 };
          pending.push({ slot, keys, shared, count: sessionCount(hours[type]) });
          slots.push(slot);
        }
      }

      offerings.push({
        _id: newId(),
        course: course._id,
        term: term._id,
        instructors: [INSTRUCTORS[index % INSTRUCTORS.length]],
        eligibleGroups: cohorts,
        isPublished: true,
        slots,
        courseType: course.type, // seed-only helper, stripped before insert
      });
    });

  // Slots shared by both study groups go first: they need a time free for both groups, which gets
  // scarce once each group's own tutorials and labs are spread over different times.
  for (const shared of [true, false]) {
    for (const { slot, keys, count } of pending.filter((item) => item.shared === shared)) {
      slot.sessions = Array.from({ length: count }, () => reserve(keys, slot.type));
    }
  }

  return { offerings, templates: buildTemplates(term, offerings) };
}

// Picks the slot of `type` for a study group: the matching group number, or group 1 if shared.
function slotFor(offering, type, group) {
  const ofType = offering.slots.filter((s) => s.type === type);
  return (ofType.find((s) => s.groupNumber === group) ?? ofType[0])?._id;
}

export function entryFor(offering, group) {
  return {
    offering: offering._id,
    lectureSlot: slotFor(offering, 'lecture', group),
    tutorialSlot: slotFor(offering, 'tutorial', group),
    labSlot: slotFor(offering, 'lab', group),
  };
}

function buildTemplates(term, offerings) {
  const cohorts = new Map();
  for (const o of offerings) {
    if (o.courseType === 'elective') continue; // electives are picked per student, not templated
    for (const { major, semester } of o.eligibleGroups) {
      const key = `${major}-${semester}`;
      cohorts.set(key, [...(cohorts.get(key) ?? []), o]);
    }
  }

  return [...cohorts].flatMap(([key, cohortOfferings]) => {
    const [major, semester] = key.split('-');
    return STUDY_GROUPS.map((groupNumber) => ({
      _id: newId(),
      term: term._id,
      major,
      semester: Number(semester),
      groupNumber,
      isPublished: true,
      entries: cohortOfferings.map((o) => entryFor(o, groupNumber)),
    }));
  });
}
