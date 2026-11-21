/**
 * Centralized Error Handling & Not Found Middleware
 * 
 * Standardizes API responses into:
 * {
 *   "success": false,
 *   "error": { "code": "...", "message": "...", "details": [...] },
 *   "requestId": "..."
 * }
 * 
 * Security Rule: Never leaks internal stack traces, SQL errors, or sensitive info in production.
 */

const { AppError, NotFoundError } = require('../utils/errors');
const { logger } = require('../utils/logger');
const { env } = require('../config/env');

/**
 * Handles 404 Route Not Found
 */
function notFoundHandler(req, res, next) {
  next(new NotFoundError(`Endpoint ${req.method} ${req.originalUrl} not found`));
}

/**
 * Global Centralized Error Handler
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const requestId = req.id || 'unknown';

  let statusCode = 500;
  let errorCode = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected internal server error occurred';
  let details = null;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    errorCode = err.code;
    message = err.message;
    details = err.details;
  } else if (err.name === 'SyntaxError' && err.status === 400 && 'body' in err) {
    // Malformed JSON payload
    statusCode = 400;
    errorCode = 'MALFORMED_JSON';
    message = 'Malformed JSON in request body';
  } else {
    // Non-operational or unknown unexpected errors
    logger.error(`Unhandled Exception on ${req.method} ${req.originalUrl}: ${err.message}`, {
      requestId,
      stack: err.stack
    });

    const isProduction = process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production';
    if (!isProduction) {
      message = err.message;
      details = { stack: err.stack };
    }
  }

  // Log operational errors at warning/info level
  if (statusCode < 500) {
    logger.warn(`Operational Error [${errorCode}] on ${req.method} ${req.originalUrl}: ${message}`, {
      requestId,
      statusCode,
      details
    });
  }

  const responsePayload = {
    success: false,
    error: {
      code: errorCode,
      message,
      ...(details ? { details } : {})
    },
    requestId
  };

  return res.status(statusCode).json(responsePayload);
}

module.exports = {
  notFoundHandler,
  errorHandler
};
