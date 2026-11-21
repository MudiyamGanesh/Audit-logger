const { logger, sanitize } = require('../../src/utils/logger');

describe('Utils: Structured Application Logger', () => {
  it('deeply sanitizes sensitive credentials from log objects', () => {
    const sensitiveData = {
      user: 'alice@example.com',
      password: 'SuperSecretPassword123!',
      nested: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiIsIn...',
        apikey: 'sbp_live_secret_key',
        safeProperty: 'normal_value'
      }
    };

    const sanitized = sanitize(sensitiveData);
    expect(sanitized.user).toBe('alice@example.com');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.nested.authorization).toBe('[REDACTED]');
    expect(sanitized.nested.apikey).toBe('[REDACTED]');
    expect(sanitized.nested.safeProperty).toBe('normal_value');
  });

  it('redacts Bearer tokens within plain strings', () => {
    const rawString = 'Failed auth header: Bearer abc123def456xyz';
    const sanitized = sanitize(rawString);
    expect(sanitized).toBe('Failed auth header: Bearer [REDACTED]');
  });

  it('respects log level filtering', () => {
    logger.setLevel('error');
    expect(logger.shouldLog('debug')).toBe(false);
    expect(logger.shouldLog('info')).toBe(false);
    expect(logger.shouldLog('warn')).toBe(false);
    expect(logger.shouldLog('error')).toBe(true);

    logger.setLevel('debug');
    expect(logger.shouldLog('debug')).toBe(true);
    expect(logger.shouldLog('info')).toBe(true);
  });
});
