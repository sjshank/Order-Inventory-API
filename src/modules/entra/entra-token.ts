import { jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

export type EntraPrincipal = { tid: string; oid: string; scopes: string[]; roles: string[] };

// Converts the JWT payload into an EntraPrincipal object, extracting the tenant ID, object ID, scopes, and roles.
const toPrincipal = (payload: JWTPayload, tid: string): EntraPrincipal => {
  const oid = typeof payload.oid === 'string' ? payload.oid : '';
  const scopes = typeof payload.scp === 'string' ? payload.scp.split(' ') : [];
  const roles = typeof payload.roles === 'string' ? payload.roles.split(' ') : [];
  return { tid, oid, scopes, roles };
};

// what we are doing here is verifying an Entra token (JWT) using the provided keys and configuration.
// We check the issuer, audience, and allowed tenants, and then extract the principal information from the token payload.

export const verifyEntraToken = async (
  token: string,
  // what is JWTVerifyGetKey?
  // JWTVerifyGetKey is a type from the 'jose' library that represents a function used to dynamically provide the key for verifying a JWT.
  // It allows you to fetch or compute the key based on the JWT header or other criteria.
  keys: JWTVerifyGetKey,
  cfg: {
    issuer: string;
    audience: string;
    allowedTenants: string[];
  },
): Promise<EntraPrincipal> => {
  const { payload } = await jwtVerify(token, keys, {
    issuer: cfg.issuer,
    audience: cfg.audience,
    algorithms: ['RS256'],
    clockTolerance: 60,
  });
  const tid = typeof payload.tid === 'string' ? payload.tid : '';
  if (!cfg.allowedTenants.includes(tid)) {
    throw new Error('Tenant not allowed');
  }
  return toPrincipal(payload, tid);
};
