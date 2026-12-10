// Office hours demo (#98): one advisor with tomorrow's office hours (some tutorial and locked slots) and two
// students to book them. Adds only its own fictional accounts and replaces only their office hours, so it is safe
// to run again. Usage: OFFICE_HOURS_DEMO_PASSWORD=<12+ characters> npm run seed:office-hours
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../src/models/User.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { OfficeHourBlock } from '../src/models/OfficeHourBlock.js';
import { OfficeHourSlot } from '../src/models/OfficeHourSlot.js';
import { campusInstant } from '../src/utils/campusDate.js';
import { campusDay, generateSlots, minutesOf } from '../src/services/officeHoursSlots.js';

if (process.env.NODE_ENV === 'production') throw new Error('The office hours demo never runs in production.');
const uri = process.env.MONGO_URI;
if (!uri) throw new Error('Set MONGO_URI.');
const password = process.env.OFFICE_HOURS_DEMO_PASSWORD;
if (!password || password.length < 12) throw new Error('Set OFFICE_HOURS_DEMO_PASSWORD to at least 12 characters.');

const add = async (Model, identity, values) => await Model.findOne(identity) ?? Model.create({ ...identity, ...values });

await mongoose.connect(uri);
try {
  const passwordHash = await bcrypt.hash(password, 10);
  const advisor = await add(User, { email: 'officehours.advisor@guc.edu.eg' },
    { fullName: 'Demo Office Hours Advisor', role: 'advisor', passwordHash });
  const students = [];
  for (const [index, name] of ['StudentA', 'StudentB'].entries()) {
    const student = await add(User, { email: `officehours.${name.toLowerCase()}@student.guc.edu.eg` },
      { fullName: `Demo Office Hours ${name}`, role: 'student', passwordHash });
    await add(StudentProfile, { user: student._id },
      { studentId: `98-${9100 + index}`, studentType: 'normal', major: 'CS', currentSemester: 5 });
    students.push(student);
  }

  // Tomorrow (Cairo), 10:00–12:00 in 15-minute slots: 10:30 is a tutorial, 11:15–11:45 locked.
  const date = campusDay(new Date(Date.now() + 86_400_000));
  const block = { date, startTime: '10:00', endTime: '12:00', slotLengthMinutes: 15, location: 'C7.204' };
  const old = await OfficeHourBlock.find({ advisor: advisor._id }).select('_id').lean();
  await OfficeHourSlot.deleteMany({ block: { $in: old.map((item) => item._id) } });
  await OfficeHourBlock.deleteMany({ advisor: advisor._id });
  const saved = await OfficeHourBlock.create({ advisor: advisor._id, ...block,
    startsAt: campusInstant(date, minutesOf(block.startTime)), endsAt: campusInstant(date, minutesOf(block.endTime)) });
  const blocked = { '10:30': 'tutorial', '11:15': 'locked', '11:30': 'locked' };
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
  await OfficeHourSlot.insertMany(generateSlots(block).map((slot) => {
    const reason = blocked[time.format(slot.startsAt)];
    return { block: saved._id, advisor: advisor._id, ...slot, status: reason ? 'blocked' : 'free', blockReason: reason ?? null };
  }));

  console.log(`Office hours on ${date}, 10:00–12:00 at C7.204 for ${advisor.email}.`);
  console.log(`Students: ${students.map((student) => student.email).join(', ')} (password from OFFICE_HOURS_DEMO_PASSWORD).`);
} finally {
  await mongoose.disconnect();
}
