'use strict';
const { Router } = require('express');
const { getTrack, completeCourse } = require('../controllers/lms.controller');

// GET /tracks/:id
const trackRouter = Router();
trackRouter.get('/:id', getTrack);

// POST /enrollments/:id/courses/:courseId/complete
const enrollmentRouter = Router();
enrollmentRouter.post('/:id/courses/:courseId/complete', completeCourse);

module.exports = { trackRouter, enrollmentRouter };
