import { rateLimit } from 'express-rate-limit';
import { logger } from '../../lib/logger.js';
import { Router } from 'express';
import z from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { AppError } from '../../errors/app-error.js';
import { authenticate, getAuthUser } from '../../middleware/authenticate.js';
import { verifyOrigin } from '../../middleware/verify-origin.js';
import { API_V1 } from '../../lib/api-version.js';
import { errorContent, tokenResponseSchema } from '../../lib/openapi-common.js';
import {
  loginBody,
  loginController,
  logoutController,
  refreshController,
} from './auth.controller.js';

// Rate limiter for login requests to prevent brute-force attacks.
// how it works: it tracks the number of login attempts from each IP address within the specified window (15 minutes).
// If the number of attempts exceeds the limit (10), it blocks further attempts and returns the specified message.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10, // Limit each IP to 10 login requests per windowMs
  // Pass the error to the global error handler so the 429 response uses the same JSON envelope as other errors.
  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        'TOO_MANY_REQUESTS',
        'Too many login attempts from this IP, please try again after 15 minutes',
      ),
    );
  },
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  standardHeaders: 'draft-8',
  logger: logger,
});

export const authRouter = Router();

// Route for user login. Applies rate limiting to prevent brute-force attacks.
// Expects a JSON body with `email` and `password` fields. Returns an access token and sets a refresh token cookie.
// Handles the login request by validating the input, authenticating the user, and issuing tokens.
// If the login is successful, it sets the refresh token as an HTTP-only cookie and returns the access token in the response body.
// If the login fails due to validation errors or authentication issues, it returns an appropriate error response.
authRouter.post('/login', loginLimiter, loginController);

// State-changing operation, so it uses POST rather than GET.
authRouter.post('/logout', verifyOrigin, logoutController);

// Endpoint to refresh the access token using the refresh token stored in the HTTP-only cookie.
// when do we need to refresh the access token?
// We need to refresh the access token when it has expired or is about to expire.
// The client can call this endpoint to obtain a new access token using the refresh token stored in the HTTP-only cookie.
// Rotates the refresh token, so it uses POST rather than GET.
authRouter.post('/refresh', verifyOrigin, refreshController);

authRouter.get('/me', authenticate, (req, res) => {
  const auth = getAuthUser(req); // Assuming getAuthUser is a function that retrieves the authenticated user from the request object.
  res.json({ user: auth });
});

// OpenAPI registration for the routes above. Uses the same zod schemas that validate requests.
export const authOpenApiPaths: ZodOpenApiPathsObject = {
  [`${API_V1}/auth/login`]: {
    post: {
      tags: ['Auth'],
      summary: 'Log in and receive an access token (refresh token is set as a cookie)',
      requestBody: { content: { 'application/json': { schema: loginBody } } },
      responses: {
        '200': {
          description: 'Access token issued',
          content: { 'application/json': { schema: tokenResponseSchema } },
        },
        '400': { description: 'Invalid request body', content: errorContent },
        '401': { description: 'Invalid credentials', content: errorContent },
        '429': { description: 'Too many login attempts', content: errorContent },
      },
    },
  },
  [`${API_V1}/auth/refresh`]: {
    post: {
      tags: ['Auth'],
      summary: 'Rotate the refresh cookie and issue a new access token',
      responses: {
        '200': {
          description: 'New access token issued',
          content: { 'application/json': { schema: tokenResponseSchema } },
        },
        '401': { description: 'Refresh token missing, expired or reused', content: errorContent },
        '403': { description: 'Origin not allowed', content: errorContent },
      },
    },
  },
  [`${API_V1}/auth/logout`]: {
    post: {
      tags: ['Auth'],
      summary: 'Revoke the refresh token and clear its cookie',
      responses: {
        '200': {
          description: 'Logged out',
          content: { 'application/json': { schema: z.object({ message: z.string() }) } },
        },
        '401': { description: 'Refresh token missing', content: errorContent },
        '403': { description: 'Origin not allowed', content: errorContent },
      },
    },
  },
  [`${API_V1}/auth/me`]: {
    get: {
      tags: ['Auth'],
      summary: 'Get the authenticated user',
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Current user',
          content: {
            'application/json': {
              schema: z.object({
                user: z.object({ userId: z.uuid(), role: z.enum(['admin', 'customer']) }),
              }),
            },
          },
        },
        '401': { description: 'Missing or invalid access token', content: errorContent },
      },
    },
  },
};
