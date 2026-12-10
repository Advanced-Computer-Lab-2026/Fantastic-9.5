import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOfficeHoursInvite } from '../src/services/officeHoursCalendar.service.js';
import { getBookingInvite, listMyBookings } from '../src/services/officeHoursBookings.service.js';

const slot = {
  _id: '123', startsAt: new Date('2027-07-01T10:00:00+03:00'), endsAt: new Date('2027-07-01T10:15:00+03:00'),
  advisor: { fullName: 'Advisor' }, block: { location: 'Room A, campus' },
  booking: { student: { fullName: 'Student' }, bookedAt: new Date('2027-06-30Z'),
    topic: 'مشروع'.repeat(25) + '\nnext;step', calendarEventIds: { student: 'abc' } },
};

test('invite preserves summer Cairo time and escaped Unicode text across RFC folds', () => {
  const invite = buildOfficeHoursInvite(slot);
  assert.ok(invite.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  const unfolded = invite.replaceAll('\r\n ', '');
  assert.ok(unfolded.includes('DTSTART:20270701T070000Z\r\nDTEND:20270701T071500Z'));
  assert.ok(unfolded.includes('LOCATION:Room A\\, campus'));
  assert.ok(unfolded.includes('DESCRIPTION:' + 'مشروع'.repeat(25) + '\\nnext\\;step'));
  assert.notEqual(buildOfficeHoursInvite({ ...slot, booking: { ...slot.booking, bookedAt: new Date() } }), invite);
});

for (const role of ['student', 'advisor']) {
  test(role + ' receives participant-scoped bookings and invite', async () => {
    const actor = { id: 'me', role };
    const field = role === 'advisor' ? 'advisor' : 'booking.student';
    const model = {
      find(filter) {
        assert.deepEqual(filter, { [field]: 'me', status: 'booked' });
        return { populate() { return this; }, sort() { return this; }, lean: () => [slot] };
      },
      findOne(filter) {
        assert.deepEqual(filter, { [field]: 'me', status: 'booked', _id: slot._id });
        return { populate() { return this; }, lean: () => slot };
      },
    };
    const upcoming = await listMyBookings(model, actor, new Date('2027-06-30Z'));
    assert.equal(upcoming.upcoming[0].otherParty, role === 'advisor' ? 'Student' : 'Advisor');
    assert.equal(upcoming.upcoming[0].calendarAdded, role === 'student');
    const past = await listMyBookings(model, actor, slot.startsAt);
    assert.equal(past.past.length, 1);
    assert.equal(past.upcoming.length, 0);
    assert.equal(await getBookingInvite(model, actor, slot._id), buildOfficeHoursInvite(slot));
  });
}
