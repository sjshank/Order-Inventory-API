import express from 'express';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { httpLogger } from './middleware/http-logger.js';
import cookieParser from 'cookie-parser';
import { authRouter } from './modules/auth/auth.routes.js';

// create an Express application instance
export const createApp = () => {
  // Initialize the Express application instance
  const app = express();
  // Disable the 'X-Powered-By' header for security reasons
  // This helps to prevent attackers from knowing that the application is running on Express.
  app.disable('x-powered-by');
  // Add HTTP request logging middleware
  app.use(httpLogger);
  // It parses the cookies attached to the client request object and makes them available under req.cookies.
  app.use(cookieParser());

  // Parse incoming JSON requests and make the parsed data available in req.body
  app.use(
    express.json({
      limit: '100kb', // Set the maximum request body size to 100kb
    }),
  );
  // Mount the authentication router at the '/auth' path
  app.use('/auth', authRouter);
  // Define a simple health check endpoint to verify that the application is running correctly
  app.get('/health/live', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Add middleware to handle requests to routes that do not exist and errors
  // Add the not found handler first, then the error handler
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
