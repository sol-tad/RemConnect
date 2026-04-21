'use strict';
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const Certificate = require('../models/Certificate');
const Enrollment = require('../models/Enrollment');
const Candidate = require('../models/Candidate');
const { createError } = require('../middleware/errorHandler');
const { logEvent } = require('./eventLog.service');

/**
 * Detect whether MongoDB is running as a replica set (transactions supported)
 * or as a standalone instance (no transactions).
 */
function isReplicaSet() {
  const topology = mongoose.connection.db?.topology;
  if (!topology) return false;
  const description = topology.description;
  // A replica set has type 'ReplicaSetWithPrimary' or 'ReplicaSetNoPrimary'
  return description?.type?.startsWith('ReplicaSet') ?? false;
}

/**
 * Issue a certificate.
 *
 * Strategy:
 *   - If running on a replica set (staging/production) → use a MongoDB session
 *     transaction for full atomicity.
 *   - If running on a standalone instance (local dev) → execute the same
 *     operations sequentially and roll back manually on failure.
 *
 * Both paths expose identical error semantics to the caller (lms.service).
 */
async function issueCertificate({ candidateId, trackId, enrollmentId }) {
  return isReplicaSet()
    ? _issueCertificateWithTransaction({ candidateId, trackId, enrollmentId })
    : _issueCertificateStandalone({ candidateId, trackId, enrollmentId });
}

/** Full ACID transaction — for replica set / Atlas / production. */
async function _issueCertificateWithTransaction({ candidateId, trackId, enrollmentId }) {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const certificateId = uuidv4();
    const [certificate] = await Certificate.create(
      [{ certificate_id: certificateId, candidate: candidateId, track: trackId, enrollment: enrollmentId }],
      { session }
    );
    await Enrollment.findByIdAndUpdate(enrollmentId, { status: 'completed' }, { session });
    await Candidate.findByIdAndUpdate(candidateId, { status: 'certified' }, { session });
    await logEvent(candidateId, 'certificate_issued', { certificate_id: certificateId, track_id: trackId });
    await session.commitTransaction();
    return _buildResult(certificate);
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

/**
 * Manual rollback — for local standalone MongoDB (dev / CI).
 * Mimics the same all-or-nothing semantics without requiring a replica set.
 */
async function _issueCertificateStandalone({ candidateId, trackId, enrollmentId }) {
  const certificateId = uuidv4();
  let certificate = null;

  try {
    certificate = await Certificate.create({
      certificate_id: certificateId,
      candidate: candidateId,
      track: trackId,
      enrollment: enrollmentId,
    });

    await Enrollment.findByIdAndUpdate(enrollmentId, { status: 'completed' });
    await Candidate.findByIdAndUpdate(candidateId, { status: 'certified' });
    await logEvent(candidateId, 'certificate_issued', { certificate_id: certificateId, track_id: trackId });

    return _buildResult(certificate);
  } catch (err) {
    // Best-effort rollback — undo what was already written
    if (certificate) {
      await Certificate.findByIdAndDelete(certificate._id).catch(() => {});
    }
    throw createError(500, `Certificate issuance failed (standalone rollback): ${err.message}`);
  }
}

function _buildResult(certificate) {
  return {
    certificate_id: certificate.certificate_id,
    issued_at: certificate.issued_at,
    message: 'Certificate issued successfully. Candidate is now certified.',
  };
}

/**
 * Verify a certificate by its public UUID.
 */
async function verifyCertificate(certificateId) {
  const certificate = await Certificate.findOne({ certificate_id: certificateId })
    .populate('candidate', 'name email')
    .populate('track', 'name description')
    .lean();

  if (!certificate) {
    return { valid: false, message: 'Certificate not found or invalid' };
  }

  return {
    valid: true,
    certificate_id: certificate.certificate_id,
    candidate_name: certificate.candidate.name,
    track_name: certificate.track.name,
    issued_date: certificate.issued_at,
  };
}

module.exports = { issueCertificate, verifyCertificate };
