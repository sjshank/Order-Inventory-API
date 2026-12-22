import { rateLimit } from 'express-rate-limit';
import { logger } from '../../lib/logger.js';
import { Router } from 'express';
import { AppError } from '../../errors/app-error.js';
import { authenticate, getAuthUser } from '../../middleware/authenticate.js';
import { verifyOrigin } from '../../middleware/verify-origin.js';
import {
  loginController,
  logoutController,
  REFRESH_COOKIE,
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
authRouter.post('/login', loginLimiter, async (req, res) => {
  await loginController(req, res);
});

// State-changing operation, so it uses POST rather than GET.
authRouter.post('/logout', verifyOrigin, async (req, res) => {
  if (!(req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE]) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh is expired or invalid');
  }
  await logoutController(req, res);
});

// Endpoint to refresh the access token using the refresh token stored in the HTTP-only cookie.
// when do we need to refresh the access token?
// We need to refresh the access token when it has expired or is about to expire.
// The client can call this endpoint to obtain a new access token using the refresh token stored in the HTTP-only cookie.
// Rotates the refresh token, so it uses POST rather than GET.
authRouter.post('/refresh', verifyOrigin, async (req, res) => {
  await refreshController(req, res);
});

authRouter.get('/me', authenticate, (req, res) => {
  const auth = getAuthUser(req); // Assuming getAuthUser is a function that retrieves the authenticated user from the request object.
  res.json({ user: auth });
});
