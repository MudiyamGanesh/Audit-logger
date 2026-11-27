const {
  AppError,
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  ValidationError,
  TooManyRequestsError,
  InternalServerError
} = require('../../src/utils/errors');

describe('Utils: Standardized Application Errors', () => {
  it('instantiates BadRequestError with status 400 and BAD_REQUEST code', () => {
    const err = new BadRequestError('Invalid input parameter');
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('BAD_REQUEST');
    expect(err.message).toBe('Invalid input parameter');
    expect(err.isOperational).toBe(true);
  });

  it('instantiates UnauthorizedError with status 401', () => {
    const err = new UnauthorizedError();
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
  });

  it('instantiates ForbiddenError with status 403', () => {
    const err = new ForbiddenError('Role AUDITOR cannot mutate documents');
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
    expect(err.message).toBe('Role AUDITOR cannot mutate documents');
  });

  it('instantiates NotFoundError with status 404', () => {
    const err = new NotFoundError('Document #42 not found');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });

  it('instantiates ConflictError with status 409', () => {
    const err = new ConflictError('Email already registered');
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('CONFLICT');
  });

  it('instantiates ValidationError with status 422 and structured details', () => {
    const details = [{ field: 'title', message: 'Title is required' }];
    const err = new ValidationError('Form validation failed', details);
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details).toEqual(details);
  });

  it('instantiates TooManyRequestsError with status 429 and retryAfter', () => {
    const err = new TooManyRequestsError('Rate limit exceeded', 60);
    expect(err.statusCode).toBe(429);
    expect(err.code).toBe('TOO_MANY_REQUESTS');
    expect(err.details).toEqual({ retryAfter: 60 });
  });

  it('instantiates InternalServerError with status 500', () => {
    const err = new InternalServerError();
    expect(err.statusCode).toBe(500);
    expect(err.code).toBe('INTERNAL_SERVER_ERROR');
  });
});
