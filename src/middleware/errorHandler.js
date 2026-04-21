'use strict';

/**
 * Global error handler middleware.
 * Catches all errors forwarded via next(err) and sends a structured JSON response.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  if (process.env.NODE_ENV !== 'production') {
    console.error(`[ERROR] ${req.method} ${req.path} →`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    ...(err.details && { details: err.details }),
  });
}

/**
 * Factory to create HTTP errors with a custom status code.
 * Usage: throw createError(403, 'Not allowed')
 */
function createError(statusCode, message, details = null) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (details) err.details = details;
  return err;
}

module.exports = { errorHandler, createError };
