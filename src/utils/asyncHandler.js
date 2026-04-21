'use strict';

/**
 * Wraps an async route handler and forwards any thrown errors to next().
 * Eliminates repetitive try/catch blocks in controllers.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
