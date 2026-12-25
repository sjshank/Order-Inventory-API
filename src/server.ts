import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/client.js';
import { logger } from './lib/logger.js';
import { closeRedis } from './lib/redis.js';
import { shutdownTelemetry } from './instrumentation.js';

// What we are doing here in this file ?
// We are setting up and starting the Express server, configuring timeouts, handling server errors,
// and implementing a graceful shutdown procedure for the server, database pool, Redis, and telemetry.
// how graceful shutdown is implemented in this server.
// It listens for termination signals (SIGINT and SIGTERM), stops accepting new connections,
// waits for in-flight requests to finish, closes the database pool, Redis connection, and telemetry,
// and forces exit if cleanup takes too long.

// Maximum time to wait for in-flight requests and cleanup before forcing exit
const SHUTDOWN_TIMEOUT_MS = 10_000;

// Create and start the Express server instance
// The server listens on the specified port and handles errors gracefully.
const app = createApp();
// Start the server and listen on the specified port
// Log a message indicating that the server is running successfully
// Handle server errors and exit the process if the server fails to start
const server = app.listen(env.PORT, () => {
  console.info(`Server is running on port ${String(env.PORT)}`);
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

  // Ordered cleanup: stop HTTP first, then the database pool, then Redis, then flush telemetry.
  // Each step waits for the previous one, so no dependency is closed while requests still use it.
  const cleanup = async () => {
    // is this waiting for all in-flight requests to finish before closing the server? Yes, server.close() ensures that no new connections are accepted and waits for existing connections to complete.
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
      // Close idle keep-alive sockets so server.close() does not wait for them
      server.closeIdleConnections();
    });
    logger.info('HTTP server closed');
    await pool.end();
    logger.info('Database pool closed successfully');
    await closeRedis();
    logger.info('Redis connection closed successfully');
    await shutdownTelemetry();
  };

  cleanup()
    .then(() => {
      clearTimeout(forceExit);
      process.exit(0);
    })
    .catch((err: unknown) => {
      logger.error({ err }, 'Error occurred during graceful shutdown');
      clearTimeout(forceExit);
      process.exit(1);
    });
};

// what is SIGINT and SIGTERM
// SIGINT is the signal sent when you press Ctrl+C in the terminal to interrupt the process.
// SIGTERM is the signal sent to request the termination of the process. who sends it ?
// It is typically sent by the operating system or a process manager to gracefully terminate the process.
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
