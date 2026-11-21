/**
 * Generic Request Validation Middleware using Zod
 * 
 * Validates request body, query parameters, or route parameters against a schema.
 * Formats validation issues into structured { field, message } arrays.
 */

const { z } = require('zod');
const { ValidationError } = require('../utils/errors');

/**
 * Creates an Express validation middleware for body, query, or params
 * 
 * @param {object} schemas 
 * @param {z.ZodSchema} [schemas.body] - Schema for req.body
 * @param {z.ZodSchema} [schemas.query] - Schema for req.query
 * @param {z.ZodSchema} [schemas.params] - Schema for req.params
 */
function validate(schemas = {}) {
  return async (req, res, next) => {
    try {
      if (schemas.body) {
        req.body = await schemas.body.parseAsync(req.body);
      }
      if (schemas.query) {
        req.query = await schemas.query.parseAsync(req.query);
      }
      if (schemas.params) {
        req.params = await schemas.params.parseAsync(req.params);
      }
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const formattedErrors = error.issues.map(issue => ({
          field: issue.path.join('.') || 'root',
          message: issue.message
        }));
        return next(new ValidationError('Request validation failed', formattedErrors));
      }
      next(error);
    }
  };
}

module.exports = {
  validate
};
