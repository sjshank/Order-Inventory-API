import { z } from 'zod';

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
    // The secret key used for signing JWT access tokens
    // Must be at least 32 characters long.
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    // The expiration time for JWT access tokens in seconds
    // Must be an integer greater than or equal to 1200, defaults to 3600 if not specified.
    JWT_EXPIRES_IN: z.coerce.number().int().min(1200).positive().default(3600),
  })
  // Ensure that the access and refresh secrets are not the same
  // This is a security measure to ensure that the access and refresh tokens use different secrets.
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    error: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
    // Highlight the field that caused the validation error in the path.
    path: ['JWT_REFRESH_SECRET'],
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
