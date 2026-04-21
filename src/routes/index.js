'use strict';
const { Router } = require('express');
const assessmentRoutes = require('./assessment.routes');
const candidateRoutes = require('./candidate.routes');
const enrollmentRoutes = require('./enrollment.routes');
const { trackRouter, enrollmentRouter } = require('./lms.routes');
const certificateRoutes = require('./certificate.routes');
const dashboardRoutes = require('./dashboard.routes');

const router = Router();

router.use('/dashboard', dashboardRoutes);    // GET  /dashboard — ops dashboard aggregate
router.use('/assessments', assessmentRoutes);
router.use('/candidates', candidateRoutes);
router.use('/tracks', enrollmentRoutes);      // POST /tracks/:id/enroll
router.use('/tracks', trackRouter);           // GET  /tracks/:id
router.use('/enrollments', enrollmentRouter); // POST /enrollments/:id/courses/:courseId/complete
router.use('/verify', certificateRoutes);

// Health check
router.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

module.exports = router;
