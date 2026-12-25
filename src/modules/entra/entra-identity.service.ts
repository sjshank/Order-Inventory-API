import { deleteCache, getCache, setCache } from '../../lib/cache.js';
import { findOrCreateEntraIdentity } from './entra-identity.repository.js';

// Only the fields request handlers read. Timestamps are left out so the cached JSON round-trips cleanly.
export type EntraIdentityScope = { id: string; warehouseId: string | null };

// Short TTL bounds how long a warehouse change (or a future disable) takes to apply when no invalidation runs.
const IDENTITY_TTL_SECONDS = 300;

export const entraIdentityCacheKey = (tenantId: string, objectId: string) =>
  `entra:identity:v1:${tenantId}:${objectId}`;

// Dependencies are injectable so tests can run without Redis or Postgres.
export type EntraIdentityDeps = {
  get: (key: string) => Promise<EntraIdentityScope | null>;
  set: (key: string, value: EntraIdentityScope, ttlSeconds: number) => Promise<void>;
  del: (key: string) => Promise<void>;
  find: (tenantId: string, objectId: string) => Promise<EntraIdentityScope>;
};

const defaultDeps: EntraIdentityDeps = {
  get: (key) => getCache<EntraIdentityScope>(key),
  set: (key, value, ttl) => setCache(key, value, ttl),
  del: (key) => deleteCache(key),
  find: async (tenantId, objectId) => {
    const { id, warehouseId } = await findOrCreateEntraIdentity(tenantId, objectId);
    return { id, warehouseId };
  },
};

// Cache-aside read: serve from Redis when possible, otherwise create or load the identity from Postgres and cache it.
// getCache returns null on Redis errors, so a Redis outage falls back to the database.
export const loadEntraIdentity = async (
  tenantId: string,
  objectId: string,
  deps: EntraIdentityDeps = defaultDeps,
): Promise<EntraIdentityScope> => {
  const key = entraIdentityCacheKey(tenantId, objectId);
  const cached = await deps.get(key);
  if (cached) return cached;

  const scope = await deps.find(tenantId, objectId);
  await deps.set(key, scope, IDENTITY_TTL_SECONDS);
  return scope;
};

// Call after changing an identity's warehouse or disabled state so the change applies on the next request.
export const invalidateEntraIdentity = (
  tenantId: string,
  objectId: string,
  deps: Pick<EntraIdentityDeps, 'del'> = defaultDeps,
) => deps.del(entraIdentityCacheKey(tenantId, objectId));
