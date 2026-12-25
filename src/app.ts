import express from 'express';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { httpLogger } from './middleware/http-logger.js';
import cookieParser from 'cookie-parser';
import { authRouter } from './modules/auth/auth.routes.js';
import cors from 'cors';
import { env } from './config/env.js';
import { rateLimit } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { cacheRedis, waitUntilReady } from './lib/redis.js';
import { AppError } from './errors/app-error.js';
import { logger } from './lib/logger.js';
import helmet from 'helmet';
import ordersRouter from './modules/orders/orders.routes.js';
import productsRouter from './modules/products/products.routes.js';
import inventoryRouter from './modules/inventory/inventory.routes.js';
import { deprecated } from './middleware/deprecated.js';
import { API_V1, API_V2 } from './lib/api-version.js';
import { entraOrdersRouter } from './modules/entra/entra.routes.js';
import { createDocsRouter } from './openapi/docs.router.js';
import { checkDatabase, checkRedis } from './lib/health.js';

// create an Express application instance
export const createApp = () => {
  // Initialize the Express application instance
  const app = express();
  // Trust the first proxy hop (load balancer) so req.ip is the real client IP.
  // Rate limits are keyed by req.ip, so without this every client shares the proxy's bucket.
  app.set('trust proxy', 1);
  // Apply security-related HTTP headers using Helmet middleware
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // it won't block cross-origin requests handled by CORS
      hidePoweredBy: true, // Hide the X-Powered-By header to prevent revealing the server technology
      referrerPolicy: { policy: 'no-referrer' }, // Do not send the Referer header with requests
      xFrameOptions: { action: 'deny' }, // Prevent the page from being displayed in an iframe
    }),
  ); // Add security-related HTTP headers using Helmet
  // Add HTTP request logging middleware
  app.use(httpLogger);
  // It parses the cookies attached to the client request object and makes them available under req.cookies.
  app.use(cookieParser());

  // Parse incoming JSON requests and make the parsed data available in req.body
  app.use(
    express.json({
      strict: true, // Enable strict JSON parsing to reject invalid JSON
      limit: '100kb', // Set the maximum request body size to 100kb
      type: 'application/json', // Only parse requests with Content-Type 'application/json'
    }),
  );
  // Add CORS middleware to handle cross-origin requests
  // Configure CORS options based on the environment variables
  app.use(
    cors({
      origin: env.CORS_ORIGIN, // exact origins, never '*' with credentials
      credentials: true, // needed for the refresh cookie and Authorization header
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], // allowed HTTP methods. Why not 'OPTIONS'? Because CORS preflight requests are handled automatically by the cors middleware.
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'traceparent'], // allowed HTTP headers in CORS requests
      // Idempotency-Key is used to prevent duplicate requests in case of retries
      // traceparent is used for distributed tracing to track requests across different services
      maxAge: 900, // cache preflight results for 10 minutes
    }),
  );

  // Add rate limiting middleware to limit the number of requests from each IP address within a specified time window.
  // globally applies rate limiting to all incoming requests
  app.use(
    rateLimit({
      windowMs: 60_000, // 1 minute
      limit: 100, // Limit each IP to 100 requests per windowMs
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: (req) => {
        // Skip rate limiting for health check endpoint
        return req.path.startsWith('/health');
      },
      handler: (_req, _res, next) => {
        next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests, please slow down.'));
      },
      logger: logger,
      retryAfter: 30, // Retry after 30 seconds
      // what this does is configure the rate limiter to use Redis as the backend store. The RedisStore will use the provided cacheRedis instance to execute Redis commands for storing and retrieving rate limit data.
      // what is beneficial here is that using Redis as the backend store allows the rate limiter to work across multiple instances of the application, providing a centralized rate limiting mechanism.
      // what will happen if there's no centralized rate limiting mechanism
      // is that each instance of the application will enforce rate limits independently, potentially allowing a client to exceed the intended global rate limit by making requests to different instances.
      // how it will be stored in Redis is as keys with the specified prefix, and the rate limit data will be associated with each key.
      // For example, a key might look like 'rate-limit:127.0.0.1' with the value storing the count and expiration for that IP address.
      store: new RedisStore({
        prefix: 'rate-limit:', // optional prefix for Redis keys

        // The RedisStore internally calls this function whenever it needs to execute a Redis command for rate limiting purposes. It will pass the command and its arguments to this function, which then uses the provided cacheRedis instance to execute the command.
        // waits briefly for the connection, because the store loads its Lua script at startup before Redis is ready
        sendCommand: async (command: string, ...args: string[]) => {
          await waitUntilReady(cacheRedis);
          return cacheRedis.call(command, ...args) as Promise<RedisReply>;
        },
      }),
      // If Redis is down, let the request through instead of returning a 500
      passOnStoreError: true,
    }),
  );

  // old paths
  app.use(
    '/auth',
    deprecated('/api/v1/auth', new Date('2026-12-23'), new Date('2027-06-30')),
    authRouter,
  );
  app.use(
    '/orders',
    deprecated('/api/v1/orders', new Date('2026-12-23'), new Date('2027-06-30')),
    ordersRouter,
  );
  app.use(
    '/products',
    deprecated('/api/v1/products', new Date('2026-12-23'), new Date('2027-06-30')),
    productsRouter,
  );
  app.use(
    '/inventory',
    deprecated('/api/v1/inventory', new Date('2026-12-23'), new Date('2027-06-30')),
    inventoryRouter,
  );

  // Mount the authentication router at the '/auth' path
  app.use(`${API_V1}/auth`, authRouter);
  app.use(`${API_V1}/orders`, ordersRouter);
  app.use(`${API_V1}/products`, productsRouter);
  app.use(`${API_V1}/inventory`, inventoryRouter);

  // Entra-protected routes exist only when the feature flag is on, so the flag-off app is unchanged.
  if (env.ENTRA_AUTH_ENABLED) {
    app.use(`${API_V2}/orders`, entraOrdersRouter);
  }

  // Define a simple health check endpoint to verify that the application is running correctly
  app.get('/health/live', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Define a readiness check endpoint to verify that the application is ready to handle requests
  app.get('/health/ready', async (_req, res) => {
    const dbStatus = await checkDatabase();
    const redisStatus = await checkRedis();
    const status = dbStatus === 'up' && redisStatus === 'up' ? 'ok' : 'error';
    res.status(status === 'ok' ? 200 : 503).json({ status, db: dbStatus, redis: redisStatus });
  });

  // API docs are for non-production only. In production these paths fall through to the 404 handler.
  if (env.NODE_ENV !== 'production') {
    app.use(`${API_V1}/docs`, createDocsRouter());
  }

  // Add middleware to handle requests to routes that do not exist and errors
  // Add the not found handler first, then the error handler
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
