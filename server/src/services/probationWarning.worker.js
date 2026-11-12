import { PROBATION_WARNING_CHECK_INTERVAL_MS } from '../constants/academicRules.js';
import { evaluateProbationWarnings } from './probationWarning.service.js';

// #118: started only by server.js after the DB connects, never by importing app.js in tests. The
// evaluation is idempotent per student and term, so checking often never sends a second warning.
export function startProbationWarnings() {
  let running = false;
  let stopped = false;
  async function check() {
    if (running || stopped) return;
    running = true;
    try {
      const result = await evaluateProbationWarnings();
      const failed = result.warned.filter((item) => item.emailStatus === 'failed').length;
      if (failed) console.error(`Probation warnings: ${failed} delivery failures.`);
    } catch (error) {
      console.error('Could not run the probation warning evaluation:', error.message);
    } finally { running = false; }
  }
  const timer = setInterval(check, PROBATION_WARNING_CHECK_INTERVAL_MS);
  timer.unref();
  void check();
  return () => { stopped = true; clearInterval(timer); };
}
