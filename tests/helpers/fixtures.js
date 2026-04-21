'use strict';
/**
 * Fixture factory — creates minimal, valid DB documents for tests.
 * All factories return the saved Mongoose document so tests can access ._id.
 */
const Assessment      = require('../../src/models/Assessment');
const AssessmentAttempt = require('../../src/models/AssessmentAttempt');
const Candidate       = require('../../src/models/Candidate');
const Course          = require('../../src/models/Course');
const CourseCompletion = require('../../src/models/CourseCompletion');
const Enrollment      = require('../../src/models/Enrollment');
const LearningTrack   = require('../../src/models/LearningTrack');
const Question        = require('../../src/models/Question');

// ── Questions ─────────────────────────────────────────────────────────────────

/**
 * Create one question where the correct answer is always 'A'.
 */
async function makeQuestion(overrides = {}) {
  return Question.create({
    text: 'What is 1 + 1?',
    options: [
      { label: 'A', text: '2' },
      { label: 'B', text: '3' },
      { label: 'C', text: '4' },
      { label: 'D', text: '5' },
    ],
    correct_answer: 'A',
    ...overrides,
  });
}

// ── Assessment ────────────────────────────────────────────────────────────────

/**
 * Create an assessment with `count` questions (all correct answer = 'A').
 * @param {number} count - number of questions (default 5)
 * @param {object} overrides - Assessment field overrides
 */
async function makeAssessment(count = 5, overrides = {}) {
  const questions = await Promise.all(
    Array.from({ length: count }, (_, i) =>
      makeQuestion({ text: `Question ${i + 1}` })
    )
  );
  return Assessment.create({
    title: 'Test Assessment',
    passing_score_percent: 70,
    duration_minutes: 10,
    questions: questions.map((q) => q._id),
    ...overrides,
  });
}

// ── Candidate ─────────────────────────────────────────────────────────────────

/**
 * Create a candidate with a unique email.
 */
async function makeCandidate(overrides = {}) {
  const suffix = Date.now() + Math.random().toString(36).slice(2, 6);
  return Candidate.create({
    name: 'Test Candidate',
    email: `candidate_${suffix}@test.com`,
    status: 'pending',
    ...overrides,
  });
}

// ── Learning Track ────────────────────────────────────────────────────────────

/**
 * Create a learning track with `courseCount` courses attached.
 * @param {number} courseCount - number of courses in the track (default 3)
 */
async function makeTrackWithCourses(courseCount = 3, overrides = {}) {
  const track = await LearningTrack.create({
    name: 'Test Track',
    description: 'A test track',
    ...overrides,
  });

  const courses = await Promise.all(
    Array.from({ length: courseCount }, (_, i) =>
      Course.create({
        title: `Course ${i + 1}`,
        track: track._id,
        sequence_order: i + 1,
      })
    )
  );

  // Attach courses to track
  track.courses = courses.map((c) => c._id);
  await track.save();

  return { track, courses };
}

// ── Enrollment ────────────────────────────────────────────────────────────────

/**
 * Directly create an enrollment (bypasses the service gate).
 */
async function makeEnrollment(candidateId, trackId, overrides = {}) {
  return Enrollment.create({
    candidate: candidateId,
    track: trackId,
    ...overrides,
  });
}

// ── Assessment Attempt ────────────────────────────────────────────────────────

/**
 * Create an active (unsubmitted) assessment attempt.
 */
async function makeActiveAttempt(candidateId, assessmentId, overrides = {}) {
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min
  return AssessmentAttempt.create({
    candidate: candidateId,
    assessment: assessmentId,
    started_at: new Date(),
    expires_at: expiresAt,
    ...overrides,
  });
}

/**
 * Build the "all correct" answers array for a given assessment document.
 * Pops questions and answers every with 'A' (the correct_answer set by makeQuestion).
 */
function buildCorrectAnswers(assessment) {
  return assessment.questions.map((qId) => ({
    question_id: String(qId),
    selected_option: 'A',
  }));
}

/**
 * Build all-wrong answers (all 'D').
 */
function buildWrongAnswers(assessment) {
  return assessment.questions.map((qId) => ({
    question_id: String(qId),
    selected_option: 'D',
  }));
}

module.exports = {
  makeQuestion,
  makeAssessment,
  makeCandidate,
  makeTrackWithCourses,
  makeEnrollment,
  makeActiveAttempt,
  buildCorrectAnswers,
  buildWrongAnswers,
};
