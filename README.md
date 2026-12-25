# order-inventory-api

An Express 5 + TypeScript API for orders and inventory, backed by PostgreSQL (Drizzle ORM) and Redis. Auth uses ES256 JWT access tokens with a refresh-token cookie. Microsoft Entra ID access-token validation is available behind a feature flag.

## Requirements

- Node.js 26 or later
- pnpm 12 (pinned in `package.json` via `packageManager`)
- Docker with Compose, for local PostgreSQL and Redis

## Quick start

```bash
# 1. Install dependencies (also installs git hooks through `prepare`)
pnpm install

# 2. Create your local environment file and fill in real values
cp .env.example .env

# 3. Start PostgreSQL and Redis
docker compose up -d db redis

# 4. Apply database migrations
pnpm db:migrate

# 5. Run the API with reload
pnpm dev
```

The API listens on `PORT` (default `3000`). Check it with:

```bash
curl -s http://localhost:3000/health/live   # liveness, no dependencies
curl -s http://localhost:3000/health/ready  # checks PostgreSQL and Redis
```

## Environment variables

`.env.example` lists every variable with placeholder values. `src/config/env.ts` validates them at startup, and the app refuses to start if a required value is missing or malformed.

| Variable                                                                                            | Required        | Notes                                                                         |
| --------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                                      | Yes             | PostgreSQL connection string. Treat as a secret.                              |
| `REDIS_URL`                                                                                         | Yes             | Redis connection string. Treat as a secret when auth is enabled.              |
| `JWT_PRIVATE_KEY`                                                                                   | Yes             | Base64-encoded PEM, **PKCS#8, EC P-256**. Secret.                             |
| `JWT_PUBLIC_KEY`                                                                                    | Yes             | Base64-encoded PEM, SPKI, matching the private key.                           |
| `JWT_ISSUER`, `JWT_AUDIENCE`                                                                        | Yes             | Claims set on and checked in access tokens.                                   |
| `JWT_EXPIRES_IN`                                                                                    | Yes             | Access-token lifetime, for example `15m`.                                     |
| `REFRESH_TOKEN_TTL_DAYS`                                                                            | Yes             | Refresh-cookie lifetime in days.                                              |
| `CORS_ORIGIN`                                                                                       | Yes             | Comma-separated `http(s)` origins. Also used by the CSRF origin check.        |
| `PORT`, `NODE_ENV`, `LOG_LEVEL`                                                                     | No              | Defaults apply if unset.                                                      |
| `ENTRA_AUTH_ENABLED`                                                                                | No              | Defaults to `false`. When `true`, the `ENTRA_*` values below become required. |
| `ENTRA_TENANT_ID`, `ENTRA_API_CLIENT_ID`, `ENTRA_ISSUER`, `ENTRA_JWKS_URI`, `ENTRA_ALLOWED_TENANTS` | Only with Entra | Public identifiers, not secrets.                                              |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DB_PORT`, `REDIS_PORT`                        | Compose only    | Read by `compose.yml` for database and Redis containers.                      |

Generate the JWT key pair (EC P-256, PKCS#8) and encode it for `.env`:

```bash
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out private.pem
openssl pkey -in private.pem -pubout -out public.pem

# Single line, ready to paste into .env
base64 < private.pem | tr -d '\n'
base64 < public.pem  | tr -d '\n'

# Delete the plain PEM files once they are in .env (or your secret store)
rm private.pem public.pem
```

Never commit `.env`. Production values belong in the platform's secret store, not in an env file.

## Scripts

| Script                             | Purpose                                                  |
| ---------------------------------- | -------------------------------------------------------- |
| `pnpm dev`                         | Run with `tsx`, reload on change, load `.env` if present |
| `pnpm build`                       | Compile TypeScript to `dist/`                            |
| `pnpm start:prod`                  | Run the compiled build (`node dist/server.js`)           |
| `pnpm typecheck`                   | Type-check without emitting files                        |
| `pnpm test`                        | Run tests with the built-in `node:test` runner           |
| `pnpm lint`, `pnpm lint:fix`       | ESLint                                                   |
| `pnpm format`, `pnpm format:check` | Prettier                                                 |
| `pnpm db:generate`                 | Generate a migration from schema changes                 |
| `pnpm db:migrate`                  | Apply pending migrations                                 |
| `pnpm db:studio`                   | Open Drizzle Studio                                      |

## Docker

`Dockerfile` has these stages: `base`, `deps`, `build`, `prod-deps`, `migrate`, and `runtime`. The runtime image runs as the non-root `node` user, has a health check on `/health/live`, and starts with `node dist/server.js`.

```bash
docker compose up --build
```

`compose.yml` starts `db` (PostgreSQL 18), `redis` (Redis 8), `migrate` (runs once), and `api`. Database and Redis ports are bound to `127.0.0.1` only. The `api` service is bound to `127.0.0.1:3000`.

## Authentication

- **Local JWT:** `POST /auth/login` returns an access token in the body. The refresh token is an HTTP-only, `SameSite=strict` cookie scoped to the refresh route.
- **CSRF protection:** `POST /auth/refresh` and `POST /auth/logout` require a listed `Origin` (when the header is present), reject the literal `null` origin, and require `Content-Type: application/json`.
- **Entra ID (optional):** set `ENTRA_AUTH_ENABLED=true` and the `ENTRA_*` values. Access tokens from the configured tenants are then accepted on the versioned Entra routes.

## Project layout

```
src/
  app.ts            Express app: security middleware, routes, error handling
  server.ts         HTTP server, graceful shutdown on SIGINT/SIGTERM
  config/env.ts     Zod-validated environment
  middleware/       Auth, origin check, rate limiting, and other middleware
  modules/          Feature modules (auth, and others)
  lib/              Database, Redis, and shared helpers
drizzle/            Generated SQL migrations
tests/              node:test suites
```

## Guide sessions

This project is the hands-on companion to the Node.js and Express guide. Each session covers one topic end to end.

- Session 0: Prerequisites
- Dockerfile, `.dockerignore`, and Docker Compose
- CI/CD with GitHub Actions: lint, test, SAST, SCA, image build, signed release
- Deployment readiness and operations: environment promotion and migration strategy
- Security hardening: CSRF protection, rate limiting, and token handling

## Changelog

See [CHANGELOG.md](./CHANGELOG.md).
