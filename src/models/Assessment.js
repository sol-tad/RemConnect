'use strict';
const { Schema, model } = require('mongoose');

const assessmentSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    questions: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
    passing_score_percent: { type: Number, default: 70 },
    duration_minutes: { type: Number, default: 10 },
  },
  { timestamps: true }
);

module.exports = model('Assessment', assessmentSchema);
