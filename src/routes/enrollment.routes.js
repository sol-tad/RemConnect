'use strict';
const { Router } = require('express');
const { enroll } = require('../controllers/enrollment.controller');

const router = Router();

// POST /tracks/:id/enroll
router.post('/:id/enroll', enroll);

module.exports = router;
