import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';
import { env } from '../../config/env.js';
import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';

const ALG = 'ES256';
const privateKey = await importPKCS8(env.JWT_PRIVATE_KEY, ALG);
const publicKey = await importSPKI(env.JWT_PUBLIC_KEY, ALG);

// Function to sign an access token for a given user using ES256 algorithm
// how it works:
// 1. Create a new JWT with the user's role as the payload.
// 2. Set the protected header with the algorithm and type.
// 3. Set the subject, issuer, audience, issued at, and expiration time.
// 4. Sign the JWT with the private key.
// how secure
// The ES256 algorithm uses elliptic curve cryptography, which provides strong security with smaller key sizes compared to RSA. The private key is used to sign the token, and the public key is used to verify it, ensuring that only the holder of the private key can generate valid tokens.
// SignJWT is used to create a new JSON Web Token (JWT) with the specified payload and header, and then sign it using the private key.
// does SignJWT create a token?
// Yes, the SignJWT instance is used to generate a signed JWT, which serves as the access token for the user.

export const signAccessToken = (user: { id: string; role: string }) => {
  return (
    new SignJWT({ role: user.role })
      // The protected header is required to specify the algorithm and type of the JWT, ensuring that the token can be correctly verified by the recipient.
      .setProtectedHeader({ alg: ALG, typ: 'JWT' })
      // The subject identifies the principal that is the subject of the JWT. In this case, it is set to the user's ID to uniquely identify the token's owner.
      .setSubject(user.id)
      // The issuer identifies the principal that issued the JWT. It is set to the configured issuer to ensure the token is recognized as valid by the application.
      .setIssuer(env.JWT_ISSUER)
      // The audience identifies the recipients that the JWT is intended for. It is set to the configured audience to ensure the token is used by the correct application.
      .setAudience(env.JWT_AUDIENCE)
      // Set the issued at time to the current time, indicating when the token was generated.
      .setIssuedAt()
      // Set the expiration time for the token, indicating how long it is valid.
      .setExpirationTime(`${String(env.JWT_EXPIRES_IN)}s`) // 900 seconds (15 minutes)
      // Sign the JWT with the private key to generate the final access token.
      .sign(privateKey)
  );
};

// Function to verify an access token using the ES256 algorithm
// how it works:
// 1. Verify the JWT using the public key and the specified algorithm.
// 2. Check the issuer and audience to ensure the token is valid for this application.
// 3. Return the payload if the token is valid, otherwise throw an error.
export const verifyAccessToken = async (token: string) => {
  try {
    // Verify the access token using the public key and the specified algorithm. This ensures that the token was signed by the trusted issuer and has not been tampered with.
    const { payload } = await jwtVerify(token, publicKey, {
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      algorithms: [ALG],
    });
    if (typeof payload.sub !== 'string') throw new Error('Token has no subject');
    return { userId: payload.sub, role: payload.role as 'customer' | 'admin' };
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (err) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid token');
  }
};

// Function to generate a secure random refresh token
// how it works:
// 1. Generate 32 random bytes using the Node.js crypto module.
// 2. Convert the random bytes to a base64url string to create the refresh token.
export const generateRefreshToken = () => randomBytes(32).toString('base64url');
// Function to hash a refresh token using SHA-256
// how it works:
// 1. Create a SHA-256 hash instance.
// 2. Update the hash with the refresh token.
// 3. Digest the hash to a hexadecimal string.
export const hashRefreshToken = (token: string) => createHash('sha256').update(token).digest('hex');
