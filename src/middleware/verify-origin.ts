import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

// CSRF defence for endpoints that rely on cookies (refresh and logout).
// Browsers send an Origin header on cross-site POST requests, so an origin outside CORS_ORIGIN is rejected.
// Requests with no Origin header come from non-browser clients, which cannot be attacked through a victim's browser, so they pass through.
export const verifyOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (origin === undefined || env.CORS_ORIGIN.includes(origin)) {
    next();
    return;
  }
  next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not allowed'));
};
