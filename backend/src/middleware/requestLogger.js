/**
 * Request Correlation & Structured Access Logging Middleware
 * 
 * Codex F-05 / CommandCode SEC-P2A-006:
 * - Validates client-supplied X-Request-Id against a strict UUID/alphanumeric regex.
 *   Discards malformed or overly long client IDs and generates a fresh server UUID.
 * - Extracts client IP using Express req.ip (relying on configured trust proxy).
 */

const crypto = require('crypto');
const { logger } = require('../utils/logger');

// Strict format: standard UUID or 16-64 char alphanumeric with dashes/underscores
const REQUEST_ID_REGEX = /^[a-zA-Z0-9\-_]{16,64}$/;

function requestLogger() {
  return (req, res, next) => {
    // 1. Establish & Validate Request Correlation ID
    const incomingRequestId = req.headers['x-request-id'];
    let requestId;

    if (
      typeof incomingRequestId === 'string' &&
      REQUEST_ID_REGEX.test(incomingRequestId.trim())
    ) {
      requestId = incomingRequestId.trim();
    } else {
      requestId = crypto.randomUUID();
    }

    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);

    // 2. Extract reliable client metadata via trusted Express req.ip
    const startTime = process.hrtime();
    const clientIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'unknown';

    // 3. Hook into response finish event to record completion
    res.on('finish', () => {
      const [seconds, nanoseconds] = process.hrtime(startTime);
      const durationMs = ((seconds * 1e3) + (nanoseconds / 1e6)).toFixed(2);
      const statusCode = res.statusCode;

      const logPayload = {
        requestId,
        method: req.method,
        path: req.originalUrl || req.url,
        statusCode,
        durationMs: parseFloat(durationMs),
        clientIp,
        userAgent
      };

      if (statusCode >= 500) {
        logger.error(`HTTP ${req.method} ${req.originalUrl} ${statusCode} (${durationMs}ms)`, logPayload);
      } else if (statusCode >= 400) {
        logger.warn(`HTTP ${req.method} ${req.originalUrl} ${statusCode} (${durationMs}ms)`, logPayload);
      } else {
        logger.info(`HTTP ${req.method} ${req.originalUrl} ${statusCode} (${durationMs}ms)`, logPayload);
      }
    });

    next();
  };
}

module.exports = {
  requestLogger
};
