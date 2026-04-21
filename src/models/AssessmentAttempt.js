'use strict';
const { Schema, model } = require('mongoose');

const answerSchema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    selected_option: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
  },
  { _id: false }
);

const assessmentAttemptSchema = new Schema(
  {
    candidate: { type: Schema.Types.ObjectId, ref: 'Candidate', required: true },
    assessment: { type: Schema.Types.ObjectId, ref: 'Assessment', required: true },
    answers: [answerSchema],
    score_percent: { type: Number, default: null },
    passed: { type: Boolean, default: null },
    started_at: { type: Date, required: true },
    expires_at: { type: Date, required: true },
    submitted_at: { type: Date, default: null },
  },
  { timestamps: true }
);

assessmentAttemptSchema.methods.isExpired = function () {
  return new Date() > this.expires_at;
};

assessmentAttemptSchema.methods.isSubmitted = function () {
  return this.submitted_at !== null;
};

module.exports = model('AssessmentAttempt', assessmentAttemptSchema);
