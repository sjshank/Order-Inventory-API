import express from 'express';
import z from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { createNewProduct, getProductList } from './products.controller.js';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { API_V1 } from '../../lib/api-version.js';
import { errorContent } from '../../lib/openapi-common.js';
import { paginationQuery } from '../../lib/validate.js';
import { createProductBody, productResponse } from './models.js';

const productsRouter = express.Router();

// Retrieves a paginated list of products
productsRouter.get('/', getProductList);

// Creates a new product (admin only)
// Requires authentication and admin role to create a new product
productsRouter.post('/', authenticate, requireRole('admin'), createNewProduct);

// OpenAPI registration for the routes above. Uses the same zod schemas that validate requests.
export const productsOpenApiPaths: ZodOpenApiPathsObject = {
  [`${API_V1}/products`]: {
    get: {
      tags: ['Products'],
      summary: 'List products',
      requestParams: { query: paginationQuery },
      responses: {
        '200': {
          description: 'Products',
          content: { 'application/json': { schema: z.array(productResponse) } },
        },
        '400': { description: 'Invalid query', content: errorContent },
      },
    },
    post: {
      tags: ['Products'],
      summary: 'Create a product (admin only)',
      security: [{ bearerAuth: [] }],
      requestBody: { content: { 'application/json': { schema: createProductBody } } },
      responses: {
        '201': {
          description: 'Product created',
          content: { 'application/json': { schema: productResponse } },
        },
        '400': { description: 'Validation error', content: errorContent },
        '401': { description: 'Missing or invalid access token', content: errorContent },
        '403': { description: 'Admin role required', content: errorContent },
      },
    },
  },
};

export default productsRouter;
