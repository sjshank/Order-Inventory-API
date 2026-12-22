import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { refreshTokens } from '../../db/schema.js';
import type { AuthRepository } from './types.js';

export const authRepository: AuthRepository = {
  // Finds a user by their email address in the database. Returns the user record if found, otherwise null.
  async findUserByEmail(email: string) {
    return db.query.users.findFirst({
      where: (users, { eq }) => eq(users.email, email),
    });
  },
  // Finds a user by their unique ID in the database. Returns the user record if found, otherwise null.
  async findUserById(id: string) {
    return db.query.users.findFirst({
      where: (users, { eq }) => eq(users.id, id),
    });
  },
  // Inserts a new refresh token into the database. The token object should include userId, familyId, hashed token, and expiration date.
  async insertRefreshToken(token) {
    await db.insert(refreshTokens).values(token);
  },
  // Finds a refresh token by its hashed value in the database. Returns the token record if found, otherwise null.
  async findRefreshTokenByHash(hash) {
    return db.query.refreshTokens.findFirst({
      where: (refreshTokens, { eq }) => eq(refreshTokens.token, hash),
    });
  },
  // Revokes all refresh tokens associated with the given family ID by setting their revokedAt timestamp.
  async revokeFamily(familyId) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  },
  // Claims a refresh token by setting its revokedAt timestamp if it hasn't been revoked yet. Returns true if the token was successfully claimed, false otherwise.
  async claimRefreshToken(id) {
    const rows = await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length === 1;
  },
};
