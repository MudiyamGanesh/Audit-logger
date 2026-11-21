/**
 * Request Correlation & Structured Access Logging Middleware
 * 
 * Generates or extracts X-Request-Id, attaches it to the request/response context,
 * and logs request start/completion with status, latency, IP, and User-Agent.
 */

const crypto = require('crypto');
const { logger } = require('../utils/logger');

function requestLogger() {
  return (req, res, next) => {
    // 1. Establish Request Correlation ID
    const incomingRequestId = req.headers['x-request-id'];
    const requestId = (typeof incomingRequestId === 'string' && incomingRequestId.trim().length > 0)
      ? incomingRequestId.trim()
      : crypto.randomUUID();

    req.id = requestId;
    res.setHeader('X-Request-Id', requestId);

    // 2. Extract reliable client metadata
    const startTime = process.hrtime();
    const clientIp = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket?.remoteAddress || '127.0.0.1';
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
