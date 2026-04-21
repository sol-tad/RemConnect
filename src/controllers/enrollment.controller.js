'use strict';
const enrollmentService = require('../services/enrollment.service');
const asyncHandler = require('../utils/asyncHandler');

const enroll = asyncHandler(async (req, res) => {
  const { id: trackId } = req.params;
  const { candidate_id } = req.body;

  if (!candidate_id) {
    return res.status(400).json({ success: false, error: 'candidate_id is required in the request body' });
  }

  const result = await enrollmentService.enrollCandidate(trackId, candidate_id);
  res.status(201).json({ success: true, data: result });
});

module.exports = { enroll };
