'use strict';
const { Router } = require('express');
const { getAssessmentStatus } = require('../controllers/assessment.controller');
const { getCandidateTimeline } = require('../controllers/candidate.controller');

const router = Router();

// GET /candidates/:id/assessment-status
router.get('/:id/assessment-status', getAssessmentStatus);

// GET /candidates/:id/timeline
router.get('/:id/timeline', getCandidateTimeline);

module.exports = router;
