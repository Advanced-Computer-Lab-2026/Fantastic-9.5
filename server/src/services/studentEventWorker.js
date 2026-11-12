import mongoose from 'mongoose';
import { deliverStudentEvent, watchedCollections } from './studentEvent.service.js';

// Start at deployment, then resume after the last fully delivered event across restarts.
export async function runStudentEvents() {
  const db = mongoose.connection.db;
  const checkpoints = db.collection('notificationWorkerCheckpoints');
  const key = { _id: 'student-events-v1' };
  for (;;) {
    let stream;
    try {
      const hello = await db.admin().command({ hello: 1 });
      await checkpoints.updateOne(key, { $setOnInsert: { since: hello.operationTime ?? hello.$clusterTime.clusterTime } }, { upsert: true });
      const checkpoint = await checkpoints.findOne(key);
      stream = db.watch([{ $match: { 'ns.coll': { $in: watchedCollections }, operationType: { $in: ['insert','update'] } } }],
        { fullDocument: 'updateLookup', maxAwaitTimeMS: 10000, ...(checkpoint.token ? { resumeAfter: checkpoint.token } : { startAtOperationTime: checkpoint.since }) });
      let lastSave = Date.now();
      let token = checkpoint.token ?? null;
      while (!stream.closed) {
        const event = await stream.tryNext();
        if (event) await deliverStudentEvent(event);
        // Save a high-water mark during quiet periods too, before the oplog rolls over.
        if (!stream.resumeToken || (!event && Date.now() - lastSave < 60000)) continue;
        const saved = await checkpoints.updateOne({ ...key, token }, { $set: { token: stream.resumeToken } });
        if (!saved.matchedCount) break; // Another server advanced the checkpoint; rejoin at its position.
        token = stream.resumeToken;
        lastSave = Date.now();
      }
    } catch (error) {
      console.error('Student notification worker paused; retrying:', error.message);
    } finally { await stream?.close().catch(() => {}); }
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
}
