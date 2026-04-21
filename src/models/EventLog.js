'use strict';
const { Schema, model } = require('mongoose');

const EVENT_TYPES = [
  'assessment_started',
  'assessment_submitted',
  'cooldown_triggered',
  'enrollment_success',
  'enrollment_failed',
  'course_completed',
  'certificate_issued',
];

const eventLogSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true },
    event_type: { type: String, enum: EVENT_TYPES, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    created_at: { type: Date, default: Date.now },
  },
  { timestamps: false } // we manage created_at manually for precision
);

// Index for fast timeline queries per candidate
eventLogSchema.index({ candidate: 1, created_at: -1 });

module.exports = model('EventLog', eventLogSchema);
