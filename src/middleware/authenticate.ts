import type { RequestHandler, Request } from 'express';
import { AppError } from '../errors/app-error.js';
import { verifyAccessToken } from '../modules/auth/token.js';

export type AuthUser = { userId: string; role: 'admin' | 'customer' };

// This file defines the AuthUser type and extends the Express Request interface to include an optional user property of type AuthUser.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

// Middleware to authenticate requests using a Bearer token and attach the authenticated user to the request object.
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authorization header missing or invalid'));
    return;
  }
  try {
    req.auth = await verifyAccessToken(header.slice('Bearer '.length));
    next();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (_err) {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid access token'));
  }
};

export const getAuthUser = (req: Request): AuthUser => {
  if (!req.auth) throw new AppError(401, 'UNAUTHORIZED', 'User not authenticated');
  return req.auth;
};

export const requireRole =
  (...roles: AuthUser['role'][]): RequestHandler =>
  (req, _res, next) => {
    const auth = req.auth;
    if (!auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!roles.includes(auth.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
      return;
    }
    next();
  };
