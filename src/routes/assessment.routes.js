'use strict';
const { Router } = require('express');
const { startAttempt, submitAttempt } = require('../controllers/assessment.controller');

const router = Router();

// POST /assessments/:id/start
router.post('/:id/start', startAttempt);

// POST /assessments/:id/submit
router.post('/:id/submit', submitAttempt);

module.exports = router;
