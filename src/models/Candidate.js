'use strict';
const { Schema, model } = require('mongoose');

const CANDIDATE_STATUSES = [
  'pending',
  'assessment_failed_cooldown',
  'assessment_passed',
  'in_training',
  'certified',
];

const candidateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: CANDIDATE_STATUSES, default: 'pending' },
    cooldown_until: { type: Date, default: null },
  },
  { timestamps: true }
);

candidateSchema.methods.isOnCooldown = function () {
  return this.cooldown_until && this.cooldown_until > new Date();
};

candidateSchema.methods.cooldownRemainingSeconds = function () {
  if (!this.isOnCooldown()) return 0;
  return Math.ceil((this.cooldown_until - new Date()) / 1000);
};

module.exports = model('Candidate', candidateSchema);
