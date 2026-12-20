import pino from 'pino';
import { env } from '../config/env.js';

// Logger configuration using Pino with environment-based log level and sensitive data redaction.
export const logger = pino({
  level: env.LOG_LEVEL,
  // Never log credentials. Censored values appear as [Redacted] in the output.
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.token',
      '*.accessToken',
      '*.refreshToken',
    ],
    censor: '[Redacted]',
  },
});
