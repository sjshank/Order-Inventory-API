import { Router, type RequestHandler } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './document.js';

// Swagger UI relies on inline scripts and styles, which the global Helmet CSP blocks.
// The relaxed policy applies only to the docs routes.
const docsCsp: RequestHandler = (_req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
  );
  next();
};

export const createDocsRouter = (): Router => {
  const router = Router();
  router.use(docsCsp);
  router.get('/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  router.use('/', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  return router;
};
