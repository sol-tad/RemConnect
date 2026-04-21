'use strict';
/**
 * Suite: Certificate Issuance — Atomicity
 *
 * Covers:
 *  1. Completing the final course triggers certificate creation
 *  2. Certificate document has a valid UUID certificate_id
 *  3. Candidate status is set to 'certified' after issuance
 *  4. Enrollment status is set to 'completed' after issuance
 *  5. An event log entry 'certificate_issued' is recorded
 *  6. Completing a course that is not the last does NOT issue a cert
 *  7. Completing an already-completed course → 409 (idempotency guard)
 *  8. Rollback: if cert creation fails, the course completion is deleted
 *     (lms.service manually rolls back on standalone Mongo)
 */

const { connectTestDB, clearDB, disconnectTestDB } = require('./helpers/db');
const {
  makeCandidate,
  makeTrackWithCourses,
  makeEnrollment,
} = require('./helpers/fixtures');

const lmsService         = require('../src/services/lms.service');
const certificateService = require('../src/services/certificate.service');
const Candidate          = require('../src/models/Candidate');
const Certificate        = require('../src/models/Certificate');
const CourseCompletion   = require('../src/models/CourseCompletion');
const Enrollment         = require('../src/models/Enrollment');
const EventLog           = require('../src/models/EventLog');

// ── Lifecycle ─────────────────────────────────────────────────────────────────

beforeAll(connectTestDB);
afterEach(clearDB);
afterAll(disconnectTestDB);

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Enroll a passed candidate in a track (bypasses service gate for brevity).
 */
async function setupEnrolledCandidate(courseCount = 3) {
  const candidate      = await makeCandidate({ status: 'in_training' });
  const { track, courses } = await makeTrackWithCourses(courseCount);
  const enrollment     = await makeEnrollment(candidate._id, track._id);
  return { candidate, track, courses, enrollment };
}

/**
 * Complete all courses except the last one.
 */
async function completeAllBut(last, { candidate, courses, enrollment }) {
  const toComplete = courses.slice(0, courses.length - last);
  for (const course of toComplete) {
    await lmsService.completeCourse(
      String(enrollment._id),
      String(course._id),
      String(candidate._id)
    );
  }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Certificate Issuance — Atomicity', () => {
  // ── 1. Final course completion triggers certificate ───────────────────────────
  test('1. completing the last course returns a certificate object', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(3);

    // Complete courses 1 & 2
    await completeAllBut(1, { candidate, courses, enrollment });

    // Complete the final course
    const result = await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[2]._id),
      String(candidate._id)
    );

    expect(result).toHaveProperty('certificate');
    expect(result.certificate).toHaveProperty('certificate_id');
    expect(result.certificate.certificate_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });

  // ── 2. Certificate document persisted to DB ───────────────────────────────────
  test('2. a Certificate document is saved to the database with a UUID', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(2);

    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );
    const result = await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[1]._id),
      String(candidate._id)
    );

    const cert = await Certificate.findOne({ candidate: candidate._id });
    expect(cert).not.toBeNull();
    expect(cert.certificate_id).toBe(result.certificate.certificate_id);
  });

  // ── 3. Candidate status → 'certified' ────────────────────────────────────────
  test('3. candidate status is set to "certified" after certificate issuance', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(2);

    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );
    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[1]._id),
      String(candidate._id)
    );

    const refreshed = await Candidate.findById(candidate._id);
    expect(refreshed.status).toBe('certified');
  });

  // ── 4. Enrollment status → 'completed' ───────────────────────────────────────
  test('4. enrollment status is set to "completed" after certificate issuance', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(2);

    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );
    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[1]._id),
      String(candidate._id)
    );

    const refreshed = await Enrollment.findById(enrollment._id);
    expect(refreshed.status).toBe('completed');
  });

  // ── 5. 'certificate_issued' event is logged ───────────────────────────────────
  test('5. a "certificate_issued" event is written to the event log', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(2);

    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );
    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[1]._id),
      String(candidate._id)
    );

    const logEntry = await EventLog.findOne({
      candidate: candidate._id,
      event_type: 'certificate_issued',
    });
    expect(logEntry).not.toBeNull();
    expect(logEntry.metadata).toHaveProperty('certificate_id');
  });

  // ── 6. Non-final course does NOT issue certificate ────────────────────────────
  test('6. completing a non-final course does NOT issue a certificate', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(3);

    const result = await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );

    expect(result).not.toHaveProperty('certificate');
    expect(result.progress.percent).toBeLessThan(100);

    const certCount = await Certificate.countDocuments({ candidate: candidate._id });
    expect(certCount).toBe(0);
  });

  // ── 7. Duplicate course completion → 409 ─────────────────────────────────────
  test('7. completing the same course twice → 409 conflict', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(3);

    // First completion — ok
    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );

    // Second completion — must 409
    await expect(
      lmsService.completeCourse(
        String(enrollment._id),
        String(courses[0]._id),
        String(candidate._id)
      )
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  // ── 8. Certificate issuance failure rolls back course completion ──────────────
  test('8. if issueCertificate throws, the course completion is deleted (rollback)', async () => {
    const { candidate, courses, enrollment } = await setupEnrolledCandidate(2);

    // Complete first course
    await lmsService.completeCourse(
      String(enrollment._id),
      String(courses[0]._id),
      String(candidate._id)
    );

    // Force issueCertificate to fail for this call
    jest
      .spyOn(certificateService, 'issueCertificate')
      .mockRejectedValueOnce(new Error('Simulated cert DB failure'));

    // Completing the last course should throw (cert failed)
    await expect(
      lmsService.completeCourse(
        String(enrollment._id),
        String(courses[1]._id),
        String(candidate._id)
      )
    ).rejects.toMatchObject({ statusCode: 500 });

    // The completion for course[1] must have been rolled back
    const leftover = await CourseCompletion.findOne({
      candidate: candidate._id,
      course: courses[1]._id,
    });
    expect(leftover).toBeNull();

    // No certificate should exist
    const cert = await Certificate.findOne({ candidate: candidate._id });
    expect(cert).toBeNull();

    jest.restoreAllMocks();
  });
});
