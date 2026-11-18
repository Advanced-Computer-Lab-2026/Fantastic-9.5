import { SWAP_EXPIRY_CHECK_INTERVAL_MS } from '../constants/academicRules.js';
import { expireSwapRequests } from './swapExpiry.service.js';

// #38: started only by server.js after the DB connects, never by importing app.js in tests.
// Expiry is idempotent, so checking often never changes a request twice.
export function startSwapExpiry() {
  let running = false;
  let stopped = false;
  async function check() {
    if (running || stopped) return;
    running = true;
    try {
      await expireSwapRequests();
    } catch (error) {
      console.error('Could not expire whole-schedule swap requests:', error.message);
    } finally { running = false; }
  }
  const timer = setInterval(check, SWAP_EXPIRY_CHECK_INTERVAL_MS);
  timer.unref();
  void check();
  return () => { stopped = true; clearInterval(timer); };
}
