import mongoose from 'mongoose';
import { deliverStudentEvent, watchedCollections } from './studentEvent.service.js';

const key = { _id: 'student-events-v1' };

async function currentClusterTime(db) {
  const hello = await db.admin().command({ hello: 1 });
  const timestamp = hello.operationTime ?? hello.$clusterTime?.clusterTime;
  if (!timestamp) throw new Error('MongoDB did not report a cluster time for student notifications.');
  return timestamp;
}

// Run one stream. The outer worker reconnects using the persisted position.
export async function consumeStudentEvents(db, deliver = deliverStudentEvent) {
  const checkpoints = db.collection('notificationWorkerCheckpoints');
  if (!await checkpoints.findOne(key)) {
    const since = await currentClusterTime(db);
    await checkpoints.updateOne(key, { $setOnInsert: { since } }, { upsert: true });
  }
  const { since, token: savedToken } = await checkpoints.findOne(key);
  let token = savedToken ?? null;
  const stream = db.watch(
    [{ $match: { 'ns.coll': { $in: watchedCollections }, operationType: { $in: ['insert', 'update'] } } }],
    { fullDocument: 'updateLookup', maxAwaitTimeMS: 10000,
      ...(token ? { resumeAfter: token } : { startAtOperationTime: since }) },
  );
  let lastSave = Date.now();
  try {
    while (!stream.closed) {
      let event;
      try {
        event = await stream.tryNext();
      } catch (error) {
        if (error.code !== 286 && error.codeName !== 'ChangeStreamHistoryLost') throw error;
        // Compare both fields so another worker's progress or recovery can't be overwritten.
        const restartAt = await currentClusterTime(db);
        const reset = await checkpoints.updateOne({ ...key, since, token },
          { $set: { since: restartAt }, $unset: { token: '' } });
        if (reset.matchedCount) {
          console.warn('Student notification stream history expired. Restarting at the current MongoDB time. Events in the gap are not backfilled.');
        }
        return;
      }
      if (event) await deliver(event);
      // Save a high-water mark during quiet periods too, before the oplog rolls over.
      if (!stream.resumeToken || (!event && Date.now() - lastSave < 60000)) continue;
      const saved = await checkpoints.updateOne({ ...key, since, token }, { $set: { token: stream.resumeToken } });
      if (!saved.matchedCount) return;
      token = stream.resumeToken;
      lastSave = Date.now();
    }
  } finally {
    await stream.close().catch(() => {});
  }
}

export async function runStudentEvents() {
  for (;;) {
    try {
      await consumeStudentEvents(mongoose.connection.db);
    } catch (error) {
      console.error('Student notification worker paused; retrying:', error.message);
    }
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
}
