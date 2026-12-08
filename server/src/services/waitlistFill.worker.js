import { WAITLIST_SWEEP_INTERVAL_MS } from '../constants/academicRules.js';
import { onSeatsFreed } from '../utils/seatEvents.js';
import { fillFreedSeats, sweepWaitlists } from './waitlistFill.service.js';

// Started only by server.js after the DB connects, never by importing app.js in tests.
// Freed seats are filled as soon as the change that frees them commits; the sweep is a safety net
// for seats that opened while the server was down and for queues whose advising deadline passed.
export function startWaitlistFill() {
  let running = false;
  let stopped = false;
  const unsubscribe = onSeatsFreed((seats) => (stopped ? undefined : fillFreedSeats(seats)));
  async function sweep() {
    if (running || stopped) return;
    running = true;
    try {
      await sweepWaitlists();
    } catch (error) {
      console.error('Could not fill seats from the waitlists:', error.message);
    } finally { running = false; }
  }
  const timer = setInterval(sweep, WAITLIST_SWEEP_INTERVAL_MS);
  timer.unref();
  void sweep();
  return () => { stopped = true; unsubscribe(); clearInterval(timer); };
}
