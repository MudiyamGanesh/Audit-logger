const { validateEnv } = require('../../src/config/env');

describe('Config: Environment Validation', () => {
  const baseValidEnv = {
    NODE_ENV: 'development',
    PORT: '5000',
    CORS_ORIGIN: 'http://localhost:3000',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    RATE_LIMIT_WINDOW_MS: '900000',
    RATE_LIMIT_MAX: '100',
    LOG_LEVEL: 'info'
  };

  it('successfully validates complete and valid environment settings', () => {
    const config = validateEnv(baseValidEnv);
    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(5000);
    expect(typeof config.PORT).toBe('number');
    expect(config.CORS_ORIGIN).toBe('http://localhost:3000');
    expect(config.SUPABASE_URL).toBe('https://example.supabase.co');
    expect(config.RATE_LIMIT_MAX).toBe(100);
  });

  it('applies defaults when optional fields are omitted in development', () => {
    const minimalEnv = {
      NODE_ENV: 'development'
    };
    const config = validateEnv(minimalEnv);
    expect(config.PORT).toBe(5000);
    expect(config.CORS_ORIGIN).toBe('http://localhost:3000');
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.RATE_LIMIT_MAX).toBe(100);
  });

  it('rejects invalid PORT outside valid port range', () => {
    expect(() => {
      validateEnv({ ...baseValidEnv, PORT: '99999' });
    }).toThrow(/Environment validation failed/);
  });

  it('rejects invalid NODE_ENV value', () => {
    expect(() => {
      validateEnv({ ...baseValidEnv, NODE_ENV: 'staging' });
    }).toThrow(/Environment validation failed/);
  });

  it('enforces mandatory Supabase credentials when NODE_ENV is production', () => {
    const prodEnvMissingKeys = {
      NODE_ENV: 'production',
      PORT: '5000',
      CORS_ORIGIN: 'https://app.example.com',
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: ''
    };

    expect(() => {
      validateEnv(prodEnvMissingKeys);
    }).toThrow(/SUPABASE_URL is mandatory in production/);
  });

  it('requires a valid internal ML URL and strong non-default secret in production', () => {
    const validProd = {
      ...baseValidEnv,
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://app.example.com',
      ML_SERVICE_URL: 'https://ml.internal.example',
      ML_SERVICE_SECRET: 'r4ndom-long-internal-secret-material-2026'
    };
    expect(validateEnv(validProd).ML_SERVICE_URL).toBe('https://ml.internal.example');
    expect(() => validateEnv({ ...validProd, ML_SERVICE_SECRET: 'development-internal-ml-secret-key-32chars' })).toThrow(/known insecure value/);
    expect(() => validateEnv({ ...validProd, ML_SERVICE_SECRET: '' })).toThrow(/at least 32 characters/);
    expect(() => validateEnv({ ...validProd, ML_SERVICE_URL: '' })).toThrow(/ML_SERVICE_URL is mandatory/);
  });
});
