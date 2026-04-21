'use strict';
const { Schema, model } = require('mongoose');

const enrollmentSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true },
    track: { type: Schema.Types.ObjectId, ref: 'LearningTrack', required: true },
    enrolled_at: { type: Date, default: Date.now },
    status: { type: String, enum: ['active', 'completed'], default: 'active' },
  },
  { timestamps: true }
);

// Prevent a candidate from enrolling in the same track twice
enrollmentSchema.index({ candidate: 1, track: 1 }, { unique: true });

module.exports = model('Enrollment', enrollmentSchema);
