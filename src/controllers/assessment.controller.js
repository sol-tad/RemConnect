'use strict';
const assessmentService = require('../services/assessment.service');
const asyncHandler = require('../utils/asyncHandler');

const startAttempt = asyncHandler(async (req, res) => {
  const { id: assessmentId } = req.params;
  const { candidate_id } = req.body;

  if (!candidate_id) {
    return res.status(400).json({ success: false, error: 'candidate_id is required in the request body' });
  }

  const result = await assessmentService.startAttempt(assessmentId, candidate_id);
  res.status(201).json({ success: true, data: result });
});

const submitAttempt = asyncHandler(async (req, res) => {
  const { id: assessmentId } = req.params;
  const { candidate_id, answers } = req.body;

  if (!candidate_id) {
    return res.status(400).json({ success: false, error: 'candidate_id is required in the request body' });
  }
  if (!Array.isArray(answers) || answers.length === 0) {
    return res.status(400).json({ success: false, error: 'answers must be a non-empty array' });
  }

  const result = await assessmentService.submitAttempt(assessmentId, candidate_id, answers);
  res.status(200).json({ success: true, data: result });
});

const getAssessmentStatus = asyncHandler(async (req, res) => {
  const { id: candidateId } = req.params;
  const result = await assessmentService.getAssessmentStatus(candidateId);
  res.status(200).json({ success: true, data: result });
});

module.exports = { startAttempt, submitAttempt, getAssessmentStatus };
