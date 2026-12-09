import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AcademicTerm } from '../src/models/AcademicTerm.js';
import { BachelorSeason } from '../src/models/BachelorSeason.js';
import { BachelorProject } from '../src/models/BachelorProject.js';
import { BachelorPreference } from '../src/models/BachelorPreference.js';
import { Course } from '../src/models/Course.js';
import { CourseRecord } from '../src/models/CourseRecord.js';
import { StudentProfile } from '../src/models/StudentProfile.js';
import { User } from '../src/models/User.js';
import { BACHELOR_PROJECT_ENGLISH_CODES } from '../src/constants/academicRules.js';

const uri = process.env.MONGO_URI ?? '';
if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/bachelor_demo(?:\?|$)/.test(uri) || process.env.NODE_ENV === 'production') {
  throw new Error('Use a local MongoDB replica set and the dedicated bachelor_demo database.');
}

const add = async (Model, identity, values) => await Model.findOne(identity) ?? Model.create({ ...identity, ...values });
const DAY = 86_400_000;
await mongoose.connect(uri);
try {
  if (process.argv.includes('--close')) {
    const result = await BachelorSeason.updateOne({ phase: 'open' }, { $set: { deadline: new Date() }, $inc: { revision: 1 } });
    console.log(result.matchedCount ? 'Closed preferences for the local demo.' : 'No open demo season found.');
  } else {
    const password = process.env.BACHELOR_DEMO_PASSWORD;
    if (!password || password.length < 12) throw new Error('Set BACHELOR_DEMO_PASSWORD to at least 12 characters.');
    const passwordHash = await bcrypt.hash(password, 10);
    const account = (name, role) => add(User, {
      email: `bachelor.${name.toLowerCase()}@${role === 'student' ? 'student.' : ''}guc.edu.eg`,
    }, { fullName: `Demo ${name}`, role, passwordHash });
    const coordinator = await account('Coordinator', 'coordinator');
    const supervisors = [await account('SupervisorOne', 'advisor'), await account('SupervisorTwo', 'advisor')];
    const now = Date.now();
    const year = new Date(now).getUTCFullYear();
    const term = await add(AcademicTerm, { season: 'winter', academicYear: `${year}/${year + 1}` }, {
      termStartDate: new Date(now - DAY), termEndDate: new Date(now + DAY * 90),
      teachingStartDate: new Date(now + DAY), teachingEndDate: new Date(now + DAY * 75),
      advisingDeadline: new Date(now + DAY * 7), swapDeadline: new Date(now + DAY * 7),
    });
    const season = await add(BachelorSeason, { term: term._id }, {
      deadline: new Date(now + DAY), supervisors: supervisors.map((user) => user._id), priority: 'hours-first',
    });
    const required = [];
    for (const code of BACHELOR_PROJECT_ENGLISH_CODES) required.push(await add(Course, { code }, {
      name: `Demo English ${code}`, creditHours: 2, type: 'huma', curriculum: [{ major: 'CS', semester: 1 }],
      offeringSeasons: ['winter'],
    }));
    required.push(await add(Course, { code: 'DEMO 101' }, {
      name: 'Computing Fundamentals', creditHours: 7, type: 'core', curriculum: [{ major: 'CS', semester: 1 }],
      offeringSeasons: ['winter'],
    }));
    const electives = [];
    for (let number = 1; number <= 26; number++) electives.push(await add(Course, { code: `DEMO ${200 + number}` }, {
      name: `Demonstration elective ${number}`, creditHours: 5, type: 'elective',
      curriculum: [{ major: 'CS', semester: 7 }], offeringSeasons: ['winter'],
    }));
    for (const [index, name, gpa, count] of [[0, 'StudentA', 1.7, 26], [1, 'StudentB', 1.3, 24], [2, 'StudentC', 2.1, 22]]) {
      const student = await account(name, 'student');
      await add(StudentProfile, { user: student._id }, { studentId: `99-100${index}`, major: 'CS', gpa, studentType: 'normal', currentSemester: 8 });
      for (const course of [...required, ...electives.slice(0, count)]) await add(CourseRecord,
        { student: student._id, course: course._id, academicYear: term.academicYear, sitting: 'winter' },
        { status: 'passed', grade: 'B' });
    }
    for (const [title, topic, capacity, supervisor, minimumHours] of [
      ['AI-Powered Medical Image Analysis', 'Applied AI', 1, supervisors[0], 125],
      ['Smart Campus IoT Platform', 'Connected systems', 2, supervisors[1], 130],
      ['Accessible Wayfinding', 'Human-computer interaction', 2, supervisors[1], 140],
    ]) await add(BachelorProject, { season: season._id, title }, {
      topic, description: 'Develop and evaluate a working prototype using fictional or public demonstration data.',
      summary: 'Design a prototype and present a reproducible evaluation.', objectives: 'Translate research ideas into a tested prototype.',
      deliverables: 'Source code, a short report and a final demonstration.', skills: ['Research', 'Software development'],
      majors: ['CS'], minimumHours, capacity, supervisor: supervisor._id, status: 'published',
    });
    console.log(`Fictional season ${season._id} ready. Sign in as ${coordinator.email} or a demo student to start.`);
    console.log(`${await BachelorPreference.countDocuments({ season: season._id })} existing preference records preserved.`);
  }
} finally {
  await mongoose.disconnect();
}
