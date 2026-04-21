'use strict';
/**
 * Suite: Cooldown Enforcement
 *
 * Covers:
 *  1. A candidate on cooldown cannot START a new attempt (429)
 *  2. A candidate on cooldown cannot SUBMIT an attempt (429)
 *  3. A candidate whose cooldown has EXPIRED can start normally
 *  4. A failed submission correctly sets cooldown_until on the candidate
 *  5. A passed submission clears cooldown_until
 */

const { connectTestDB, clearDB, disconnectTestDB } = require('./helpers/db');
const {
  makeCandidate,
  makeAssessment,
  makeActiveAttempt,
  buildCorrectAnswers,
  buildWrongAnswers,
} = require('./helpers/fixtures');

const assessmentService = require('../src/services/assessment.service');
const Candidate         = require('../src/models/Candidate');

// ── Lifecycle ─────────────────────────────────────────────────────────────────

beforeAll(connectTestDB);
afterEach(clearDB);
afterAll(disconnectTestDB);

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Put a candidate on an active cooldown (1 hour from now). */
async function putOnCooldown(candidate) {
  candidate.status = 'assessment_failed_cooldown';
  candidate.cooldown_until = new Date(Date.now() + 60 * 60 * 1000); // 1 hr
  await candidate.save();
  return candidate;
}

/** Put a candidate with an already-expired cooldown (1 minute ago). */
async function putOnExpiredCooldown(candidate) {
  candidate.status = 'assessment_failed_cooldown';
  candidate.cooldown_until = new Date(Date.now() - 60 * 1000); // 1 min ago
  await candidate.save();
  return candidate;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Cooldown Enforcement', () => {
  // ── 1. Block start while on cooldown ────────────────────────────────────────
  test('1. startAttempt → 429 when candidate is on active cooldown', async () => {
    const candidate  = await makeCandidate();
    const assessment = await makeAssessment();
    await putOnCooldown(candidate);

    await expect(
      assessmentService.startAttempt(
        String(assessment._id),
        String(candidate._id)
      )
    ).rejects.toMatchObject({
      statusCode: 429,
      message: expect.stringContaining('cooldown'),
    });
  });

  // ── 2. Block submit while on cooldown ───────────────────────────────────────
  test('2. submitAttempt → 429 when candidate is on active cooldown', async () => {
    const candidate  = await makeCandidate();
    const assessment = await makeAssessment();
    await putOnCooldown(candidate);

    // Create a raw attempt that bypasses the service start guard
    await makeActiveAttempt(String(candidate._id), String(assessment._id));

    await expect(
      assessmentService.submitAttempt(
        String(assessment._id),
        String(candidate._id),
        []
      )
    ).rejects.toMatchObject({
      statusCode: 429,
    });
  });

  // ── 3. Expired cooldown allows a fresh start ─────────────────────────────────
  test('3. startAttempt succeeds after cooldown expires', async () => {
    const candidate  = await makeCandidate();
    const assessment = await makeAssessment();
    await putOnExpiredCooldown(candidate);

    const result = await assessmentService.startAttempt(
      String(assessment._id),
      String(candidate._id)
    );

    expect(result).toHaveProperty('attempt_id');
    expect(result.questions).toHaveLength(assessment.questions.length);
  });

  // ── 4. Failed submission sets cooldown_until ─────────────────────────────────
  test('4. submitAttempt (fail) sets cooldown_until in the future', async () => {
    const candidate  = await makeCandidate();
    const assessment = await makeAssessment(5); // 5 questions, all correct = 'A'

    await makeActiveAttempt(String(candidate._id), String(assessment._id));

    const wrongAnswers = buildWrongAnswers(assessment);
    const result = await assessmentService.submitAttempt(
      String(assessment._id),
      String(candidate._id),
      wrongAnswers
    );

    expect(result.passed).toBe(false);
    expect(result.score_percent).toBeLessThan(70);

    // Verify DB state
    const refreshed = await Candidate.findById(candidate._id);
    expect(refreshed.status).toBe('assessment_failed_cooldown');
    expect(refreshed.cooldown_until).toBeInstanceOf(Date);
    expect(refreshed.cooldown_until.getTime()).toBeGreaterThan(Date.now());
    expect(refreshed.isOnCooldown()).toBe(true);
  });

  // ── 5. Passed submission clears cooldown_until ───────────────────────────────
  test('5. submitAttempt (pass) clears cooldown_until and sets status assessment_passed', async () => {
    // Start from a previously-failed state (has a cooldown that has now expired)
    const candidate = await makeCandidate({
      status: 'assessment_failed_cooldown',
      cooldown_until: new Date(Date.now() - 1000), // expired 1s ago
    });
    const assessment = await makeAssessment(5);

    await makeActiveAttempt(String(candidate._id), String(assessment._id));

    const correctAnswers = buildCorrectAnswers(assessment);
    const result = await assessmentService.submitAttempt(
      String(assessment._id),
      String(candidate._id),
      correctAnswers
    );

    expect(result.passed).toBe(true);
    expect(result.score_percent).toBe(100);

    // Verify DB state
    const refreshed = await Candidate.findById(candidate._id);
    expect(refreshed.status).toBe('assessment_passed');
    expect(refreshed.cooldown_until).toBeNull();
    expect(refreshed.isOnCooldown()).toBeFalsy();
  });

  // ── 6. cooldownRemainingSeconds helper returns a positive number ──────────────
  test('6. cooldownRemainingSeconds returns > 0 while on cooldown', async () => {
    const candidate = await makeCandidate({
      status: 'assessment_failed_cooldown',
      cooldown_until: new Date(Date.now() + 30_000), // 30 s
    });
    expect(candidate.isOnCooldown()).toBe(true);
    expect(candidate.cooldownRemainingSeconds()).toBeGreaterThan(0);
    expect(candidate.cooldownRemainingSeconds()).toBeLessThanOrEqual(30);
  });
});
