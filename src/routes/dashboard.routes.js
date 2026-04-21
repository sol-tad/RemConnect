'use strict';
const { Router } = require('express');
const { getDashboard } = require('../controllers/dashboard.controller');

const router = Router();

// GET /api/v1/dashboard
router.get('/', getDashboard);

module.exports = router;
