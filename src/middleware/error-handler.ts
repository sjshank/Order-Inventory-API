import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

// Middleware to handle requests to routes that do not exist.
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError(
      404,
      'Not Found',
      `The requested resource ${req.method} : ${req.path} could not be found.`,
    ),
  );
};

// Converts various types of errors into a consistent client-facing format.

const toClientError = (err: unknown) => {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  if (typeof err === 'object' && err !== null && 'type' in err) {
    if (err.type === 'entity.parse.failed') {
      return { status: 400, code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
    }
    if (err.type === 'entity.too.large') {
      return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
    }
  }
  // Never expose internal error messages to clients.
  return { status: 500, code: 'INTERNAL', message: 'Internal server error' };
};

// Middleware to handle errors and send a consistent response to the client.
// This middleware should be added after all other route handlers and middleware.
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const { code, message, status, details } = toClientError(err);
  if (status >= 500) {
    // Full stack trace stays in the server logs only.
    req.log.error({ err }, 'unhandled error');
  } else {
    req.log.warn({ code, status }, message);
  }
  res.status(status).json({ error: { code, message, details, requestId: req.id } });
};
