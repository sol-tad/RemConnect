'use strict';
const { Schema, model } = require('mongoose');

const certificateSchema = new Schema(
  {
    certificate_id: { type: String, required: true, unique: true },
    candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true },
    track: { type: Schema.Types.ObjectId, ref: 'LearningTrack', required: true },
    enrollment: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true },
    issued_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = model('Certificate', certificateSchema);
