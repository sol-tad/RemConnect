'use strict';
const lmsService = require('../services/lms.service');
const asyncHandler = require('../utils/asyncHandler');

const getTrack = asyncHandler(async (req, res) => {
  const { id: trackId } = req.params;
  const track = await lmsService.getTrackWithCourses(trackId);
  res.status(200).json({ success: true, data: track });
});

const completeCourse = asyncHandler(async (req, res) => {
  const { id: enrollmentId, courseId } = req.params;
  const { candidate_id } = req.body;

  if (!candidate_id) {
    return res.status(400).json({ success: false, error: 'candidate_id is required in the request body' });
  }

  const result = await lmsService.completeCourse(enrollmentId, courseId, candidate_id);
  res.status(200).json({ success: true, data: result });
});

module.exports = { getTrack, completeCourse };
