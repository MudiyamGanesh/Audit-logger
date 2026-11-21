/**
 * Structured Application Logger
 * 
 * Supports structured JSON logging for production and readable formatted output
 * for development/testing. Automatically sanitizes sensitive credentials/tokens.
 */

const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3
};

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'secret',
  'service_role',
  'service_role_key',
  'apikey',
  'api_key',
  'cookie',
  'set-cookie'
]);

/**
 * Deeply redacts sensitive keys from log metadata
 * @param {any} obj 
 * @param {number} depth 
 * @returns {any}
 */
function sanitize(obj, depth = 0) {
  if (depth > 5) return '[Max Depth Exceeded]';
  if (obj === null || obj === undefined) return obj;

  if (typeof obj === 'string') {
    // Redact bearer tokens in strings
    return obj.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]');
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitize(item, depth + 1));
  }

  if (typeof obj === 'object') {
    const sanitizedObj = {};
    for (const [key, value] of Object.entries(obj)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        sanitizedObj[key] = '[REDACTED]';
      } else {
        sanitizedObj[key] = sanitize(value, depth + 1);
      }
    }
    return sanitizedObj;
  }

  return obj;
}

class Logger {
  constructor() {
    this.level = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'error' : 'info');
    this.isProduction = process.env.NODE_ENV === 'production';
  }

  setLevel(level) {
    if (LOG_LEVELS[level] !== undefined) {
      this.level = level;
    }
  }

  shouldLog(level) {
    const currentWeight = LOG_LEVELS[this.level] ?? LOG_LEVELS.info;
    const targetWeight = LOG_LEVELS[level] ?? LOG_LEVELS.info;
    return targetWeight >= currentWeight;
  }

  formatOutput(level, message, meta = {}) {
    const timestamp = new Date().toISOString();
    const sanitizedMeta = sanitize(meta);

    if (this.isProduction) {
      return JSON.stringify({
        timestamp,
        level: level.toUpperCase(),
        message,
        ...sanitizedMeta
      });
    }

    const metaStr = Object.keys(sanitizedMeta).length > 0 
      ? ` | ${JSON.stringify(sanitizedMeta)}` 
      : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
  }

  debug(message, meta = {}) {
    if (this.shouldLog('debug')) {
      console.debug(this.formatOutput('debug', message, meta));
    }
  }

  info(message, meta = {}) {
    if (this.shouldLog('info')) {
      console.log(this.formatOutput('info', message, meta));
    }
  }

  warn(message, meta = {}) {
    if (this.shouldLog('warn')) {
      console.warn(this.formatOutput('warn', message, meta));
    }
  }

  error(message, meta = {}) {
    if (this.shouldLog('error')) {
      console.error(this.formatOutput('error', message, meta));
    }
  }
}

const logger = new Logger();

module.exports = {
  logger,
  sanitize
};
