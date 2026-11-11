import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { User } from '../src/models/User.js';
import { signSessionToken } from '../src/services/session.service.js';

test('User story 128 Bulk CSV Import for Course Catalogue (isolated database mocks)', async (t) => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'local-test-secret-for-course-import-tests';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/courses`;
  const adminId = '650000000000000000000001';
  const cookie = `session=${signSessionToken(adminId)}`;

  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });

  function setupMock({ existingCourses = [], role = 'admin', active = true } = {}) {
    let bulkWriteOps = [];

    t.mock.method(User, 'findById', () => ({
      select: async () => ({
        _id: adminId,
        role,
        isActive: active,
        fullName: 'System Admin',
        email: 'admin@guc.edu.eg',
      }),
    }));

    t.mock.method(Course, 'find', (query) => {
      const codes = query?.code?.$in || [];
      return {
        select: () => ({
          lean: async () => existingCourses.filter((c) => codes.includes(c.code)),
        }),
      };
    });

    t.mock.method(mongoose.connection, 'transaction', async (callback) => {
      return callback({ testSession: true });
    });

    t.mock.method(Course, 'bulkWrite', async (ops) => {
      bulkWriteOps = ops;
      const upsertedCount = ops.filter((op) => !existingCourses.some((c) => c.code === op.updateOne.filter.code)).length;
      const matchedCount = ops.length - upsertedCount;
      return {
        upsertedCount,
        matchedCount,
        modifiedCount: matchedCount,
      };
    });

    return {
      getOps: () => bulkWriteOps,
    };
  }

  async function uploadCsv(csvContent, { authenticated = true, fileName = 'courses.csv' } = {}) {
    const boundary = '----WebKitFormBoundaryTest7MA4YWxkTrZu0gW';
    const body = [
      `--${boundary}`,
      `Content-Disposition: form-data; name="file"; filename="${fileName}"`,
      'Content-Type: text/csv',
      '',
      csvContent,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const response = await fetch(`${base}/import`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        ...(authenticated ? { Cookie: cookie } : {}),
      },
      body,
    });
    return { status: response.status, ...(await response.json()) };
  }

  await t.test('imports courses with intra-batch prerequisites successfully', async (t) => {
    const { getOps } = setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CSEN 102,Intro to Computer Science,6,core,CS,1,winter,',
      'CSEN 202,Intro to Programming,6,core,CS,2,spring,CSEN 102',
      'CSEN 301,Data Structures,6,core,CS,3,winter,"CSEN 102, CSEN 202"',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 201);
    assert.equal(result.ok, true);
    assert.equal(result.data.imported, 3);
    assert.equal(result.data.created, 3);

    const ops = getOps();
    assert.equal(ops.length, 3);

    const csen102Id = String(ops[0].updateOne.update.$setOnInsert._id);
    const csen202Id = String(ops[1].updateOne.update.$setOnInsert._id);

    // CSEN 202 prerequisites should contain CSEN 102's pregenerated ID
    assert.deepEqual(ops[1].updateOne.update.$set.prerequisites, [csen102Id]);
    // CSEN 301 prerequisites should contain both IDs
    assert.deepEqual(ops[2].updateOne.update.$set.prerequisites, [csen102Id, csen202Id]);
  });

  await t.test('accepts flexible headers like faculty/major and case differences', async (t) => {
    setupMock();
    const csv = [
      'Course Code,Course Name,Credit Hours,Course Type,Faculty/Major,Recommended Semester,Offering Season,Prerequisites',
      'CSEN 101,Basics,3,core,MET,1,winter,—',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 201);
    assert.equal(result.ok, true);
    assert.equal(result.data.imported, 1);
  });

  await t.test('imports user csv with full faculty names, Fall season and intra-batch prerequisites', async (t) => {
    setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CS101,Introduction to Computer Science,6,core,Media Engineering and Technology,1,Fall,',
      'MET202,Data Structures and Algorithms,6,core,Media Engineering and Technology,3,Fall,CS101',
      'HUM101,Introduction to Philosophy,4,huma,General Electives,2,Spring,',
      'EL301,Advanced Web Development,6,elective,Computer Science,5,Spring,MET202',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 201);
    assert.equal(result.ok, true);
    assert.equal(result.data.imported, 4);
    assert.equal(result.data.rows, 4);
  });

  await t.test('rejects CSV with self-prerequisite course', async (t) => {
    setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CSEN 102,Intro to CS,6,core,CS,1,winter,CSEN 102',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 400);
    assert.equal(result.ok, false);
    assert.match(result.error.message, /CSV validation failed/);
    assert.ok(result.error.details.some((d) => d.includes('cannot be its own prerequisite')));
  });

  await t.test('rejects CSV with circular prerequisite dependencies', async (t) => {
    setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CSEN 101,Course A,3,core,CS,1,winter,CSEN 102',
      'CSEN 102,Course B,3,core,CS,2,spring,CSEN 101',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 400);
    assert.equal(result.ok, false);
    assert.ok(result.error.details.some((d) => d.includes('Circular prerequisite dependency detected')));
  });

  await t.test('rejects CSV when a prerequisite is completely unknown', async (t) => {
    setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CSEN 201,Course A,3,core,CS,2,winter,UNKNOWN 999',
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 400);
    assert.equal(result.ok, false);
    assert.ok(result.error.details.some((d) => d.includes('UNKNOWN 999') && d.includes('not found')));
  });

  await t.test('enforces atomic failure: zero courses imported when any row fails', async (t) => {
    const { getOps } = setupMock();
    const csv = [
      'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites',
      'CSEN 101,Valid Course,3,core,CS,1,winter,',
      'CSEN 102,Invalid Course,99,core,CS,1,winter,', // invalid credit hours > 8
    ].join('\n');

    const result = await uploadCsv(csv);
    assert.equal(result.status, 400);
    assert.equal(result.ok, false);
    assert.equal(getOps().length, 0); // No bulkWrite executed
  });

  await t.test('rejects non-admin roles', async (t) => {
    setupMock({ role: 'coordinator' });
    const csv = 'code,name,creditHours,type,faculty,recommendedSemester,offeringSeason,prerequisites\nCSEN 101,Course,3,core,CS,1,winter,';
    const result = await uploadCsv(csv);
    assert.equal(result.status, 403);
  });
});
