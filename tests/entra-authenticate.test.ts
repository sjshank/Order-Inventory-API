import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { AppError } from '../src/errors/app-error.js';

// env.ts validates process.env on import, so supply placeholders before loading the middleware.
// The authenticator under test receives its config directly, so these values are not used for verification.
const placeholderKey = Buffer.from('-----BEGIN X-----').toString('base64');
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  CORS_ORIGIN: 'http://localhost:5173',
  JWT_PRIVATE_KEY: placeholderKey,
  JWT_PUBLIC_KEY: placeholderKey,
});
const { createEntraAuthenticator, requireEntraPermission } =
  await import('../src/middleware/entra-authenticate.js');
// The middleware loads the cache wiring, which opens Redis connections; stop their retries so the file can exit.
const { cacheRedis, queueRedis } = await import('../src/lib/redis.js');
after(() => {
  cacheRedis.disconnect();
  queueRedis.disconnect();
});

const TENANT = '11111111-1111-1111-1111-111111111111';
const OTHER_TENANT = '22222222-2222-2222-2222-222222222222';
const API_CLIENT = '33333333-3333-3333-3333-333333333333';
const ISSUER = `https://login.microsoftonline.com/${TENANT}/v2.0`;
const OBJECT_ID = '44444444-4444-4444-4444-444444444444';

const trusted = await generateKeyPair('RS256');
const untrusted = await generateKeyPair('RS256');
type SigningKey = typeof trusted.privateKey;
const KID = 'test-kid';
const trustedJwk = await exportJWK(trusted.publicKey);
const jwks = createLocalJWKSet({
  keys: [{ ...trustedJwk, kid: KID, alg: 'RS256', use: 'sig' }],
});

// Signs an access token the way Entra would, with overridable claims for negative cases.
const sign = (
  overrides: { claims?: Record<string, unknown>; key?: SigningKey; exp?: number } = {},
) => {
  const exp = overrides.exp ?? Math.floor(Date.now() / 1000) + 300;
  return new SignJWT({ tid: TENANT, oid: OBJECT_ID, scp: 'Orders.Read', ...overrides.claims })
    .setProtectedHeader({ alg: 'RS256', kid: KID })
    .setIssuer(ISSUER)
    .setAudience(API_CLIENT)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(overrides.key ?? trusted.privateKey);
};

const authenticator = createEntraAuthenticator(
  () => jwks,
  () => ({ issuer: ISSUER, audience: API_CLIENT, allowedTenants: [TENANT] }),
);

// Runs the middleware the way Express would and captures what next() received.
const run = async (authorization?: string) => {
  const req = { headers: authorization ? { authorization } : {} } as unknown as Request;
  const result: { error?: unknown; called: boolean } = { called: false };
  await authenticator(req, stubResponse, (err?: unknown) => {
    result.called = true;
    result.error = err;
  });
  return { req, ...result };
};

const assertUnauthorized = (error: unknown) => {
  assert.ok(error instanceof AppError, 'expected an AppError');
  assert.equal(error.status, 401);
};

// Express only passes the response through to the handler; these checks never write to it.
const stubResponse = {} as unknown as Response;

await describe('authenticateEntra with signed tokens', async () => {
  await it('accepts a valid token and attaches the principal', async () => {
    const { req, error, called } = await run(`Bearer ${await sign()}`);
    assert.equal(called, true);
    assert.equal(error, undefined);
    assert.deepEqual(req.entra, {
      tid: TENANT,
      oid: OBJECT_ID,
      scopes: ['Orders.Read'],
      roles: [],
    });
  });

  await it('rejects a token issued for a different audience', async () => {
    const token = await new SignJWT({ tid: TENANT, oid: OBJECT_ID })
      .setProtectedHeader({ alg: 'RS256', kid: KID })
      .setIssuer(ISSUER)
      .setAudience('99999999-9999-9999-9999-999999999999')
      .setExpirationTime('5m')
      .sign(trusted.privateKey);
    assertUnauthorized((await run(`Bearer ${token}`)).error);
  });

  await it('rejects a token from a different issuer', async () => {
    const token = await new SignJWT({ tid: TENANT, oid: OBJECT_ID })
      .setProtectedHeader({ alg: 'RS256', kid: KID })
      .setIssuer('https://evil.example.com/v2.0')
      .setAudience(API_CLIENT)
      .setExpirationTime('5m')
      .sign(trusted.privateKey);
    assertUnauthorized((await run(`Bearer ${token}`)).error);
  });

  await it('rejects a token from a tenant that is not allowed', async () => {
    assertUnauthorized(
      (await run(`Bearer ${await sign({ claims: { tid: OTHER_TENANT } })}`)).error,
    );
  });

  await it('rejects a token signed by an untrusted key', async () => {
    assertUnauthorized((await run(`Bearer ${await sign({ key: untrusted.privateKey })}`)).error);
  });

  await it('rejects an expired token', async () => {
    const hourAgo = Math.floor(Date.now() / 1000) - 3600;
    assertUnauthorized((await run(`Bearer ${await sign({ exp: hourAgo })}`)).error);
  });

  await it('rejects a request without a bearer token', async () => {
    assertUnauthorized((await run()).error);
  });

  await it('returns 403 when the token lacks the required scope or role', async () => {
    const { req, error } = await run(`Bearer ${await sign({ claims: { scp: 'Other.Read' } })}`);
    assert.equal(error, undefined);
    let forbidden: unknown;
    requireEntraPermission('Orders.Read', 'Warehouse.Manager')(
      req,
      stubResponse,
      (err?: unknown) => {
        forbidden = err;
      },
    );
    assert.ok(forbidden instanceof AppError);
    assert.equal(forbidden.status, 403);
  });
});
