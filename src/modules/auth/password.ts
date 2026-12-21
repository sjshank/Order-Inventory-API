import { hash, verify } from '@node-rs/argon2';

// HASH_OPTIONS defines the configuration for Argon2 hashing, including memory cost, time cost, and parallelism.
const HASH_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// what is hashPassword
// hashPassword takes a plain text password and returns its hashed version using Argon2 with the specified HASH_OPTIONS.
export const hashPassword = async (password: string) => {
  return await hash(password, { ...HASH_OPTIONS });
};

// Dummy hash used for timing attacks prevention. This ensures that the time taken to verify a password is consistent, even if the user does not exist.
// used when email does not exist in the database to prevent timing attacks. It is compared against the provided password hash to ensure consistent verification time.
const DUMMY_HASH = await hash('dummy-password-for-timing', HASH_OPTIONS);

// verifyPassword checks if the provided plain text password matches the hashed password.
// If the hashed password is null, it uses the DUMMY_HASH to prevent timing attacks.
export const verifyPassword = (password: string, storedHashedPassword: string | null) => {
  return verify(storedHashedPassword ?? DUMMY_HASH, password);
};
