/**
 * Rate Limiting Middleware
 * 
 * Protects endpoints against brute-force and Denial-of-Service attacks.
 * Emits standard RateLimit-* response headers and standard JSON error payloads.
 */

const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');
const { TooManyRequestsError } = require('../utils/errors');
const { logger } = require('../utils/logger');

/**
 * Creates a rate limiter instance with unified error formatting
 * @param {object} options 
 */
function createLimiter(options = {}) {
  const { enableInTest, ...rateLimitOptions } = options;
  const windowMs = rateLimitOptions.windowMs || env.RATE_LIMIT_WINDOW_MS;
  const max = rateLimitOptions.max || env.RATE_LIMIT_MAX;

  return rateLimit({
    windowMs,
    max,
    standardHeaders: true, // draft-6 RateLimit-* headers
    legacyHeaders: false,  // X-RateLimit-* disabled
    skip: (req) => {
      // Always skip during automated tests unless explicitly testing rate limits
      if (process.env.NODE_ENV === 'test' && !enableInTest) {
        return true;
      }
      return false;
    },
    handler: (req, res, next) => {
      const retryAfterSeconds = Math.ceil(windowMs / 1000);
      logger.warn(`Rate limit exceeded for IP: ${req.ip} on ${req.method} ${req.originalUrl}`);
      next(new TooManyRequestsError('Rate limit exceeded. Please try again later.', retryAfterSeconds));
    },
    ...rateLimitOptions
  });
}

// General API rate limiter (100 requests / 15 minutes by default)
const apiLimiter = createLimiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX
});

// Stricter rate limiter for sensitive authentication / invite endpoints (20 requests / 15 minutes)
const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20
});

module.exports = {
  createLimiter,
  apiLimiter,
  authLimiter
};
