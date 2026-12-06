import mongoose from 'mongoose';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    tier: { type: String, enum: ['free', 'pro'], default: 'free' },
  },
  { timestamps: true },
);
userSchema.methods.toPublic = function toPublic() {
  return { id: this.id, email: this.email, name: this.name, role: this.role, tier: this.tier, createdAt: this.createdAt };
};

const apiKeySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    prefix: { type: String, required: true },
    keyHash: { type: String, required: true, unique: true },
    lastUsedAt: Date,
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
apiKeySchema.methods.toPublic = function toPublic() {
  return { id: this.id, name: this.name, prefix: this.prefix, createdAt: this.createdAt, lastUsedAt: this.lastUsedAt, revokedAt: this.revokedAt };
};

const submissionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    modality: { type: String, enum: ['text', 'image', 'video'], required: true },
    source: { type: String, enum: ['text', 'upload', 'url'], required: true },
    client: { type: String, enum: ['web', 'extension', 'api'], default: 'api' },
    sha256: { type: String, required: true },
    filename: String,
    url: String,
    mime: String,
    size: Number,
    text: String,
    mediaKey: String,
    status: { type: String, enum: ['queued', 'processing', 'done', 'failed'], default: 'queued', index: true },
    cached: { type: Boolean, default: false },
    cachedFrom: { type: Schema.Types.ObjectId },
    result: { type: Schema.Types.Mixed },
    error: String,
    attempts: { type: Number, default: 0 },
    completedAt: Date,
    expiresAt: { type: Date, default: null }, // null = never expires (retentionHours 0)
  },
  { timestamps: true },
);
submissionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // retention; a null value is skipped by TTL
submissionSchema.index({ userId: 1, _id: -1 });
submissionSchema.index({ sha256: 1, status: 1, createdAt: -1 }); // dedup lookups

const settingsSchema = new Schema(
  {
    _id: { type: String, default: 'global' },
    retentionHours: Number,
    dedupHours: Number,
    rateLimits: { free: Number, pro: Number },
  },
  { timestamps: true },
);

const auditSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    target: String,
    ip: String,
    meta: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const ApiKey = mongoose.models.ApiKey || mongoose.model('ApiKey', apiKeySchema);
export const Submission = mongoose.models.Submission || mongoose.model('Submission', submissionSchema);
export const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
export const Audit = mongoose.models.Audit || mongoose.model('Audit', auditSchema);
