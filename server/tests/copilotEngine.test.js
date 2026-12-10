// Schedule Copilot engine: course selection within the credit-hour budget, seat and clash rules,
// preference ranking, distinct options, "no option" reasons, search limits and determinism.
import test from 'node:test';
import assert from 'node:assert/strict';
import { constraintSatisfaction, weightConstraints, courseCombos, generateOptions } from '../src/services/copilotEngine.js';
import { COPILOT_SEARCH_NODE_LIMIT, WEEK_DAYS } from '../src/constants/academicRules.js';

const at = (day, start, end = start + 90) => ({ day, startMinute: start, endMinute: end, room: 'C7.01' });
let slotCounter = 0;
const group = (groupNumber, sessions, remaining = 10) => ({ slotId: `s${(slotCounter += 1)}`, groupNumber, sessions, remaining });

function course(code, { role = 'optional', hours = 4, semester = 5, lecture, tutorial, extra = {} } = {}) {
  const groups = { lecture: lecture ?? [group(1, [at('saturday', 495)])] };
  const requiredTypes = ['lecture'];
  if (tutorial) { groups.tutorial = tutorial; requiredTypes.push('tutorial'); }
  return { courseId: `c-${code}`, offeringId: `o-${code}`, code, name: code, creditHours: hours, role,
    recommendedSemester: semester, requiredTypes, groups, currentSlots: {}, ...extra };
}

const run = (courses, { constraints = [], allowedHours = 12, extraHours = 0, onProbation = false, keep = true } = {}) =>
  generateOptions({ courses, constraints, allowance: { allowedHours, extraHours, onProbation },
    settings: { keepExistingCourses: keep }, weekDays: WEEK_DAYS });

const codes = (option) => option.courses.map((item) => item.code);

test('mandatory courses are always included and optional ones fill the budget without exceeding it', () => {
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: [group(1, [at('saturday', 495)])] }),
    course('CSEN 401', { lecture: [group(1, [at('sunday', 495)])] }),
    course('MATH 401', { lecture: [group(1, [at('monday', 495)])] }),
    course('DMET 501', { lecture: [group(1, [at('tuesday', 495)])] }),
  ];
  const { options } = run(courses, { allowedHours: 12 });
  assert.ok(options.length >= 1);
  for (const option of options) {
    assert.ok(codes(option).includes('CSEN 301'));
    assert.ok(option.summary.creditHours <= 12);
  }
  assert.equal(options[0].summary.creditHours, 12);
});

test('a full group is never used unless the student already holds it', () => {
  const full = group(1, [at('saturday', 495)], 0);
  const free = group(2, [at('sunday', 495)], 5);
  const { combos } = courseCombos(course('CSEN 301', { lecture: [full, free] }));
  assert.deepEqual(combos.map((combo) => combo.groups[0].groupNumber), [2]);
  const held = courseCombos(course('CSEN 301', { lecture: [full, free], extra: { currentSlots: { lecture: full.slotId } } }));
  assert.deepEqual(held.combos.map((combo) => combo.groups[0].groupNumber), [1, 2]);
});

test('clashing groups are never combined and a clash-free combination is found', () => {
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: [group(1, [at('saturday', 495)])] }),
    course('MATH 401', { role: 'mandatory', lecture: [group(1, [at('saturday', 495)]), group(2, [at('sunday', 495)])] }),
  ];
  const { options } = run(courses, { allowedHours: 8 });
  assert.equal(options.length, 1);
  const math = options[0].courses.find((item) => item.code === 'MATH 401');
  assert.equal(math.groups[0].groupNumber, 2);
});

test('a desired day off ranks the option that keeps that day free first', () => {
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: [group(1, [at('thursday', 495)]), group(2, [at('sunday', 495)])] }),
  ];
  const constraints = [{ key: 'pref-0', source: 'preference', priority: 0, kind: 'dayOff', day: 'thursday' }];
  const { options } = run(courses, { constraints, allowedHours: 4 });
  assert.equal(options[0].courses[0].groups[0].groupNumber, 2);
  assert.deepEqual(options[0].summary.met, ['pref-0']);
  assert.ok(options[0].tags.includes('bestMatch'));
  assert.deepEqual(options[1].summary.missed, ['pref-0']);
});

test('required hours above the allowance give no options and the exact reason', () => {
  const courses = [course('CSEN 301', { role: 'mandatory', hours: 8 }), course('MATH 401', { role: 'mandatory', hours: 8 })];
  const result = run(courses, { allowedHours: 12, onProbation: true });
  assert.equal(result.options.length, 0);
  assert.deepEqual(result.reasons, ['The required courses need 16 credit hours but only 12 are allowed. Request a mandatory-course removal first.']);
  assert.match(run(courses, { allowedHours: 12 }).reasons[0], /removal or extra hours first/);
});

test('a mandatory course whose groups are all full explains the waitlist', () => {
  const courses = [course('CSEN 301', { role: 'mandatory', tutorial: [group(1, [at('sunday', 495)], 0)] })];
  const result = run(courses);
  assert.equal(result.options.length, 0);
  assert.deepEqual(result.reasons, ['CSEN 301 has no tutorial group with free seats. Join the waitlist or ask the Coordinator for a seat.']);
});

test('two mandatory courses that always clash are named', () => {
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: [group(1, [at('saturday', 495)])] }),
    course('MATH 401', { role: 'mandatory', lecture: [group(1, [at('saturday', 500)])] }),
  ];
  assert.deepEqual(run(courses).reasons, ['CSEN 301 and MATH 401 cannot be timetabled together without a clash.']);
});

test('the same input always gives the same options', () => {
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: [group(1, [at('saturday', 495)]), group(2, [at('monday', 495)])] }),
    course('CSEN 401', { lecture: [group(1, [at('sunday', 495)]), group(2, [at('tuesday', 495)])] }),
    course('MATH 401', { lecture: [group(1, [at('wednesday', 495)]), group(2, [at('sunday', 495)])] }),
  ];
  assert.deepEqual(run(courses), run(courses));
});

test('options are distinct and at most three', () => {
  const lectures = () => [group(1, [at('saturday', 495)]), group(2, [at('sunday', 495)]), group(3, [at('monday', 495)])];
  const courses = [
    course('CSEN 301', { role: 'mandatory', lecture: lectures() }),
    course('CSEN 401', { role: 'mandatory', lecture: lectures() }),
  ];
  const { options } = run(courses, { allowedHours: 8 });
  assert.ok(options.length >= 2 && options.length <= 3);
  const signatures = options.map((option) => option.courses.map((item) => item.groups[0].slotId).join(','));
  assert.equal(new Set(signatures).size, options.length);
  for (let i = 0; i < options.length; i += 1) {
    for (let j = i + 1; j < options.length; j += 1) {
      const a = options[i].courses.map((item) => item.groups[0].slotId);
      const b = new Set(options[j].courses.map((item) => item.groups[0].slotId));
      assert.ok(a.filter((slot) => !b.has(slot)).length >= 2);
    }
  }
  assert.deepEqual(options.map((option) => option.optionId), ['A', 'B', 'C'].slice(0, options.length));
});

test('a huge search stops at the node limit and says so', () => {
  const many = Array.from({ length: 10 }, (_, index) => course(`CSEN ${100 + index}`, {
    role: 'mandatory', hours: 1,
    lecture: Array.from({ length: 6 }, (__, g) => group(g + 1, [at(WEEK_DAYS[g], 495 + index * 100, 495 + index * 100 + 60)])),
  }));
  const result = run(many, { allowedHours: 10 });
  assert.equal(result.stats.truncated, true);
  assert.ok(result.stats.nodesVisited <= COPILOT_SEARCH_NODE_LIMIT);
  assert.match(result.warnings.join(' '), /checked the first 200,000 combinations/);
  assert.ok(result.options.length > 0);
});

test('locked extra-hours courses keep their assigned groups', () => {
  const kept = group(2, [at('monday', 495)]);
  const courses = [course('CSEN 702', { role: 'locked', lecture: [group(1, [at('saturday', 495)]), kept],
    extra: { fixedSlots: { lecture: kept.slotId }, extraHoursRequest: 'x1' } })];
  const { options } = run(courses, { allowedHours: 4 });
  assert.equal(options.length, 1);
  assert.equal(options[0].courses[0].groups[0].slotId, kept.slotId);
  assert.equal(options[0].courses[0].extraHoursRequest, 'x1');
});

test('without an allowance only required courses are placed, with a warning', () => {
  const courses = [course('CSEN 102', { role: 'mandatory' }), course('MATH 103', { lecture: [group(1, [at('sunday', 495)])] })];
  const result = run(courses, { allowedHours: null });
  assert.deepEqual(codes(result.options[0]), ['CSEN 102']);
  assert.match(result.warnings[0], /only placed the required courses/);
});

test('constraint satisfaction covers every preference kind', () => {
  const meetings = [at('sunday', 495), at('sunday', 600), at('monday', 900)];
  const groups = new Map([['c1', [{ groupNumber: 2 }]]]);
  assert.equal(constraintSatisfaction({ kind: 'preferredDay', day: 'monday' }, meetings, groups), 1);
  assert.equal(constraintSatisfaction({ kind: 'avoidedDay', day: 'sunday' }, meetings, groups), -1);
  // Every day: one of the two campus days keeps 14:00-21:00 free.
  assert.equal(constraintSatisfaction({ kind: 'avoidedTimeRange', startMinute: 840, endMinute: 1260 }, meetings, groups), 0);
  assert.equal(constraintSatisfaction({ kind: 'avoidedTimeRange', startMinute: 480, endMinute: 1260 }, meetings, groups), -1);
  assert.equal(constraintSatisfaction({ kind: 'avoidedTimeRange', startMinute: 1080, endMinute: 1260 }, meetings, groups), 1);
  assert.equal(constraintSatisfaction({ kind: 'avoidedTimeRange', day: 'sunday', startMinute: 840, endMinute: 1260 }, meetings, groups), 1);
  assert.ok(Math.abs(constraintSatisfaction({ kind: 'preferredTimeRange', startMinute: 480, endMinute: 720 }, meetings, groups) - 1 / 3) < 1e-9);
  assert.equal(constraintSatisfaction({ kind: 'preferredTimeRange', day: 'thursday', startMinute: 480, endMinute: 720 }, meetings, groups), null);
  assert.equal(constraintSatisfaction({ kind: 'preferredGroup', course: 'c1', groupNumber: 2 }, meetings, groups), 1);
  assert.equal(constraintSatisfaction({ kind: 'preferredGroup', course: 'c9', groupNumber: 2 }, meetings, groups), null);
});

test('constraints from one sentence of the note share its weight', () => {
  const weighted = weightConstraints([
    { key: 'pref-0', source: 'preference', priority: 0 },
    { key: 'pref-3', source: 'preference', priority: 3 },
    ...['monday', 'sunday', 'saturday'].map((day, index) => ({ key: `note-${index}`, source: 'note', day, quote: 'finish by 4pm' })),
    { key: 'note-3', source: 'note', quote: 'Tuesday mornings' },
  ]);
  assert.deepEqual(weighted.map((item) => item.weight), [10, 7, 1, 1, 1, 3]);
});
