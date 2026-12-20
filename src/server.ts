import { createApp } from './app.js';

// Create and start the Express server instance
// The server listens on the specified port and handles errors gracefully.
const app = createApp();
const port = Number(process.env.PORT ?? 3000);
// Start the server and listen on the specified port
// Log a message indicating that the server is running successfully
// Handle server errors and exit the process if the server fails to start
const server = app.listen(port, () => {
  console.log(`Server is running on port ${String(port)}`);
});

// Listen for server errors and handle them appropriately
server.on('error', (err) => {
  console.error('server failed to start', err);
  process.exit(1);
});
