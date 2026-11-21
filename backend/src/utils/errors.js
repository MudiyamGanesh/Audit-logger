/**
 * Standardized Application Error Classes
 * 
 * Provides structured, operational error types with HTTP status codes
 * and standardized machine-readable error codes.
 */

class AppError extends Error {
  /**
   * @param {string} message - Human-readable error description
   * @param {number} statusCode - HTTP status code
   * @param {string} code - Machine-readable error code (e.g., 'NOT_FOUND')
   * @param {Array<object>|object|null} [details=null] - Additional structured error details
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_SERVER_ERROR', details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Bad Request', details = null) {
    super(message, 400, 'BAD_REQUEST', details);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', details = null) {
    super(message, 401, 'UNAUTHORIZED', details);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'Access forbidden: insufficient permissions', details = null) {
    super(message, 403, 'FORBIDDEN', details);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details = null) {
    super(message, 404, 'NOT_FOUND', details);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict', details = null) {
    super(message, 409, 'CONFLICT', details);
  }
}

class ValidationError extends AppError {
  /**
   * @param {string} message - Summary message
   * @param {Array<{field: string, message: string}>} [errors=[]] - Field-level validation issues
   */
  constructor(message = 'Validation failed', errors = []) {
    super(message, 422, 'VALIDATION_ERROR', errors);
  }
}

class TooManyRequestsError extends AppError {
  /**
   * @param {string} message - Rate limit message
   * @param {number|null} [retryAfterSeconds=null] - Retry-After duration in seconds
   */
  constructor(message = 'Too many requests, please try again later', retryAfterSeconds = null) {
    super(message, 429, 'TOO_MANY_REQUESTS', retryAfterSeconds ? { retryAfter: retryAfterSeconds } : null);
  }
}

class InternalServerError extends AppError {
  constructor(message = 'Internal server error', details = null) {
    super(message, 500, 'INTERNAL_SERVER_ERROR', details);
  }
}

module.exports = {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  TooManyRequestsError,
  InternalServerError
};
