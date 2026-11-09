import assert from 'node:assert/strict';
import mongoose from 'mongoose';

export const oid = () => new mongoose.Types.ObjectId();

// Paths that failed validation. validate() (not validateSync) so pre('validate') hooks run too;
// it is pure in-memory validation: no database is touched.
export async function invalidPaths(doc) {
  try {
    await doc.validate();
    return [];
  } catch (error) {
    return Object.keys(error.errors ?? {});
  }
}

export async function assertValid(doc) {
  assert.deepEqual(await invalidPaths(doc), [], 'expected the document to be valid');
}

export async function assertInvalid(doc, ...paths) {
  const failed = await invalidPaths(doc);
  for (const path of paths) assert.ok(failed.includes(path), `expected "${path}" to be invalid, got [${failed.join(', ')}]`);
}

// True when the model declares an index with exactly these keys (and optionally unique / partial).
export function findIndex(Model, keys, { unique = false } = {}) {
  return Model.schema.indexes().find(([spec, options]) =>
    JSON.stringify(spec) === JSON.stringify(keys) && Boolean(options?.unique) === unique);
}
