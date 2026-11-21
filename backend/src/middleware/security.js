/**
 * Security Middleware
 * 
 * Provides Helmet HTTP security headers and an explicit, restrictive CORS allowlist.
 * Never allows permissive wildcards (*) in production or when credentials are enabled.
 */

const helmet = require('helmet');
const cors = require('cors');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');
const { ForbiddenError } = require('../utils/errors');

/**
 * Configures Helmet with secure, modern HTTP headers
 */
function helmetSecurity() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'https:', 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
        upgradeInsecureRequests: []
      }
    },
    crossOriginEmbedderPolicy: false, // Allows cross-origin asset embedding if required
    crossOriginResourcePolicy: { policy: 'same-site' },
    dnsPrefetchControl: { allow: false },
    frameguard: { action: 'deny' },
    hidePoweredBy: true,
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    },
    noSniff: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xssFilter: true
  });
}

/**
 * Builds explicit CORS options based on validated environment configuration
 */
function corsHandler() {
  const rawOrigins = env.CORS_ORIGIN || '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0);

  return cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g., curl, mobile apps, server-to-server) in development or test
      if (!origin) {
        if (env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        // In production, reject empty origins for web browsers
        return callback(new ForbiddenError('Missing Origin header'));
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      logger.warn(`CORS blocked request from unauthorized origin: ${origin}`);
      return callback(new ForbiddenError(`Origin '${origin}' not permitted by CORS policy`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
    credentials: true,
    maxAge: 86400 // 24 hours preflight cache
  });
}

module.exports = {
  helmetSecurity,
  corsHandler
};
