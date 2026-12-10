# Office hours booking (#98)

Advisors publish office hours as a grid of time slots; students pick an advisor and a day and book a free slot.
Times are Cairo time everywhere (stored as UTC instants, correct across daylight saving).

Work split: Gebaly22 owns publishing, blocking and booking. Adham owns My office hours, cancelling, notifications
and calendar invites (`/bookings/*`). Both are merged on `feature/office-hours-slots`.

## Decisions

- **Staff role:** advisors only. There is no instructor role.
- **Tutorial and locked slots:** the advisor marks them by hand on the grid. They are not derived from course sessions.
- **Slot status:** `free | booked | blocked`, with `blockReason` `tutorial | locked | other` on blocked slots.

## Data

| Model | Fields |
| --- | --- |
| OfficeHourBlock | advisor, date (`YYYY-MM-DD`), startTime, endTime (`HH:MM`), slotLengthMinutes (10–60), location (room or link), startsAt, endsAt |
| OfficeHourSlot | block, advisor, startsAt, endsAt, status, blockReason, booking `{ student, topic, bookedAt, calendarEventIds }` or null, cancelledAt, cancelledBy |

A booking's id is its slot's id.

## API (`/api/office-hours`)

| Method | Path | Role | Notes |
| --- | --- | --- | --- |
| POST | `/blocks` | advisor | Start before end, not in the past, no overlap with the advisor's blocks, at most 48 slots |
| GET | `/blocks/mine` | advisor | Today on, with slots; booked slots include the student's name and topic |
| DELETE | `/blocks/:id` | advisor | 409 while the block has bookings |
| PATCH | `/slots/:id/block` | advisor | `{ status: 'blocked', reason, toSlot? }` or `{ status: 'free', toSlot? }`; 409 on a booked slot in the range |
| GET | `/advisors` | student | Advisors with upcoming slots, including fully booked days. Advisors with free time appear first. |
| GET | `/slots?advisor=&date=` | student, advisor | One advisor's day; other students' bookings show only as booked |
| POST | `/slots/:id/book` | student | `{ topic }` (3–200 characters); 409 if the slot is not free |
| GET | `/bookings/mine` | both | Adham |
| POST | `/bookings/:id/cancel` | both | Adham |
| GET | `/bookings/:id/ics` | both | Adham |

Booking is one `findOneAndUpdate` filtered on `status: 'free'`, so two students booking the same slot at once get
one success and one 409.

A student's limits, counting bookings that have not ended yet (`OFFICE_HOURS_MAX_*` in
`server/src/constants/officeHours.js`; the client mirrors them in `OFFICE_HOURS_LIMITS`):

- no two bookings at the same time, with any advisors;
- one upcoming booking per advisor;
- at most 3 upcoming bookings in all.

The checks and the booking run in one transaction that first writes the student's `OfficeHourBookingLock` document,
so two bookings by the same student at once (two tabs, two advisors) conflict there and MongoDB retries the second
after the first commits; the second then sees the first and is refused. The Book a slot tab explains a limit before
the student picks a slot and shows slots that clash with their other bookings as "You're busy". The winning booking also writes the advisor notification in its transaction. Google events are added after commit for each connected participant. The `/bookings` routes are
`officeHoursBookingsRouter`, mounted inside the office-hours router.

## Pages

Both pages show slots as a time grid (`SlotGrid`): one chip per slot, at most 8 a row, with the state written on it
(Free, Booked, Tutorial, Locked, Unavailable, Past, Your booking, You're busy) and a colour to match.

- Advisors open **Office hours → My schedule** to publish a day. Click a chip, or Shift-click a second chip for a range, then mark it Tutorial, Locked, Unavailable or Free in the toolbar under the grid. A booked chip shows the student and topic. The **Bookings** tab lists meetings by period.
- Students open **Office hours → Book a slot**. On the left is a scrolling list of advisors (`AdvisorList`) with the next free slot and the number of free slots, soonest first; advisors whose slots are all taken come last, marked Full. The first advisor is shown until the student picks one. On the right: the day buttons, the grid, and a booking form right under it (time and place, topic, Book). The confirmation is a success bar with a downloadable calendar invite. A booking conflict refreshes the grid and says why. At a booking limit the page explains it up front, and slots that clash with the student's other bookings show as You're busy.
- Both participants can download the same private invite from their booking row. **Upcoming** meetings can be cancelled after confirmation. Started meetings move to **Past**. The other participant receives a notification when a meeting is cancelled.
- **Calendar** lists upcoming office hours for each role. With Google OAuth configured, either participant can connect before booking to receive an event automatically. Cancellation removes the event from each connected calendar.

## Demo

```bash
cd server
npm run seed:office-hours   # OFFICE_HOURS_DEMO_PASSWORD (12+ characters) in server/.env or the shell
node --test tests/officeHours.test.js tests/officeHoursBookings.test.js
```

The seed adds `officehours.advisor@guc.edu.eg` with office hours tomorrow, 10:00–12:00 at C7.204 (10:30 tutorial,
11:15–11:45 locked), and two students `officehours.studenta@student.guc.edu.eg` and `officehours.studentb@…`.
It only touches these accounts and their office hours, so it is safe to run again.

1. Sign in as the advisor, open **Office hours**, and see tomorrow's grid. Publish another day.
2. Sign in as student A, open **Office hours**, choose the advisor and book a free slot with a topic.
3. Sign in as student B: the same slot is now greyed out as booked. Booking it from a stale page gives the
   "just booked" message.
4. Back as the advisor: the slot shows student A and the topic, the **Bookings** tab lists it and the bell shows
   an "Office hours booked" notification.
5. As student A, try a second slot with the same advisor: refused (one upcoming booking per advisor).
6. As student A, open **My bookings**: download the .ics, then cancel. The slot is free again on both sides and the
   advisor is notified.

## Integration tests

From `server/`, set `OFFICE_HOURS_TEST_URI` to a development MongoDB replica set and run
`node --test tests/officeHoursIntegration.test.js`. The suite creates and removes its own randomly
named database. It calls the authenticated HTTP routes to check concurrent publishing, booking races,
participant-only access, notifications, past meetings and cancellation. A simulated Google provider
exercises both OAuth callbacks and event creation and deletion without personal accounts.
