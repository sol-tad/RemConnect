'use strict';
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const Candidate = require('../models/Candidate');
// Must be required so Mongoose registers the schema before .populate('questions') runs
require('../models/Question');
const { createError } = require('../middleware/errorHandler');
const { logEvent } = require('./eventLog.service');

const COOLDOWN_DURATION_MS = 60 * 1000; // 1 minute

/**
 * Start a new assessment attempt for a candidate.
 * Rejects if: cooldown is active, or an unsubmitted/unexpired attempt already exists.
 */
async function startAttempt(assessmentId, candidateId) {
  const [assessment, candidate] = await Promise.all([
    Assessment.findById(assessmentId).populate('questions'),
    Candidate.findById(candidateId),
  ]);

  if (!assessment) throw createError(404, 'Assessment not found');
  if (!candidate) throw createError(404, 'Candidate not found');

  // Cooldown check
  if (candidate.isOnCooldown()) {
    throw createError(429, 'Assessment cooldown is active', {
      cooldown_until: candidate.cooldown_until,
      retry_after_seconds: candidate.cooldownRemainingSeconds(),
    });
  }

  // Resume an existing active (unsubmitted, unexpired) attempt instead of blocking.
  // This prevents users from getting permanently stuck if they refresh or navigate away.
  const existingAttempt = await AssessmentAttempt.findOne({
    candidate: candidateId,
    assessment: assessmentId,
    submitted_at: null,
    expires_at: { $gt: new Date() },
  });

  if (existingAttempt) {
    // Return the same attempt so the UI can render the MCQ form again
    const populatedAssessment = await Assessment.findById(assessmentId).populate('questions');
    const safeQuestions = populatedAssessment.questions.map((q) => ({
      _id: q._id,
      text: q.text,
      options: q.options,
    }));
    return {
      attempt_id: existingAttempt._id,
      expires_at: existingAttempt.expires_at,
      questions: safeQuestions,
      resumed: true,
    };
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + assessment.duration_minutes * 60 * 1000);

  const attempt = await AssessmentAttempt.create({
    candidate: candidateId,
    assessment: assessmentId,
    started_at: now,
    expires_at: expiresAt,
  });

  await logEvent(candidateId, 'assessment_started', {
    attempt_id: attempt._id,
    assessment_id: assessmentId,
    expires_at: expiresAt,
  });

  // Return questions without revealing correct answers
  const safeQuestions = assessment.questions.map((q) => ({
    _id: q._id,
    text: q.text,
    options: q.options,
  }));

  return { attempt_id: attempt._id, expires_at: expiresAt, questions: safeQuestions };
}

/**
 * Submit answers for an existing attempt:
 * - Validates the attempt state
 * - Scores the submission
 * - Updates candidate status accordingly
 * - Logs audit events
 */
async function submitAttempt(assessmentId, candidateId, answers) {
  const candidate = await Candidate.findById(candidateId);
  if (!candidate) throw createError(404, 'Candidate not found');

  if (candidate.isOnCooldown()) {
    throw createError(429, 'Assessment cooldown is active', {
      cooldown_until: candidate.cooldown_until,
      retry_after_seconds: candidate.cooldownRemainingSeconds(),
    });
  }

  const attempt = await AssessmentAttempt.findOne({
    candidate: candidateId,
    assessment: assessmentId,
    submitted_at: null,
  }).populate({
    path: 'assessment',
    populate: { path: 'questions' },
  });

  if (!attempt) throw createError(404, 'No active attempt found for this candidate');
  if (attempt.isExpired()) throw createError(422, 'Attempt has expired. Please start a new attempt.');

  const { questions, passing_score_percent } = attempt.assessment;

  // Grade the submission
  let correctCount = 0;
  const gradedAnswers = questions.map((question) => {
    const submitted = answers.find((a) => String(a.question_id) === String(question._id));
    const selectedOption = submitted ? submitted.selected_option : null;
    const isCorrect = selectedOption === question.correct_answer;
    if (isCorrect) correctCount++;
    return { question: question._id, selected_option: selectedOption };
  });

  const scorePercent = Math.round((correctCount / questions.length) * 100);
  const passed = scorePercent >= passing_score_percent;

  // Persist graded attempt
  attempt.answers = gradedAnswers;
  attempt.score_percent = scorePercent;
  attempt.passed = passed;
  attempt.submitted_at = new Date();
  await attempt.save();

  // Update candidate status
  if (passed) {
    candidate.status = 'assessment_passed';
    candidate.cooldown_until = null;
  } else {
    candidate.status = 'assessment_failed_cooldown';
    candidate.cooldown_until = new Date(Date.now() + COOLDOWN_DURATION_MS);
  }
  await candidate.save();

  // Audit log
  await logEvent(candidateId, 'assessment_submitted', {
    attempt_id: attempt._id,
    score_percent: scorePercent,
    passed,
  });

  if (!passed) {
    await logEvent(candidateId, 'cooldown_triggered', {
      cooldown_until: candidate.cooldown_until,
    });
  }

  return {
    score_percent: scorePercent,
    passed,
    correct_answers: correctCount,
    total_questions: questions.length,
    ...(passed
      ? { message: 'Congratulations! You passed the assessment.' }
      : {
          message: 'You did not pass. Please wait for the cooldown to expire before retrying.',
          cooldown_until: candidate.cooldown_until,
        }),
  };
}

/**
 * Return the assessment status summary for a candidate.
 */
async function getAssessmentStatus(candidateId) {
  const candidate = await Candidate.findById(candidateId).lean();
  if (!candidate) throw createError(404, 'Candidate not found');

  const lastAttempt = await AssessmentAttempt.findOne({ candidate: candidateId })
    .sort({ created_at: -1 })
    .lean();

  return {
    candidate_id: candidate._id,
    name: candidate.name,
    status: candidate.status,
    on_cooldown: !!(candidate.cooldown_until && candidate.cooldown_until > new Date()),
    cooldown_until: candidate.cooldown_until || null,
    last_attempt: lastAttempt
      ? {
          attempt_id: lastAttempt._id,
          score_percent: lastAttempt.score_percent,
          passed: lastAttempt.passed,
          submitted_at: lastAttempt.submitted_at,
        }
      : null,
  };
}

module.exports = { startAttempt, submitAttempt, getAssessmentStatus };
