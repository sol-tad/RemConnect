'use strict';
const { Schema, model } = require('mongoose');

const courseSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    track: { type: Schema.Types.ObjectId, ref: 'LearningTrack', required: true },
    sequence_order: { type: Number, required: true },
  },
  { timestamps: true }
);

// Ensure courses are uniquely ordered within a track
courseSchema.index({ track: 1, sequence_order: 1 }, { unique: true });

module.exports = model('Course', courseSchema);
