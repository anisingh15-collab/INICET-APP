import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

// Custom error class for API errors
export class ApiError extends Error {
  statusCode: number;
  isOperational: boolean;
  code?: string;
  details?: unknown;

  constructor(
    statusCode: number,
    message: string,
    options: {
      isOperational?: boolean;
      code?: string;
      details?: unknown;
    } = {}
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = options.isOperational ?? true;
    this.code = options.code;
    this.details = options.details;
    Error.captureStackTrace(this, this.constructor);
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

// Common error factory functions
export const BadRequestError = (message: string, details?: unknown) =>
  new ApiError(400, message, { code: 'BAD_REQUEST', details });

export const UnauthorizedError = (message = 'Unauthorized') =>
  new ApiError(401, message, { code: 'UNAUTHORIZED' });

export const ForbiddenError = (message = 'Forbidden') =>
  new ApiError(403, message, { code: 'FORBIDDEN' });

export const NotFoundError = (message = 'Resource not found') =>
  new ApiError(404, message, { code: 'NOT_FOUND' });

export const ConflictError = (message: string, details?: unknown) =>
  new ApiError(409, message, { code: 'CONFLICT', details });

export const ValidationError = (message: string, details?: unknown) =>
  new ApiError(422, message, { code: 'VALIDATION_ERROR', details });

export const RateLimitError = (message = 'Rate limit exceeded') =>
  new ApiError(429, message, { code: 'RATE_LIMIT_EXCEEDED' });

export const InternalError = (message = 'Internal server error') =>
  new ApiError(500, message, { code: 'INTERNAL_ERROR', isOperational: false });

export const ServiceUnavailableError = (message = 'Service temporarily unavailable') =>
  new ApiError(503, message, { code: 'SERVICE_UNAVAILABLE' });

// LLM specific errors
export const LLMError = (message: string, provider?: string) =>
  new ApiError(502, message, { code: 'LLM_ERROR', details: { provider } });

export const LLMTimeoutError = (provider?: string) =>
  new ApiError(504, 'LLM request timed out', { code: 'LLM_TIMEOUT', details: { provider } });

// Format Zod validation errors into a readable format
function formatZodErrors(error: ZodError): Record<string, string[]> {
  const formattedErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_root';
    if (!formattedErrors[path]) {
      formattedErrors[path] = [];
    }
    formattedErrors[path].push(issue.message);
  }

  return formattedErrors;
}

// Main error handler middleware
export function errorHandler(
  err: Error | ApiError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log the error with context
  const logContext = {
    message: err.message,
    path: req.path,
    method: req.method,
    userId: req.userId,
    userAgent: req.headers['user-agent'],
    timestamp: new Date().toISOString(),
  };

  // Log stack trace for non-operational errors
  if (err instanceof ApiError && !err.isOperational) {
    console.error('Non-operational error:', { ...logContext, stack: err.stack });
  } else if (!(err instanceof ApiError)) {
    console.error('Unexpected error:', { ...logContext, stack: err.stack });
  } else {
    console.warn('Operational error:', logContext);
  }

  // Handle ApiError
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
      ...(process.env.NODE_ENV === 'development' && err.details
        ? { details: err.details }
        : {}),
    });
    return;
  }

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    const formattedErrors = formatZodErrors(err);
    res.status(422).json({
      success: false,
      error: 'Validation error',
      code: 'VALIDATION_ERROR',
      details: formattedErrors,
    });
    return;
  }

  // Handle Firebase errors
  if (err.message?.includes('Firebase') || err.message?.includes('firestore')) {
    console.error('Firebase error:', { ...logContext, originalError: err.message });
    res.status(500).json({
      success: false,
      error: 'Database error. Please try again.',
      code: 'DATABASE_ERROR',
    });
    return;
  }

  // Handle JSON parsing errors
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      error: 'Invalid JSON in request body',
      code: 'INVALID_JSON',
    });
    return;
  }

  // Handle timeout errors
  if (err.name === 'TimeoutError' || err.message?.includes('timeout')) {
    res.status(504).json({
      success: false,
      error: 'Request timed out. Please try again.',
      code: 'TIMEOUT',
    });
    return;
  }

  // Handle unknown errors
  res.status(500).json({
    success: false,
    error:
      process.env.NODE_ENV === 'development'
        ? err.message
        : 'An unexpected error occurred. Please try again.',
    code: 'INTERNAL_ERROR',
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
}

// Async handler wrapper to catch async errors automatically
export function asyncHandler<T extends Request = Request>(
  fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: T, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Not found handler for undefined routes
export function notFoundHandler(req: Request, res: Response, next: NextFunction): void {
  next(NotFoundError(`Route ${req.method} ${req.path} not found`));
}

// Request timeout middleware
export function requestTimeout(timeoutMs = 30000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setTimeout(timeoutMs, () => {
      if (!res.headersSent) {
        res.status(504).json({
          success: false,
          error: 'Request timeout',
          code: 'TIMEOUT',
        });
      }
    });
    next();
  };
}

export default errorHandler;
