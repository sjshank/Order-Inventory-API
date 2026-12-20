import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';

// Create and start the Express server instance
// The server listens on the specified port and handles errors gracefully.
const app = createApp();
// Start the server and listen on the specified port
// Log a message indicating that the server is running successfully
// Handle server errors and exit the process if the server fails to start
const server = app.listen(env.PORT, () => {
  console.log(`Server is running on port ${String(env.PORT)}`);
});

// Listen for server errors and handle them appropriately
server.on('error', (err) => {
  logger.fatal({ err }, 'server failed to start');
  process.exit(1);
});
