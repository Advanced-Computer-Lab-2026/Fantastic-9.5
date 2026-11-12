import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startOfCampusDay } from '../src/utils/campusDate.js';
import { neutraliseFormula } from '../src/utils/csv.js';

test('startOfCampusDay returns Africa/Cairo midnight', () => {
	assert.equal(startOfCampusDay('2026-01-15').toISOString(), '2026-01-14T22:00:00.000Z');
	assert.equal(startOfCampusDay('2026-07-15').toISOString(), '2026-07-14T21:00:00.000Z');
	assert.equal(startOfCampusDay('2026-01-15', 1).toISOString(), '2026-01-15T22:00:00.000Z');
	assert.ok(Number.isNaN(startOfCampusDay('not-a-date').getTime()));
});

test('neutraliseFormula prefixes spreadsheet formula starters only', () => {
	for (const value of ['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx']) {
		assert.equal(neutraliseFormula(value), `'${value}`);
	}
	assert.equal(neutraliseFormula('Plain text'), 'Plain text');
	assert.equal(neutraliseFormula(''), '');
});
