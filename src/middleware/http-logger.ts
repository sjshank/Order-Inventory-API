import { pinoHttp } from 'pino-http';
import { logger } from '../lib/logger.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';

// Accept a caller's X-Request-Id only if it's short and safe. This prevents log injection.
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,128}$/;

export const httpLogger = pinoHttp({
  // Use the provided logger for HTTP request logging.
  logger,
  // Generate a request ID for each incoming HTTP request.
  genReqId: (req: IncomingMessage, res: ServerResponse) => {
    // Check for an incoming request ID in the headers.
    const incomingRequestId = req.headers['x-request-id'] as string | undefined;
    const id =
      typeof incomingRequestId === 'string' && SAFE_REQUEST_ID.test(incomingRequestId)
        ? incomingRequestId
        : randomUUID();
    // Echo the ID so clients can quote it when reporting problems.
    res.setHeader('X-Request-Id', id);
    return id;
  },
});
