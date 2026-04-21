'use strict';
const Candidate = require('../models/Candidate');
const LearningTrack = require('../models/LearningTrack');
const Enrollment = require('../models/Enrollment');
const { createError } = require('../middleware/errorHandler');
const { logEvent } = require('./eventLog.service');

/**
 * Enroll a candidate in a track.
 * Gate: candidate must have status 'assessment_passed'.
 */
async function enrollCandidate(trackId, candidateId) {
  const [candidate, track] = await Promise.all([
    Candidate.findById(candidateId),
    LearningTrack.findById(trackId),
  ]);

  if (!candidate) throw createError(404, 'Candidate not found');
  if (!track) throw createError(404, 'Learning track not found');

  // Duplicate enrollment guard — check first to return a clear 409 before any gate logic
  const existingEnrollment = await Enrollment.findOne({ candidate: candidateId, track: trackId });
  if (existingEnrollment) {
    throw createError(409, 'Candidate is already enrolled in this track');
  }

  // Assessment gate
  if (candidate.status !== 'assessment_passed') {
    await logEvent(candidateId, 'enrollment_failed', {
      reason: 'assessment_not_passed',
      current_status: candidate.status,
    });
    throw createError(
      403,
      `Enrollment requires a passed assessment. Current status: "${candidate.status}". ` +
        'Please pass the assessment before enrolling.'
    );
  }

  const enrollment = await Enrollment.create({ candidate: candidateId, track: trackId });

  candidate.status = 'in_training';
  await candidate.save();

  await logEvent(candidateId, 'enrollment_success', {
    enrollment_id: enrollment._id,
    track_id: trackId,
    track_name: track.name,
  });

  return {
    enrollment_id: enrollment._id,
    track: track.name,
    candidate: candidate.name,
    status: candidate.status,
    enrolled_at: enrollment.enrolled_at,
  };
}

module.exports = { enrollCandidate };
