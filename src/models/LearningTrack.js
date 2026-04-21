'use strict';
const { Schema, model } = require('mongoose');

const learningTrackSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    assessment: { type: Schema.Types.ObjectId, ref: 'Assessment' },
    courses: [{ type: Schema.Types.ObjectId, ref: 'Course' }],
  },
  { timestamps: true }
);

module.exports = model('LearningTrack', learningTrackSchema);
