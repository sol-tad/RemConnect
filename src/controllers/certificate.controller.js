'use strict';
const certificateService = require('../services/certificate.service');
const asyncHandler = require('../utils/asyncHandler');

const verifyCertificate = asyncHandler(async (req, res) => {
  const { certificateId } = req.params;
  const result = await certificateService.verifyCertificate(certificateId);

  const statusCode = result.valid ? 200 : 404;
  res.status(statusCode).json({ success: result.valid, data: result });
});

module.exports = { verifyCertificate };
