'use strict';
const { Schema, model } = require('mongoose');

const questionSchema = new Schema(
  {
    text: { type: String, required: true },
    options: [
      {
        label: { type: String, required: true, enum: ['A', 'B', 'C', 'D'] },
        text: { type: String, required: true },
      },
    ],
    correct_answer: { type: String, required: true, enum: ['A', 'B', 'C', 'D'] },
  },
  { timestamps: true }
);

module.exports = model('Question', questionSchema);
