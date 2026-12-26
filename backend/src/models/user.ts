import { model, Schema } from 'mongoose';
import type { Id } from '../utils/ids.js';

export interface User {
  _id: Id;
  name: string;
  email: string;
  passwordHash: string;
  jobTitle: string;
  /** A small picture as a data URL, checked on upload. */
  avatar: string | null;
  platformRole: 'user' | 'super_admin';
  status: 'active' | 'suspended';
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<User>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true },
    jobTitle: { type: String, default: '', maxlength: 80 },
    avatar: { type: String, default: null },
    platformRole: { type: String, enum: ['user', 'super_admin'], default: 'user' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    emailVerifiedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ email: 1 }, { unique: true });
schema.index({ createdAt: -1 });

export const UserModel = model<User>('User', schema);
