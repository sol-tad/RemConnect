'use strict';
const { getTimeline } = require('../services/eventLog.service');
const asyncHandler = require('../utils/asyncHandler');

const getCandidateTimeline = asyncHandler(async (req, res) => {
  const { id: candidateId } = req.params;
  const events = await getTimeline(candidateId);
  res.status(200).json({ success: true, count: events.length, data: events });
});

module.exports = { getCandidateTimeline };
