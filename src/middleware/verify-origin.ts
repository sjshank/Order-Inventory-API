import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

// CSRF defence for endpoints that rely on cookies (refresh and logout).
// Browsers send an Origin header on cross-site POST requests, so an origin outside CORS_ORIGIN is rejected.
// Requests with no Origin header come from non-browser clients, which cannot be attacked through a victim's browser, so they pass the origin check.
// Requiring application/json stops HTML forms from reaching these routes, since forms can send cross-site POSTs without a CORS preflight.
// Origins are normalized so a configured value with a trailing slash or path still matches. The literal "null" origin is never in the set, so it is rejected.
const allowedOrigins = new Set(env.CORS_ORIGIN.map((origin) => new URL(origin).origin));

export const verifyOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (origin !== undefined && !allowedOrigins.has(origin)) {
    next(new AppError(403, 'FORBIDDEN_ORIGIN', 'Request origin is not allowed'));
    return;
  }
  if (!req.is('application/json')) {
    next(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json'));
    return;
  }
  next();
};
