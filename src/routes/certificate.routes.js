'use strict';
const { Router } = require('express');
const { verifyCertificate } = require('../controllers/certificate.controller');

const router = Router();

// GET /verify/:certificateId
router.get('/:certificateId', verifyCertificate);

module.exports = router;
