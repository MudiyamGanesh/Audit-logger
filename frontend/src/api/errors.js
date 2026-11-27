/**
 * Standardized Application API Error Class
 */
export class ApiError extends Error {
  constructor(status, code, message, details = null, requestId = null) {
    super(message || 'An API error occurred');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'API_ERROR';
    this.details = details;
    this.requestId = requestId;
  }
}
