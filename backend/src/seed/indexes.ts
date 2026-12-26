import mongoose from 'mongoose';
import '../models/index.js';

/** Creates missing indexes. Mongoose does not wait for them by itself, and uniqueness depends on them. */
export async function ensureIndexes() {
  for (const model of Object.values(mongoose.models)) await model.createIndexes();
}
