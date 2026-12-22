import { env } from '../../config/env.js';
import { AppError } from '../../errors/app-error.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './token.js';
import { verifyPassword } from './password.js';
import { randomUUID } from 'node:crypto';
import { authRepository as authDrizzleRepo } from './auth.repository.js';
import type { AuthRepository } from './model.js';

// Time-to-live for refresh tokens in milliseconds.
const REFRESH_TTL_MS = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000; // Convert TTL from days to milliseconds.

// Error helpers for authentication-related errors.
const invalidLogin = () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid login credentials');
// Error helper for invalid refresh token.
const invalidRefreshToken = () =>
  new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session is invalid or expired');

// why did we defined createAuthService with a default authRepository?
// This allows us to inject a different implementation of AuthRepository for testing or other purposes, while defaulting to the Drizzle ORM implementation.
export const createAuthService = (authRepository: AuthRepository = authDrizzleRepo) => {
  // Issues a new session for the given user, role, and family ID. Generates a refresh token, stores it in the database, and returns both access and refresh tokens.
  const issueSession = async (userId: string, role: 'customer' | 'admin', familyId: string) => {
    const refreshToken = generateRefreshToken();
    // Insert the new refresh token into the database with its expiration date.
    // refreshTokens is the table where refresh tokens are stored.
    await authRepository.insertRefreshToken({
      userId,
      familyId,
      // store only the hashed version of the refresh token in the database
      token: hashRefreshToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });
    // Return the access token and the plain refresh token to the client.
    return { accessToken: await signAccessToken({ id: userId, role }), refreshToken };
  };

  // Handles user login by verifying email and password, and issuing a new session with a fresh family ID.
  const login = async (email: string, password: string) => {
    // Find the user by email in the database.
    const user = await authRepository.findUserByEmail(email);

    // Always run the password check, even when the user does not exist (verifyPassword falls back to DUMMY_HASH).
    // This keeps response time the same for unknown and known emails, so timing cannot reveal registered accounts.
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? null);
    if (!user || !passwordOk) {
      throw invalidLogin();
    }
    // why not user.familyId? Because we want to generate a new family ID for this session.
    // issueSession generates a new session for the user with a fresh family ID and returns the access and refresh tokens.
    // everytime user login, fresh access & refresh tokens, family ID are generated.
    return issueSession(user.id, user.role, randomUUID());
  };

  // explain this function: The `refresh` function handles the process of refreshing an access token using a valid refresh token.
  // It verifies the refresh token, checks for expiration and revocation, claims the token atomically to prevent reuse,
  // and issues a new session with the same family ID if everything is valid.
  const refresh = async (rawToken: string) => {
    // Find the refresh token in the database by its hashed value.
    const hashedToken = hashRefreshToken(rawToken);
    const tokenRecord = await authRepository.findRefreshTokenByHash(hashedToken);
    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      throw invalidRefreshToken();
    }
    // If the token has been revoked, revoke all tokens in the same family and throw an error.
    // Check if the token has been revoked.
    if (tokenRecord.revokedAt) {
      await authRepository.revokeFamily(tokenRecord.familyId);
      throw invalidRefreshToken();
    }

    // Attempt to claim the token by setting its revokedAt timestamp.
    // This ensures that concurrent requests cannot reuse the same token.
    const claimed = await authRepository.claimRefreshToken(tokenRecord.id);
    // If no rows were updated, it means the token was already claimed by another request.
    if (!claimed) {
      await authRepository.revokeFamily(tokenRecord.familyId);
      throw invalidRefreshToken();
    }

    // At this point, the token has been successfully claimed and revoked, so we can safely issue a new session.
    const user = await authRepository.findUserById(tokenRecord.userId);

    if (!user) {
      throw invalidRefreshToken();
    }
    // Issue a new session for the user with the same family ID.
    return issueSession(user.id, user.role, tokenRecord.familyId);
  };

  // It first finds the refresh token in the database and then calls `revokeFamily` with the token's family ID if it exists.
  // This effectively logs out the user from all sessions associated with that family of tokens.
  // Why it is not removing access tokens: The logout function only revokes refresh tokens by family ID.
  // Access tokens are typically short-lived and are not stored server-side, so they cannot be explicitly revoked.
  // They will naturally expire after their validity period.
  const logout = async (rawToken: string) => {
    // Find the refresh token in the database that matches the hashed value of the provided raw token.
    const row = await authRepository.findRefreshTokenByHash(rawToken);

    if (row) {
      // Revoke all refresh tokens in the same family as the found token.
      await authRepository.revokeFamily(row.familyId);
    }
  };
  return { login, refresh, logout };
};

// why this approach?
// We are immediately creating an instance of the auth service and exporting its methods.
// This allows other parts of the application to use the auth service without needing to call createAuthService themselves.
// It also ensures that the default authRepository (authDrizzleRepo) is used unless explicitly overridden.
// what's wrong with previous approach ?
// The previous approach would require every module that wants to use the auth service to call createAuthService explicitly.
// This could lead to multiple instances of the auth service being created and potentially inconsistent usage of the authRepository.
// By exporting a single instance, we ensure a consistent and centralized usage of the auth service throughout the application.
export const { login, refresh, logout } = createAuthService();
