'use strict';
const Candidate = require('../models/Candidate');
const Assessment = require('../models/Assessment');
const LearningTrack = require('../models/LearningTrack');
const Enrollment = require('../models/Enrollment');
const CourseCompletion = require('../models/CourseCompletion');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Certificate = require('../models/Certificate');
const asyncHandler = require('../utils/asyncHandler');
// Register schemas so .populate() works
require('../models/Question');
require('../models/Course');

/**
 * GET /api/v1/dashboard
 * Single endpoint that returns everything the Ops Dashboard needs:
 *   - All candidates, enriched with latest attempt + enrollment progress
 *   - All assessments (for the start/submit buttons)
 *   - All tracks with ordered courses (for enrollment + course completion)
 */
const getDashboard = asyncHandler(async (req, res) => {
  const [candidates, assessments, tracks] = await Promise.all([
    Candidate.find({}).sort({ createdAt: 1 }).lean(),
    Assessment.find({}, 'title passing_score_percent duration_minutes').lean(),
    LearningTrack.find({})
      .populate({ path: 'courses', options: { sort: { sequence_order: 1 } } })
      .lean(),
  ]);

  // Enrich each candidate with attempt + enrollment data
  const enrichedCandidates = await Promise.all(
    candidates.map(async (candidate) => {
      const [latestAttempt, enrollment] = await Promise.all([
        AssessmentAttempt.findOne(
          { candidate: candidate._id, submitted_at: { $ne: null } },
          'score_percent passed submitted_at'
        )
          .sort({ submitted_at: -1 })
          .lean(),
        Enrollment.findOne({ candidate: candidate._id }, '_id track status enrolled_at').lean(),
      ]);

      let completedCount = 0;
      let completedCourseIds = [];
      if (enrollment) {
        const completions = await CourseCompletion.find(
          { candidate: candidate._id, enrollment: enrollment._id },
          'course'
        ).lean();
        completedCount = completions.length;
        completedCourseIds = completions.map((c) => String(c.course));
      }

      let certificateId = null;
      if (candidate.status === 'certified') {
        const cert = await Certificate.findOne({ candidate: candidate._id }, 'certificate_id').lean();
        certificateId = cert?.certificate_id ?? null;
      }

      return {
        ...candidate,
        latest_attempt: latestAttempt ?? null,
        enrollment: enrollment
          ? { ...enrollment, completed_courses: completedCount, completed_course_ids: completedCourseIds }
          : null,
        certificate_id: certificateId,
      };
    })
  );

  res.json({
    success: true,
    data: { candidates: enrichedCandidates, assessments, tracks },
  });
});

module.exports = { getDashboard };
