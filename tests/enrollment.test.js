'use strict';
/**
 * Suite: Enrollment Gate
 *
 * Covers:
 *  1. Candidate with status 'pending' → 403 (assessment not passed)
 *  2. Candidate with status 'assessment_failed_cooldown' → 403
 *  3. Candidate with status 'assessment_passed' → enrollment succeeds
 *  4. Already-enrolled candidate → 409 (duplicate)
 *  5. Successful enrollment transitions candidate status to 'in_training'
 *  6. Non-existent candidate → 404
 *  7. Non-existent track → 404
 */

const { connectTestDB, clearDB, disconnectTestDB } = require('./helpers/db');
const {
  makeCandidate,
  makeTrackWithCourses,
  makeEnrollment,
} = require('./helpers/fixtures');

const enrollmentService = require('../src/services/enrollment.service');
const Candidate         = require('../src/models/Candidate');
const mongoose          = require('mongoose');

// ── Lifecycle ─────────────────────────────────────────────────────────────────

beforeAll(connectTestDB);
afterEach(clearDB);
afterAll(disconnectTestDB);

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Enrollment Gate', () => {
  // ── 1. Pending candidate blocked ─────────────────────────────────────────────
  test('1. enroll → 403 when candidate status is "pending"', async () => {
    const candidate      = await makeCandidate({ status: 'pending' });
    const { track }      = await makeTrackWithCourses();

    await expect(
      enrollmentService.enrollCandidate(String(track._id), String(candidate._id))
    ).rejects.toMatchObject({
      statusCode: 403,
      message: expect.stringContaining('passed assessment'),
    });
  });

  // ── 2. Failed-cooldown candidate blocked ──────────────────────────────────────
  test('2. enroll → 403 when candidate status is "assessment_failed_cooldown"', async () => {
    const candidate = await makeCandidate({
      status: 'assessment_failed_cooldown',
      cooldown_until: new Date(Date.now() + 60_000),
    });
    const { track } = await makeTrackWithCourses();

    await expect(
      enrollmentService.enrollCandidate(String(track._id), String(candidate._id))
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  // ── 3. Passed candidate succeeds ──────────────────────────────────────────────
  test('3. enroll succeeds when candidate has passed the assessment', async () => {
    const candidate = await makeCandidate({ status: 'assessment_passed' });
    const { track } = await makeTrackWithCourses();

    const result = await enrollmentService.enrollCandidate(
      String(track._id),
      String(candidate._id)
    );

    expect(result).toHaveProperty('enrollment_id');
    expect(result.track).toBe(track.name);
    expect(result.status).toBe('in_training');
  });

  // ── 4. Duplicate enrollment blocked ───────────────────────────────────────────
  test('4. enroll → 409 when candidate is already enrolled in the track', async () => {
    const candidate = await makeCandidate({ status: 'assessment_passed' });
    const { track } = await makeTrackWithCourses();

    // First enrollment — succeeds
    await enrollmentService.enrollCandidate(String(track._id), String(candidate._id));

    // Candidate is now 'in_training', re-set to assessment_passed to bypass that gate
    // and hit the duplicate check instead
    await Candidate.findByIdAndUpdate(candidate._id, { status: 'assessment_passed' });

    // Second enrollment — must 409
    await expect(
      enrollmentService.enrollCandidate(String(track._id), String(candidate._id))
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  // ── 5. Enrollment transitions status ─────────────────────────────────────────
  test('5. successful enrollment sets candidate status to "in_training"', async () => {
    const candidate = await makeCandidate({ status: 'assessment_passed' });
    const { track } = await makeTrackWithCourses();

    await enrollmentService.enrollCandidate(String(track._id), String(candidate._id));

    const refreshed = await Candidate.findById(candidate._id);
    expect(refreshed.status).toBe('in_training');
  });

  // ── 6. Unknown candidate → 404 ────────────────────────────────────────────────
  test('6. enroll → 404 for a non-existent candidate', async () => {
    const { track } = await makeTrackWithCourses();
    const fakeId    = new mongoose.Types.ObjectId();

    await expect(
      enrollmentService.enrollCandidate(String(track._id), String(fakeId))
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  // ── 7. Unknown track → 404 ───────────────────────────────────────────────────
  test('7. enroll → 404 for a non-existent track', async () => {
    const candidate = await makeCandidate({ status: 'assessment_passed' });
    const fakeId    = new mongoose.Types.ObjectId();

    await expect(
      enrollmentService.enrollCandidate(String(fakeId), String(candidate._id))
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
