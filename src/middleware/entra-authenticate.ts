import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors/app-error.js';
import { env } from '../config/env.js';
import { verifyEntraToken } from '../modules/entra/entra-token.js';
import type { EntraPrincipal } from '../modules/entra/entra-token.js';
import { loadEntraIdentity } from '../modules/entra/entra-identity.service.js';
import type { EntraIdentityScope } from '../modules/entra/entra-identity.service.js';
import { createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';

let remoteKeys: ReturnType<typeof createRemoteJWKSet> | undefined;
// Only mounted when ENTRA_AUTH_ENABLED is true, so a missing value is a configuration error, not a client error.
const requireEntraValue = <T>(value: T | undefined, name: string): T => {
  if (value === undefined) throw new Error(`${name} must be set when ENTRA_AUTH_ENABLED is true`);
  return value;
};

// Retrieves the remote JSON Web Key Set (JWKS) for verifying Entra tokens. Ensures the JWKS URI is set when Entra authentication is enabled.
const getKeys = () =>
  (remoteKeys ??= createRemoteJWKSet(
    new URL(requireEntraValue(env.ENTRA_JWKS_URI, 'ENTRA_JWKS_URI')),
  ));

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      entra?: EntraPrincipal;
      entraIdentity?: EntraIdentityScope;
    }
  }
}

type EntraAuthConfig = { issuer: string; audience: string; allowedTenants: string[] };

// Builds the Entra authentication middleware from a key source and config provider.
// Injected so tests can verify real signed tokens against a local JWKS without a tenant.
export const createEntraAuthenticator =
  (getKeys: () => JWTVerifyGetKey, getConfig: () => EntraAuthConfig) =>
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'Bearer token required'));
      return;
    }
    // Read configuration before the try block so a misconfiguration fails loudly instead of returning 401.
    const keys = getKeys();
    const config = getConfig();
    try {
      req.entra = await verifyEntraToken(header.slice(7), keys, config);
      next();
    } catch {
      next(new AppError(401, 'UNAUTHORIZED', 'Invalid access token'));
    }
  };

// Middleware to authenticate requests using Entra access tokens. Requires ENTRA_AUTH_ENABLED to be true.
export const authenticateEntra = createEntraAuthenticator(getKeys, () => ({
  issuer: requireEntraValue(env.ENTRA_ISSUER, 'ENTRA_ISSUER'),
  audience: requireEntraValue(env.ENTRA_API_CLIENT_ID, 'ENTRA_API_CLIENT_ID'),
  allowedTenants: env.ENTRA_ALLOWED_TENANTS,
}));

// Middleware to require specific Entra permissions (scope and optionally role) for accessing routes.
export const requireEntraPermission =
  (scope: string, role?: string): RequestHandler =>
  (req, _res, next) => {
    const p = req.entra;
    if (!p) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (p.scopes.includes(scope) || (role !== undefined && p.roles.includes(role))) {
      next();
      return;
    }
    next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions'));
  };

// Loads the caller's stored identity from Redis, falling back to Postgres (creating it on the first valid request).
// Must run after authenticateEntra. Mount it after requireEntraPermission so tokens without access do not create rows.
export const resolveEntraIdentity: RequestHandler = async (req, _res, next) => {
  const p = req.entra;
  if (!p?.tid || !p.oid) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }
  req.entraIdentity = await loadEntraIdentity(p.tid, p.oid);
  next();
};
