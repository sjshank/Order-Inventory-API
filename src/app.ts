import express from 'express';

// create an Express application instance
export const createApp = () => {
  // Initialize the Express application instance
  const app = express();
  // Disable the 'X-Powered-By' header for security reasons
  // This helps to prevent attackers from knowing that the application is running on Express.
  app.disable('x-powered-by');
  // Parse incoming JSON requests and make the parsed data available in req.body
  app.use(express.json());

  // Define a simple health check endpoint to verify that the application is running correctly
  app.get('/health/live', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  return app;
};
