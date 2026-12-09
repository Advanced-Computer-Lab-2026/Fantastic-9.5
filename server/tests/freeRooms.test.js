import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';
import { roomWindows } from '../src/services/freeRooms.service.js';
import { cairoDateTime, nextOpening } from '../../client/src/utils/roomAvailability.js';

const session = (room, startMinute, endMinute, day = 'monday') => ({ room, day, startMinute, endMinute });
const offerings = [{ slots: [{ sessions: [session('c3.201', 600, 630), session('C3.201 ', 570, 610),
  session('C3.201', 630, 645), session('H1', 600, 750, 'tuesday')] }] }];

test('all published rooms are candidates and touching or overlapping bookings form one interval', () => {
  const [first, second] = roomWindows(offerings, 'monday');
  assert.deepEqual(first, { room: 'C3.201', openings: [{ startMinute: 0, endMinute: 570 }, { startMinute: 645, endMinute: 1440 }] });
  assert.deepEqual(second, { room: 'H1', openings: [{ startMinute: 0, endMinute: 1440 }] });
  assert.deepEqual(nextOpening(first.openings, 540, 30), { from: 540, until: 570 });
  assert.deepEqual(nextOpening(first.openings, 540, 45), { from: 645, until: 1440 });
  assert.deepEqual(nextOpening(first.openings, 645, 30), { from: 645, until: 1440 });
  assert.equal(nextOpening(first.openings, 1430, 30), null);
  assert.deepEqual(roomWindows([{ slots: [{ sessions: [session('H1', 0, 1440)] }] }], 'monday')[0].openings, []);
});

test('current time uses the Cairo date across UTC midnight and daylight-saving offsets', () => {
  assert.deepEqual(cairoDateTime(new Date('2026-12-06T22:05:00Z')), { date: '2026-12-07', time: '00:05' });
  assert.deepEqual(cairoDateTime(new Date('2026-07-06T21:05:00Z')), { date: '2026-07-07', time: '00:05' });
});

test('authenticated room finder validates dates and scopes occupancy to published offerings in teaching terms', async t => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'free-rooms-isolated-test';
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  });
  const id = '800000000000000000000001';
  t.mock.method(User, 'findById', () => ({ select: async () => ({ _id: id, role: 'student', isActive: true }) }));
  let termIds = ['winter', 'overlap'];
  const query = data => ({ select: () => ({ lean: async () => data }) });
  const terms = t.mock.method(AcademicTerm, 'find', () => query(termIds.map(_id => ({ _id }))));
  const published = t.mock.method(CourseOffering, 'find', () => query(offerings));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/free-rooms';
  const headers = { Cookie: 'session=' + signSessionToken(id) };
  assert.equal((await fetch(url)).status, 401);
  for (const suffix of ['', '?date=2026-02-30', '?date[]=2026-12-07', '?date=foo']) {
    assert.equal((await fetch(url + suffix, { headers })).status, 400);
  }
  async function load(date) {
    const response = await fetch(url + '?date=' + date, { headers });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  }
  assert.equal((await load('2026-12-11')).status, 'non-teaching-day');
  assert.equal(terms.mock.callCount(), 0);
  assert.deepEqual((await load('2026-12-07')).rooms, roomWindows(offerings, 'monday'));
  assert.deepEqual(terms.mock.calls[0].arguments[0], { teachingStartDate: { $lt: new Date('2026-12-08Z') },
    teachingEndDate: { $gte: new Date('2026-12-07Z') } });
  assert.deepEqual(published.mock.calls[0].arguments[0], { term: { $in: termIds }, isPublished: true });
  termIds = [];
  assert.equal((await load('2026-12-07')).status, 'outside-teaching-period');
  assert.equal(published.mock.callCount(), 1);
});
