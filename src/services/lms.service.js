'use strict';
const LearningTrack = require('../models/LearningTrack');
const Enrollment = require('../models/Enrollment');
const CourseCompletion = require('../models/CourseCompletion');
const Course = require('../models/Course');
const { createError } = require('../middleware/errorHandler');
const { logEvent } = require('./eventLog.service');
const certificateService = require('./certificate.service');

/**
 * Return a track with its courses sorted by sequence_order.
 */
async function getTrackWithCourses(trackId) {
  const track = await LearningTrack.findById(trackId)
    .populate({ path: 'courses', options: { sort: { sequence_order: 1 } } })
    .lean();

  if (!track) throw createError(404, 'Learning track not found');
  return track;
}

/**
 * Mark a course as completed for a candidate within an enrollment.
 * - Prevents duplicate completion
 * - Checks if all courses in the track are now done
 * - If done → triggers atomic certificate creation
 */
async function completeCourse(enrollmentId, courseId, candidateId) {
  const [enrollment, course] = await Promise.all([
    Enrollment.findById(enrollmentId).populate('track'),
    Course.findById(courseId),
  ]);

  if (!enrollment) throw createError(404, 'Enrollment not found');
  if (!course) throw createError(404, 'Course not found');

  // Ensure the enrollment belongs to the requesting candidate
  if (String(enrollment.candidate) !== String(candidateId)) {
    throw createError(403, 'This enrollment does not belong to the specified candidate');
  }

  // Ensure the course belongs to the enrolled track
  if (String(course.track) !== String(enrollment.track._id)) {
    throw createError(400, 'This course does not belong to the enrolled track');
  }

  // Duplicate completion guard (DB unique index is the last line of defense)
  const alreadyCompleted = await CourseCompletion.findOne({
    candidate: candidateId,
    course: courseId,
  });

  if (alreadyCompleted) {
    throw createError(409, 'Course has already been marked as completed');
  }

  const completion = await CourseCompletion.create({
    candidate: candidateId,
    enrollment: enrollmentId,
    course: courseId,
  });

  await logEvent(candidateId, 'course_completed', {
    course_id: courseId,
    course_title: course.title,
    enrollment_id: enrollmentId,
  });

  // Progress check
  const totalCourses = enrollment.track.courses.length;
  const completedCourses = await CourseCompletion.countDocuments({
    candidate: candidateId,
    enrollment: enrollmentId,
  });

  const progressPercent = Math.round((completedCourses / totalCourses) * 100);
  let certificate = null;

  // All courses done → issue certificate atomically
  if (completedCourses === totalCourses) {
    try {
      certificate = await certificateService.issueCertificate({
        candidateId,
        trackId: enrollment.track._id,
        enrollmentId,
        completionId: completion._id,
      });
    } catch (certError) {
      // Rollback this completion so the state is consistent
      await CourseCompletion.findByIdAndDelete(completion._id);
      throw createError(
        500,
        `Certificate creation failed, course completion rolled back: ${certError.message}`
      );
    }
  }

  return {
    course_title: course.title,
    completed_at: completion.completed_at,
    progress: { completed: completedCourses, total: totalCourses, percent: progressPercent },
    ...(certificate && { certificate }),
  };
}

module.exports = { getTrackWithCourses, completeCourse };
