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
 * Security Rule (Codex F-02, CommandCode SEC-P2A-011):
 * - Enforces generic message and suppresses details for ALL 5xx errors in production,
 *   regardless of whether they are AppError subclasses, syntax errors, or DB exceptions.
 * - Explicitly handles 413 PayloadTooLargeError from body parsers.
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

  // 1. Detect Payload Too Large (body-parser limit violation)
  if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
    statusCode = 413;
    errorCode = 'PAYLOAD_TOO_LARGE';
    message = 'Request payload exceeds maximum allowed size';
  } else if (err.name === 'SyntaxError' && err.status === 400 && 'body' in err) {
    // 2. Malformed JSON payload
    statusCode = 400;
    errorCode = 'MALFORMED_JSON';
    message = 'Malformed JSON in request body';
  } else if (err instanceof AppError) {
    // 3. Operational AppErrors
    statusCode = err.statusCode;
    errorCode = err.code;
    message = err.message;
    details = err.details;
  } else {
    // 4. Non-operational or unknown unexpected errors
    logger.error(`Unhandled Exception on ${req.method} ${req.originalUrl}: ${err.message}`, {
      requestId,
      stack: err.stack
    });
  }

  const isProduction = process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production';

  // Codex F-02: For ANY 5xx response in production, enforce generic message and suppress details
  if (statusCode >= 500) {
    if (isProduction) {
      message = 'An unexpected internal server error occurred';
      details = null;
    } else {
      // In development / test, retain debugging information
      if (!details && err.stack) {
        details = { stack: err.stack };
      }
    }
  }

  // Log operational errors at warning level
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
