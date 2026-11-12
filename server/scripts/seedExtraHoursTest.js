// Test data for extra-hours payment (#91-#93): one APPROVED, unpaid request plus a funded wallet.
//   node scripts/seedExtraHoursTest.js <advising-student-email> [walletEgp=2000]
// Uses MONGO_URI from server/.env. Development databases only. Safe to re-run: an existing
// unpaid approved request for the student is reused, and the wallet is only topped up to the target.
import 'dotenv/config';
import mongoose from 'mongoose';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { Course } from '../src/models/Course.js';
import { CourseOffering } from '../src/models/CourseOffering.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { ExtraHoursRequest } from '../src/models/ExtraHoursRequest.js';
import { Schedule } from '../src/models/Schedule.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { Wallet } from '../src/models/Wallet.js';
import { WalletTransaction } from '../src/models/WalletTransaction.js';
import { EXTRA_HOUR_PRICES_PIASTRES } from '../src/constants/academicRules.js';
import { findCurrentTerm } from '../src/services/scheduleWorkflow.service.js';

const [email, walletArg] = process.argv.slice(2);
const targetBalance = Math.round(Number(walletArg ?? 2000) * 100);
const fail = (message) => { console.error(`✗ ${message}`); process.exitCode = 1; };

async function main() {
	if (!email) return fail('Usage: node scripts/seedExtraHoursTest.js <advising-student-email> [walletEgp]');
	if (!process.env.MONGO_URI) return fail('MONGO_URI is not set (server/.env).');
	await mongoose.connect(process.env.MONGO_URI);

	const student = await User.findOne({ email: email.toLowerCase(), role: 'student', isActive: true }).lean();
	const profile = student && await StudentProfile.findOne({ user: student._id, studentType: 'advising' }).lean();
	if (!profile) return fail('No active advising student with that email.');
	if (profile.academicStanding === 'probation') return fail('That student is on probation, so extra hours are not allowed. Pick another.');
	const term = await findCurrentTerm();
	if (!term) return fail('No academic term exists.');
	const advisor = await User.findOne({ role: 'advisor', isActive: true }).lean();
	const coordinator = await User.findOne({ role: 'coordinator', isActive: true }).lean();
	if (!advisor || !coordinator) return fail('Need at least one active Advisor and one Coordinator account.');

	let request = await ExtraHoursRequest.findOne({ student: student._id, term: term._id, decision: 'approved',
		activatedAt: null, withdrawnAt: null, cancelledAt: null, revokedAt: null });
	if (!request) {
		const termDoc = await AcademicTerm.findById(term._id).select('season').lean();
		const offerings = await CourseOffering.find({ term: term._id, isPublished: true,
			eligibleGroups: { $elemMatch: { major: profile.major, semester: { $lte: profile.currentSemester } } } })
			.populate('course', 'code name creditHours prerequisites offeringSeasons').lean();
		const records = await CourseRecord.find({ student: student._id }).select('course status').lean();
		const known = new Map(records.map((r) => [String(r.course), r.status]));
		const passed = new Set(records.filter((r) => r.status === 'passed').map((r) => String(r.course)));
		const schedule = await Schedule.findOne({ student: student._id, term: term._id }).lean();
		const inSchedule = new Set((await CourseOffering.find({ _id: { $in: (schedule?.entries ?? []).map((e) => e.offering) } })
			.select('course').lean()).map((o) => String(o.course)));
		const pick = offerings.find(({ course }) => course?.offeringSeasons.includes(termDoc.season)
			&& !['passed', 'current'].includes(known.get(String(course._id))) && !inSchedule.has(String(course._id))
			&& (course.prerequisites ?? []).every((id) => passed.has(String(id))));
		if (!pick) return fail('No eligible published offering found for this student in the current term.');
		const kind = known.has(String(pick.course._id)) ? 'repeated' : 'new';
		const unitPrice = EXTRA_HOUR_PRICES_PIASTRES[kind];
		const hours = pick.course.creditHours;
		request = await ExtraHoursRequest.create({
			student: student._id, term: term._id, requestedBy: advisor._id,
			items: [{ course: pick.course._id, hours, kind, unitPrice, subtotal: hours * unitPrice }],
			totalHours: hours, totalAmount: hours * unitPrice,
			eligibility: { allowanceHours: 0, graduatingWithinYear: false },
			decision: 'approved', decisionNote: 'Test data: approved for payment testing.',
			decidedBy: coordinator._id, decidedAt: new Date(),
		});
		console.log(`✓ Approved request for ${pick.course.code} (${hours}h, ${kind}) = ${request.totalAmount / 100} EGP`);
	} else console.log(`✓ Reusing the existing approved, unpaid request (${request.totalAmount / 100} EGP)`);

	let wallet = await Wallet.findOne({ student: student._id });
	if (!wallet) wallet = await Wallet.create({ student: student._id, balance: 0 });
	if (wallet.balance < targetBalance) {
		const top = targetBalance - wallet.balance;
		const updated = await Wallet.findOneAndUpdate({ _id: wallet._id }, { $inc: { balance: top } }, { new: true });
		await WalletTransaction.create({ wallet: wallet._id, type: 'refundCredit', amount: top, balanceAfter: updated.balance });
		console.log(`✓ Wallet topped up to ${updated.balance / 100} EGP (recorded as a test credit)`);
	} else console.log(`✓ Wallet already holds ${wallet.balance / 100} EGP`);
	console.log(`\nSign in as ${email} → Extra hours → Pay now → My wallet or Stripe sandbox.`);
}

main().catch((error) => fail(error.message)).finally(() => mongoose.disconnect());
