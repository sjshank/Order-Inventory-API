# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- CORS allowlist driven by `CORS_ORIGIN`, a comma-separated list of origins that is validated as URLs at startup.
- Helmet security headers on all responses.
- `Origin` check on `POST /auth/refresh` and `POST /auth/logout`. Requests from origins outside `CORS_ORIGIN` return 403 `FORBIDDEN_ORIGIN`.
- Global rate limiter, plus a stricter limiter on `POST /auth/login` (10 requests per 15 minutes per client).
- Authentication: login, refresh-token rotation with reuse detection, and logout (migration `0001_auth_tables`).
- Idempotency keys for `POST /orders`, scoped per user, with replay of the original response (migration `0002_session7_domain`).
- Outbox table for domain events (migration `0002_session7_domain`).
- Versioned API under `/api/v1` (`/api/v1/auth`, `/api/v1/orders`, `/api/v1/products`, `/api/v1/inventory`).
- OpenAPI 3.1 document generated from the same zod schemas that validate requests. Each route registers its request and response schemas next to it.
- Swagger UI at `/api/v1/docs` and the raw spec at `/api/v1/docs/openapi.json`. Both are disabled when `NODE_ENV=production`.

### Deprecated

- Unversioned aliases `/auth`, `/orders`, `/products`, and `/inventory` still work. They send `Deprecation: @1797984000` (2026-12-23) and `Sunset: Wed, 30 Jun 2027 00:00:00 GMT` headers.

### Changed

- The refresh cookie path is now `/api/v1/auth`. Clients that call the deprecated `/auth/refresh` alias no longer receive the refresh cookie, so they must move to `/api/v1/auth/refresh`.
- JSON request bodies are parsed in strict mode, limited to 100 KB, and only accepted with the `application/json` content type.
- `POST /auth/login` rejects unknown fields with 400 `VALIDATION_ERROR`.
- Express trusts one proxy hop (`trust proxy` set to `1`), so rate limits apply per client behind a load balancer.
- Unexpected server errors return a generic 500 response. Stack traces are logged server-side only.

### Security

- Login runs a password check even when the email is unknown, so response timing does not reveal which accounts exist.
- Refresh cookies are `httpOnly`, `secure`, and `sameSite: strict`, and are scoped to the refresh path.
- Reuse of a revoked refresh token revokes the entire token family.
