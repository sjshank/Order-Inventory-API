import type { Request, Response } from 'express';
import { login, logout, refresh } from './auth.service.js';
import { env } from '../../config/env.js';
import { API_V1 } from '../../lib/api-version.js';
import z from 'zod';
import { AppError } from '../../errors/app-error.js';

export const REFRESH_COOKIE = 'refresh_token';
// Path for the refresh token cookie.
const REFRESH_PATH = `${API_V1}/auth`;
const REFRESH_MAX_AGE_MS = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000; // Convert refresh token TTL from days to milliseconds.

// .strict() rejects unknown fields, so extra properties in the body are not silently accepted.
export const loginBody = z
  .object({
    email: z
      .email()
      .max(255)
      .transform((val) => val.toLowerCase()),
    password: z.string().min(4).max(128),
  })
  .strict()
  .meta({ id: 'LoginRequest' });

// what happends if someone disables cookies in their browser? The refresh token cookie won't be set, and the user won't be able to refresh their session automatically.
// In such cases, the client application should handle the absence of the refresh token and prompt the user to log in again.
// The server cannot enforce this; it is the responsibility of the client to handle such scenarios.
// what we are doing here is setting the refresh token as an HTTP-only cookie to enhance security and prevent client-side scripts from accessing it.
const setRefreshTokenCookie = (res: Response, token: string) => {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    // why path is set: The path option specifies the URL path for which the cookie is valid. By setting it to REFRESH_PATH, we ensure that the refresh token cookie is only sent for requests under the /auth path, enhancing security and limiting exposure of the cookie.
    path: REFRESH_PATH,
    maxAge: REFRESH_MAX_AGE_MS,
    secure: true,
    sameSite: 'strict',
  });
};

const tokenResponse = (accessToken: string) => ({
  accessToken,
  tokenType: 'Bearer',
  expiresIn: env.JWT_EXPIRES_IN,
});

export const loginController = async (req: Request, res: Response) => {
  const parsedBody = loginBody.safeParse(req.body);
  if (!parsedBody.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid login request');
  }
  // error thrown by login function if authentication fails. Who will catch it?
  // In this setup, it will be caught by the global error handler middleware.
  const { accessToken, refreshToken } = await login(
    parsedBody.data.email,
    parsedBody.data.password,
  );
  // At this point, authentication was successful, and we have both access and refresh tokens.
  // We now set the refresh token as an HTTP-only cookie to enhance security and prevent client-side scripts from accessing it.
  setRefreshTokenCookie(res, refreshToken);
  // Finally, we send the access token in the response body so the client can use it for authenticated requests.
  // what is currently set as expiresIn for access token?
  // The current value of `expiresIn` for the access token is defined in the environment variable `JWT_EXPIRES_IN`.
  // This value determines how long the access token will be valid before it expires.
  res.json(tokenResponse(accessToken)); // what happens if someone gets hold of the access token? It will allow them to make authenticated requests until the token expires. This is why access tokens are typically short-lived and should be stored securely on the client side.
  // how can we mitigate the risk of access token theft?
  // One approach is to keep access tokens short-lived and refresh them using the refresh token stored in the HTTP-only cookie.
  // Additionally, the client should store access tokens securely in memory and avoid exposing them to potential XSS attacks.
  // Implementing proper token expiration and rotation strategies can further reduce the impact of a compromised access token.
};

export const refreshController = async (req: Request, res: Response) => {
  const raw: unknown = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  if (typeof raw !== 'string') {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh is expired or invalid');
  }
  // At this point, we have a valid refresh token. We use it to obtain a new access token and potentially a new refresh token.
  const { accessToken, refreshToken } = await refresh(raw);
  // We now have a new access token and refresh token. The refresh token is set in the HTTP-only cookie, and the access token is returned in the response body.
  setRefreshTokenCookie(res, refreshToken);
  // The access token is returned in the response body, allowing the client to continue making authenticated requests without requiring the user to log in again.
  res.json(tokenResponse(accessToken));
};

export const logoutController = async (req: Request, res: Response) => {
  const raw: unknown = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  if (!(req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE]) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh is expired or invalid');
  }
  if (typeof raw === 'string') {
    // Clear the refresh token cookie by setting it to an empty value and expiring it immediately
    await logout(raw);
    // After logging out, we clear the refresh token cookie to ensure it is no longer sent with requests.
    res.cookie(REFRESH_COOKIE, '', {
      path: REFRESH_PATH,
      maxAge: 0,
      secure: true,
      sameSite: 'strict', // The sameSite option helps mitigate CSRF attacks by ensuring the cookie is only sent for same-site requests.
      httpOnly: true, // The httpOnly option ensures that the cookie is not accessible via client-side JavaScript, mitigating the risk of XSS attacks.
    });
  }
  res.status(200).json({ message: 'Logged out successfully' });
};
