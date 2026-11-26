import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consumeStudentEvents } from '../src/services/studentEventWorker.js';

const key = { _id: 'student-events-v1' };
const expired = Object.assign(new Error('Resume point is no longer in the oplog'), { code: 286 });

function fixture(initial, next, beforeUpdate = () => {}) {
  let checkpoint = structuredClone(initial);
  const options = [];
  const writes = [];
  const checkpoints = {
    findOne: async () => structuredClone(checkpoint),
    updateOne: async (filter, update) => {
      writes.push({ filter, update });
      const matched = Object.entries(filter).every(([field, value]) =>
        JSON.stringify(checkpoint[field] ?? null) === JSON.stringify(value));
      if (!matched) return { matchedCount: 0 };
      Object.assign(checkpoint, update.$set);
      for (const field of Object.keys(update.$unset ?? {})) delete checkpoint[field];
      return { matchedCount: 1 };
    },
  };
  const db = {
    collection: () => checkpoints,
    admin: () => ({ command: async () => {
      beforeUpdate(checkpoint);
      return { operationTime: 'fresh-time' };
    } }),
    watch: (_, config) => {
      options.push(config);
      return {
        closed: false,
        tryNext() { return next(this, config); },
        async close() { this.closed = true; },
      };
    },
  };
  return { db, options, writes, checkpoint: () => checkpoint };
}

for (const savedToken of [{ _data: 'expired-token' }, undefined]) {
  test(`expired ${savedToken ? 'resume token' : 'start timestamp'} recovers and checkpoints the next delivered event`, async t => {
    t.mock.method(console, 'warn', () => {});
    const event = { _id: { _data: 'new-token' } };
    const state = fixture({ ...key, since: 'old-time', ...(savedToken && { token: savedToken }) }, (stream, config) => {
      if (config.resumeAfter || config.startAtOperationTime === 'old-time') throw expired;
      stream.closed = true;
      stream.resumeToken = event._id;
      return event;
    });
    const delivered = [];
    const deliver = item => delivered.push(item);
    await consumeStudentEvents(state.db, deliver);
    assert.deepEqual(state.checkpoint(), { ...key, since: 'fresh-time' });
    await consumeStudentEvents(state.db, deliver);
    assert.deepEqual(delivered, [event]);
    assert.deepEqual(state.checkpoint().token, event._id);
    assert.equal(state.options[1].startAtOperationTime, 'fresh-time');
  });
}

test('another worker’s newer start timestamp survives recovery of an older tokenless checkpoint', async () => {
  const state = fixture({ ...key, since: 'old-time' }, () => { throw expired; }, checkpoint => {
    checkpoint.since = 'another-worker-time';
  });
  await consumeStudentEvents(state.db);
  assert.deepEqual(state.checkpoint(), { ...key, since: 'another-worker-time' });
});

test('an error delivering an event preserves the checkpoint so it can be retried', async () => {
  const state = fixture({ ...key, since: 'old-time' }, () => ({ _id: { _data: 'next' } }));
  await assert.rejects(consumeStudentEvents(state.db, () => { throw expired; }), expired);
  assert.deepEqual(state.writes, []);
});
