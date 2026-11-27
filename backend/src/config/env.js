/**
 * Centralized Environment Configuration & Validation
 * 
 * Validates and freezes runtime environment variables using Zod.
 * Exits with clear diagnostic errors if critical configurations are missing.
 */

const { z } = require('zod');
require('dotenv').config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1024).max(65535).default(5000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL').or(z.literal('')).default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  ML_SERVICE_URL: z
    .string()
    .transform((val) => {
      if (!val || val.trim() === '') return '';
      const trimmed = val.trim();
      if (!/^https?:\/\//i.test(trimmed)) {
        return `http://${trimmed}`;
      }
      return trimmed;
    })
    .pipe(z.string().url('ML_SERVICE_URL must be a valid URL').or(z.literal('')))
    .default(''),
  ML_SERVICE_SECRET: z.string().default(''),
  ML_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().max(120000).default(15000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000), // 15 mins
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  GROQ_API_KEY: z.string().default('')
}).superRefine((data, ctx) => {
  // In production, Supabase credentials are strictly required
  if (data.NODE_ENV === 'production') {
    if (!data.SUPABASE_URL || data.SUPABASE_URL.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_URL'],
        message: 'SUPABASE_URL is mandatory in production'
      });
    }
    if (!data.SUPABASE_ANON_KEY || data.SUPABASE_ANON_KEY.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_ANON_KEY'],
        message: 'SUPABASE_ANON_KEY is mandatory in production'
      });
    }
    if (!data.SUPABASE_SERVICE_ROLE_KEY || data.SUPABASE_SERVICE_ROLE_KEY.trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SUPABASE_SERVICE_ROLE_KEY'],
        message: 'SUPABASE_SERVICE_ROLE_KEY is mandatory in production'
      });
    }
    if (!data.ML_SERVICE_URL || data.ML_SERVICE_URL.trim() === '') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ML_SERVICE_URL'], message: 'ML_SERVICE_URL is mandatory in production' });
    }
    if (data.ML_SERVICE_SECRET.trim().length < 32) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ML_SERVICE_SECRET'], message: 'ML_SERVICE_SECRET must contain at least 32 characters in production' });
    }
    if (['development-internal-ml-secret-key-32chars', 'secret', 'changeme', 'password', 'admin', '12345678', 'default'].includes(data.ML_SERVICE_SECRET.trim().toLowerCase())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ML_SERVICE_SECRET'], message: 'ML_SERVICE_SECRET must not use a known insecure value' });
    }
  }
});

/**
 * Validates an environment object against the schema
 * @param {object} rawEnv 
 * @returns {z.infer<typeof envSchema>}
 */
function validateEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const errorDetails = result.error.issues.map(issue => ({
      field: issue.path.join('.'),
      message: issue.message
    }));

    const formattedMessage = errorDetails
      .map(err => `  - ${err.field}: ${err.message}`)
      .join('\n');

    const err = new Error(`Environment validation failed:\n${formattedMessage}`);
    err.details = errorDetails;
    throw err;
  }

  return Object.freeze(result.data);
}

// Cached singleton config
let config;
try {
  config = validateEnv(process.env);
} catch (error) {
  if (process.env.NODE_ENV === 'test') {
    config = Object.freeze({
      NODE_ENV: 'test',
      PORT: 5000,
      CORS_ORIGIN: 'http://localhost:3000',
      SUPABASE_URL: 'http://localhost:54321',
      SUPABASE_ANON_KEY: 'test-anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
      ML_SERVICE_URL: 'http://127.0.0.1:8000',
      ML_SERVICE_SECRET: 'test-only-internal-ml-secret-key-32chars',
      ML_SERVICE_TIMEOUT_MS: 15000,
      RATE_LIMIT_WINDOW_MS: 900000,
      RATE_LIMIT_MAX: 100,
      LOG_LEVEL: 'error'
    });
  } else {
    console.error('❌ Critical Startup Configuration Error:');
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = {
  env: config,
  validateEnv,
  envSchema
};
