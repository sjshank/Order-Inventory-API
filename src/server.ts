import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/client.js';
import { logger } from './lib/logger.js';

// Maximum time to wait for in-flight requests and cleanup before forcing exit
const SHUTDOWN_TIMEOUT_MS = 10_000;

// Create and start the Express server instance
// The server listens on the specified port and handles errors gracefully.
const app = createApp();
// Start the server and listen on the specified port
// Log a message indicating that the server is running successfully
// Handle server errors and exit the process if the server fails to start
const server = app.listen(env.PORT, () => {
  console.log(`Server is running on port ${String(env.PORT)}`);
});

// Set server timeouts for headers and requests to improve reliability and prevent hanging connections
server.headersTimeout = 15_000; // Maximum time to wait for request headers before timing out
server.requestTimeout = 30_000; // Maximum time to wait for the entire request to complete before timing out

// Listen for server errors and handle them appropriately
server.on('error', (err) => {
  logger.fatal({ err }, 'server failed to start');
  process.exit(1);
});

let shuttingDown = false;

// what we are doing here is setting up a graceful shutdown procedure for the server.
// When the process receives a termination signal (SIGINT or SIGTERM), we stop accepting new connections,
// wait for in-flight requests to finish, close the database pool, and exit the process.

const shutdown = (signal: NodeJS.Signals) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received signal ${signal}, shutting down gracefully...`);

  // Hard stop if cleanup hangs. unref() so this timer alone does not keep the process alive.
  const forceExit = setTimeout(() => {
    logger.fatal('Server shutdown timed out, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  // Stop accepting new connections. The callback runs after in-flight requests finish.
  server.close((error) => {
    if (error) {
      logger.error({ error }, 'Error occurred while closing the server');
    }
    clearTimeout(forceExit);
    pool
      .end()
      .then(() => {
        logger.info('Database pool closed successfully');
        process.exit(error ? 1 : 0);
      })
      .catch((poolError: unknown) => {
        logger.error({ err: poolError }, 'Error occurred while closing the database pool');
        process.exit(1);
      });
  });
  // Close idle keep-alive sockets so server.close() does not wait for them
  server.closeIdleConnections();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
