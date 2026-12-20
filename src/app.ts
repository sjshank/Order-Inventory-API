import express from 'express';

export const createApp = () => {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health/live', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  return app;
};
