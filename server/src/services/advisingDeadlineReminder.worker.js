import { ADVISING_REMINDER_CHECK_INTERVAL_MS } from '../constants/academicRules.js';
import { runAdvisingDeadlineReminders } from './advisingDeadlineReminder.service.js';

// Started only by server.js after the DB connects, never by importing app.js in tests.
export function startAdvisingDeadlineReminders() {
  let running = false;
  let stopped = false;
  async function check() {
    if (running || stopped) return;
    running = true;
    try {
      const result = await runAdvisingDeadlineReminders();
      if (result.failed) console.error(`Advising deadline reminders: ${result.failed} delivery failures; retrying at the next check.`);
    } catch (error) {
      console.error('Could not check advising deadline reminders:', error.message);
    } finally { running = false; }
  }
  const timer = setInterval(check, ADVISING_REMINDER_CHECK_INTERVAL_MS);
  timer.unref();
  void check();
  return () => { stopped = true; clearInterval(timer); };
}
