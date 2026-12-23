import { createDocument, type ZodOpenApiPathsObject } from 'zod-openapi';
import { API_V1 } from '../lib/api-version.js';
import { authOpenApiPaths } from '../modules/auth/auth.routes.js';
import { inventoryOpenApiPaths } from '../modules/inventory/inventory.routes.js';
import { ordersOpenApiPaths } from '../modules/orders/orders.routes.js';
import { productsOpenApiPaths } from '../modules/products/products.routes.js';

// Only the versioned (v1) routes are documented. The deprecated unversioned aliases are left out on purpose.
const paths: ZodOpenApiPathsObject = {
  ...authOpenApiPaths,
  ...ordersOpenApiPaths,
  ...productsOpenApiPaths,
  ...inventoryOpenApiPaths,
};

// Builds the OpenAPI 3.1 document from the same zod schemas that validate each request.
export const openApiDocument = createDocument({
  openapi: '3.1.0',
  info: {
    title: 'Orders & Inventory API',
    version: '1.0.0',
    description: `Versioned under ${API_V1}.`,
  },
  paths,
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'JWT access token from POST /api/v1/auth/login',
      },
    },
  },
});
