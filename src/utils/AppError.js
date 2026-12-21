export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', errors = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const badRequest = (message, errors, code = 'BAD_REQUEST') =>
  new AppError(message, 400, code, errors);

export const unauthorized = (message = 'Authentication required.', code = 'UNAUTHORIZED') =>
  new AppError(message, 401, code);

export const forbidden = (message = 'You do not have permission to perform this action.', code = 'FORBIDDEN') =>
  new AppError(message, 403, code);

export const notFound = (message = 'Resource not found.', code = 'NOT_FOUND') =>
  new AppError(message, 404, code);

export const conflict = (message = 'Resource conflict.', code = 'CONFLICT') =>
  new AppError(message, 409, code);

export const tooManyRequests = (message = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') =>
  new AppError(message, 429, code);
