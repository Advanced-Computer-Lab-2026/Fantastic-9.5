// Test helper: marks a student's existing current-term schedule as processed so calendar sync (#116) has data.
//   node scripts/processScheduleTest.js <student-email> [--yes]
// Dry run by default. Needs a schedule with at least one course; seats were already counted when it was built.
// Development databases only. This skips the normal Process checks (pending requests, approvals, payments).
import 'dotenv/config';
import mongoose from 'mongoose';
import { Schedule } from '../src/models/Schedule.js';
import { User } from '../src/models/User.js';
import { findCurrentTerm } from '../src/services/scheduleWorkflow.service.js';

const [email] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const apply = process.argv.includes('--yes');
const fail = (message) => { console.error(`✗ ${message}`); process.exitCode = 1; };

async function main() {
	if (!email) return fail('Usage: node scripts/processScheduleTest.js <student-email> [--yes]');
	if (!process.env.MONGO_URI) return fail('MONGO_URI is not set (server/.env).');
	await mongoose.connect(process.env.MONGO_URI);
	const student = await User.findOne({ email: email.toLowerCase(), role: 'student' }).lean();
	if (!student) return fail('No student with that email.');
	const term = await findCurrentTerm();
	if (!term) return fail('No academic term exists.');
	const schedule = await Schedule.findOne({ student: student._id, term: term._id });
	if (!schedule) return fail('This student has no schedule for the current term. Build a draft in Build schedule first (advising), or assign a group (normal).');
	if (schedule.processedAt) return console.log('✓ Already processed. Nothing to do.');
	if (!schedule.entries.length) return fail('The draft has no courses. Add courses and slots first.');
	const coordinator = await User.findOne({ role: 'coordinator', isActive: true }).select('_id').lean();
	if (!coordinator) return fail('Need an active Coordinator account.');
	console.log(`${apply ? 'Processing' : 'Would process'} ${schedule.entries.length} course(s) for ${email} in ${term.academicYear} ${term.season}.`);
	if (!apply) return console.log('Nothing written. Re-run with --yes to apply.');
	schedule.readyForReviewAt ??= new Date();
	schedule.readyForReviewBy ??= coordinator._id;
	schedule.processedAt = new Date();
	schedule.processedBy = coordinator._id;
	await schedule.save();
	console.log('✓ Schedule processed. Reload My calendar and click Sync schedule.');
}

main().catch((error) => fail(error.message)).finally(() => mongoose.disconnect());
