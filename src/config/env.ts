import { z } from 'zod';

// Decodes a base64-encoded PEM value and checks that it looks like a PEM block.
const pemFromBase64 = z
  .string()
  .min(1)
  .transform((value) => Buffer.from(value, 'base64').toString('utf8'))
  .pipe(z.string().startsWith('-----BEGIN'));

// Define the schema for environment variables using Zod
// This ensures that the environment variables are validated and have the correct types.
// Extract and validate the environment variables from process.env
// This will throw an error if any required environment variable is missing or invalid.
const envScheme = z
  .object({
    // The environment in which the application is running (development, production, or test)
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    // The port on which the application will listen for incoming requests
    // Must be an integer between 1 and 65535, defaults to 3000 if not specified.
    // Coerces the value to a number if it's a string and validates it against the specified constraints.
    PORT: z.coerce.number().int().positive().min(1).max(65535).default(3000),
    // The URL for the PostgreSQL database connection
    // Must be a valid URL with the protocol 'postgres' or 'postgresql'.
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'DATABASE_URL must be a valid PostgreSQL URL',
    }),
    // The URL for the Redis connection
    // Must be a valid URL with the protocol 'rediss'.
    REDIS_URL: z.url({
      protocol: /^rediss?$/,
      error: 'REDIS_URL must be a valid Redis URL',
    }),
    // The log level for the application
    // Must be one of 'debug', 'info', 'warn', or 'error', defaults to 'info' if not specified.
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'fatal', 'trace']).default('info'),
    // ES256 key pair: the private key signs access tokens, the public key verifies them.
    JWT_PRIVATE_KEY: pemFromBase64,
    JWT_PUBLIC_KEY: pemFromBase64,
    // Standard claims checked on every access token.
    JWT_ISSUER: z.string().min(1).default('order-inventory-api'),
    JWT_AUDIENCE: z.string().min(1).default('order-inventory-clients'),
    // Access token lifetime in seconds: 600–900 (10–15 minutes).
    JWT_EXPIRES_IN: z.coerce.number().int().min(600).max(900).default(900),
    // Refresh token lifetime in days.
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(14),
    // Allowed browser origins for CORS, as a comma-separated list (e.g. "https://app.example.com,http://localhost:5173").
    // Env vars are strings, so the value is split into an array and each entry must be a valid http(s) URL.
    CORS_ORIGIN: z
      .string()
      .min(1)
      // Split the comma-separated list into an array of origins, trim whitespace, and remove empty entries.
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      // Validate that each origin is a valid URL with the http or https protocol.
      .pipe(z.array(z.url({ protocol: /^https?$/ }))),

    // Whether Entra authentication is enabled. Defaults to false if not specified.
    ENTRA_AUTH_ENABLED: z.stringbool().optional().default(false),
    // The Entra tenant ID for authentication.
    // Must be a valid GUID if specified.
    ENTRA_TENANT_ID: z.preprocess((v) => (v === '' ? undefined : v), z.guid()).optional(),
    // The Entra API client ID for authentication.
    // Must be a valid GUID if specified.
    ENTRA_API_CLIENT_ID: z.preprocess((v) => (v === '' ? undefined : v), z.guid()).optional(),
    // The issuer that Entra writes into the `iss` claim, e.g. https://login.microsoftonline.com/<tenant-id>/v2.0.
    // Must be an HTTPS URL if specified.
    ENTRA_ISSUER: z
      .preprocess((v) => (v === '' ? undefined : v), z.url({ protocol: /^https$/ }))
      .optional(),
    // The URL of the public signing keys (JWKS) used to verify Entra access tokens.
    // Must be an HTTPS URL if specified.
    ENTRA_JWKS_URI: z
      .preprocess((v) => (v === '' ? undefined : v), z.url({ protocol: /^https$/ }))
      .optional(),

    // A comma-separated list of allowed Entra tenant IDs for authentication.
    // Each tenant ID must be a valid GUID if specified. Defaults to ENTRA_TENANT_ID (see below).
    ENTRA_ALLOWED_TENANTS: z
      .string()
      .optional()
      .transform((value) =>
        value
          ? value
              .split(',')
              .map((tenant) => tenant.trim())
              .filter(Boolean)
          : undefined,
      ),
  })
  .superRefine((env, ctx) => {
    if (!env.ENTRA_AUTH_ENABLED) return;
    if (!env.ENTRA_TENANT_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRA_TENANT_ID'],
        message: 'ENTRA_TENANT_ID is required when ENTRA_AUTH_ENABLED is true',
      });
    }
    if (!env.ENTRA_API_CLIENT_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRA_API_CLIENT_ID'],
        message: 'ENTRA_API_CLIENT_ID is required when ENTRA_AUTH_ENABLED is true',
      });
    }
    if (!env.ENTRA_ISSUER) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRA_ISSUER'],
        message: 'ENTRA_ISSUER is required when ENTRA_AUTH_ENABLED is true',
      });
    }
    if (!env.ENTRA_JWKS_URI) {
      ctx.addIssue({
        code: 'custom',
        path: ['ENTRA_JWKS_URI'],
        message: 'ENTRA_JWKS_URI is required when ENTRA_AUTH_ENABLED is true',
      });
    }
  })
  // Fall back to the configured tenant when no allow-list is given, so a single-tenant setup works without extra config.
  .transform((env) => ({
    ...env,
    ENTRA_ALLOWED_TENANTS:
      env.ENTRA_ALLOWED_TENANTS ?? (env.ENTRA_TENANT_ID ? [env.ENTRA_TENANT_ID] : []),
  }));

// Export the inferred type for the environment variables
export type Env = z.infer<typeof envScheme>;

// Parse and validate the environment variables using the defined schema
// how & when it validates ?
// The validation occurs immediately when `envScheme.parse(process.env)` is called.
// If any required environment variable is missing or invalid, an error will be thrown at this point.
// when it will be called ?
// It will be called immediately when this module is imported, ensuring that the environment variables are validated before the application starts.
export const env = envScheme.parse(process.env);
