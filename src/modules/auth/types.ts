export type UserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'customer';
};

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  familyId: string;
  token: string; // hashed token
  expiresAt: Date;
  revokedAt: Date | null;
};

export type NewRefreshToken = Omit<RefreshTokenRecord, 'id' | 'revokedAt'>;

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserRecord | undefined>;
  findUserById(id: string): Promise<UserRecord | undefined>;
  insertRefreshToken(token: NewRefreshToken): Promise<void>;
  findRefreshTokenByHash(hash: string): Promise<RefreshTokenRecord | undefined>;
  revokeFamily(familyId: string): Promise<void>;
  // Returns true only for the caller that wins the claim. Prevents token reuse under concurrency.
  claimRefreshToken(id: string): Promise<boolean>;
}
