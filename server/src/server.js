import { runStudentEvents } from './services/studentEventWorker.js';
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import { startAdvisingDeadlineReminders } from './services/advisingDeadlineReminder.worker.js';
import { startProbationWarnings } from './services/probationWarning.worker.js';
import { startSwapExpiry } from './services/swapExpiry.worker.js';
import { startWaitlistFill } from './services/waitlistFill.worker.js';


const PORT = process.env.PORT || 4000;
connectDB().then(() => {
  void runStudentEvents();
  const server = app.listen(PORT, () => {
    console.log(`Server on ${PORT}`);
    server.once('close', startAdvisingDeadlineReminders());
    server.once('close', startProbationWarnings());
    server.once('close', startSwapExpiry());
    server.once('close', startWaitlistFill());
  });
});
