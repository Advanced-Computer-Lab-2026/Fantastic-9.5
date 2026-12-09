import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateBachelorProjects } from '../src/services/bachelorAllocationEngine.js';
import { checkBachelorEligibility } from '../src/services/bachelorEligibility.service.js';

const projects = [{ id: 'A', capacity: 1 }, { id: 'B', capacity: 2 }, { id: 'unused', capacity: 3 }];
const student = (id, hours, gpa, choices = ['A', 'B'], eligible = choices) => ({ id, hours, gpa, choices, eligible: new Set(eligible) });

test('rank rounds apply hours before German GPA and include exhausted choices', () => {
  const inputs = [student('B', 135, 1.3), student('A', 145, 1.7), student('C', 125, 2.1, ['A'])];
  const result = allocateBachelorProjects(projects, inputs);
  assert.deepEqual(result.map(({ student: id, project, rank }) => [id, project, rank]),
    [['A', 'A', 1], ['B', 'B', 2], ['C', null, null]]);
  assert.match(result[1].explanation, /Choice 1 filled/);
  assert.deepEqual(allocateBachelorProjects([...projects].reverse(), [...inputs].reverse()), result);
  assert.equal(allocateBachelorProjects(projects, inputs, 'gpa-first').find((row) => row.project === 'A').student, 'B');
});

test('lower GPA wins equal credit hours, missing GPA sorts last, IDs break remaining ties', () => {
  const inputs = [student('third', 145, null), student('second', 145, 1.2), student('first', 145, 1.2), student('fourth', 145, 2.4)];
  assert.equal(allocateBachelorProjects(projects, inputs).find((row) => row.project === 'A').student, 'first');
  assert.equal(allocateBachelorProjects(projects, inputs.slice(0, 2)).find((row) => row.project === 'A').student, 'second');
});

test('eligibility is rechecked for each choice without losing its original rank', () => {
  const result = allocateBachelorProjects(projects, [student('A', 145, 1.7, ['A', 'B'], ['B'])]);
  assert.equal(result[0].project, 'B');
  assert.equal(result[0].rank, 2);
});

test('reports unmet course, credit, major, GPA, and season requirements independently', () => {
  const project = { majors: ['CS'], minimumHours: 130, maximumGpa: 1.7, requiredCourses: ['course'] };
  const background = { major: 'DMET', hours: 125, gpa: null, passed: new Set(), seasonEligible: false,
    academic: { eligible: true, reasons: [] } };
  const denied = checkBachelorEligibility(background, project);
  assert.equal(denied.eligible, false);
  assert.equal(denied.checks.filter((check) => !check.passed).length, 5);
  assert.deepEqual(denied.checks.find((check) => check.missingCourses).missingCourses, ['course']);
  assert.equal(checkBachelorEligibility({ ...background, major: 'CS', hours: 130, gpa: 1.7,
    passed: new Set(['course']), seasonEligible: true }, project).eligible, true);
});
