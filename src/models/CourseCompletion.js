'use strict';
const { Schema, model } = require('mongoose');

const courseCompletionSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true },
    enrollment: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    completed_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Core business rule: a candidate can only complete a course once
courseCompletionSchema.index({ candidate: 1, course: 1 }, { unique: true });

module.exports = model('CourseCompletion', courseCompletionSchema);
