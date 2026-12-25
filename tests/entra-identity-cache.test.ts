import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

// env.ts validates process.env on import, so supply placeholders before loading the service.
const placeholderKey = Buffer.from('-----BEGIN X-----').toString('base64');
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  CORS_ORIGIN: 'http://localhost:5173',
  JWT_PRIVATE_KEY: placeholderKey,
  JWT_PUBLIC_KEY: placeholderKey,
});
const { cacheRedis, queueRedis } = await import('../src/lib/redis.js');
const { loadEntraIdentity, invalidateEntraIdentity, entraIdentityCacheKey } =
  await import('../src/modules/entra/entra-identity.service.js');
import type { EntraIdentityDeps } from '../src/modules/entra/entra-identity.service.js';

// Importing the default cache wiring opens Redis connections that retry forever if Redis is not ready.
// disconnect() stops retries without waiting for a ready connection, which closeRedis() requires.
after(() => {
  cacheRedis.disconnect();
  queueRedis.disconnect();
});

const TENANT = '11111111-1111-1111-1111-111111111111';
const OBJECT_ID = '44444444-4444-4444-4444-444444444444';
const SCOPE = { id: 'identity-1', warehouseId: 'warehouse-1' };

// In-memory stand-in for Redis plus a counting repository, so tests check the call pattern without a server.
// redisDown mirrors getCache, which returns null when Redis errors.
const makeDeps = (opts: { redisDown?: boolean } = {}) => {
  const store = new Map<string, { value: typeof SCOPE; ttl: number }>();
  const calls = { find: 0, set: [] as Array<{ key: string; ttl: number }> };
  const deps: EntraIdentityDeps = {
    get: (key) => Promise.resolve(opts.redisDown ? null : (store.get(key)?.value ?? null)),
    set: (key, value, ttl) => {
      calls.set.push({ key, ttl });
      store.set(key, { value, ttl });
      return Promise.resolve();
    },
    del: (key) => {
      store.delete(key);
      return Promise.resolve();
    },
    find: () => {
      calls.find += 1;
      return Promise.resolve(SCOPE);
    },
  };
  return { store, calls, deps };
};

await describe('loadEntraIdentity cache-aside', async () => {
  await it('loads from the repository on a miss and caches the result with a TTL', async () => {
    const { deps, calls, store } = makeDeps();
    const scope = await loadEntraIdentity(TENANT, OBJECT_ID, deps);

    const key = entraIdentityCacheKey(TENANT, OBJECT_ID);
    assert.deepEqual(scope, SCOPE);
    assert.equal(calls.find, 1);
    assert.deepEqual(calls.set, [{ key, ttl: 300 }]);
    assert.deepEqual(store.get(key)?.value, SCOPE);
  });

  await it('serves a hit from the cache without touching the repository', async () => {
    const { deps, calls } = makeDeps();
    await loadEntraIdentity(TENANT, OBJECT_ID, deps);
    const second = await loadEntraIdentity(TENANT, OBJECT_ID, deps);

    assert.deepEqual(second, SCOPE);
    assert.equal(calls.find, 1);
  });

  await it('falls back to the repository when Redis is unavailable', async () => {
    const { deps, calls } = makeDeps({ redisDown: true });
    const scope = await loadEntraIdentity(TENANT, OBJECT_ID, deps);

    assert.deepEqual(scope, SCOPE);
    assert.equal(calls.find, 1);
  });

  await it('reloads from the repository after invalidation', async () => {
    const { deps, calls } = makeDeps();
    await loadEntraIdentity(TENANT, OBJECT_ID, deps);
    await invalidateEntraIdentity(TENANT, OBJECT_ID, deps);
    await loadEntraIdentity(TENANT, OBJECT_ID, deps);

    assert.equal(calls.find, 2);
  });
});
