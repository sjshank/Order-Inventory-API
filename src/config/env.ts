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
const envScheme = z.object({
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
});

// Export the inferred type for the environment variables
export type Env = z.infer<typeof envScheme>;

// Parse and validate the environment variables using the defined schema
// how & when it validates ?
// The validation occurs immediately when `envScheme.parse(process.env)` is called.
// If any required environment variable is missing or invalid, an error will be thrown at this point.
// when it will be called ?
// It will be called immediately when this module is imported, ensuring that the environment variables are validated before the application starts.
export const env = envScheme.parse(process.env);
