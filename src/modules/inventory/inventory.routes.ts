import express from 'express';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { API_V1 } from '../../lib/api-version.js';
import { errorContent } from '../../lib/openapi-common.js';
import { adjustInventory, getInventory } from './inventory.controller.js';
import { inventoryItemResponse, inventoryProductParams, updateInventoryBody } from './models.js';

const inventoryRouter = express.Router();

inventoryRouter.use(authenticate, requireRole('admin'));

// get inventory by product ID
inventoryRouter.get('/:productId', getInventory);

// update inventory for a product
inventoryRouter.patch('/:productId', adjustInventory);

// OpenAPI registration for the routes above. Uses the same zod schemas that validate requests.
export const inventoryOpenApiPaths: ZodOpenApiPathsObject = {
  [`${API_V1}/inventory/{productId}`]: {
    get: {
      tags: ['Inventory'],
      summary: 'Get inventory for a product (admin only)',
      security: [{ bearerAuth: [] }],
      requestParams: { path: inventoryProductParams },
      responses: {
        '200': {
          description: 'Inventory record',
          content: { 'application/json': { schema: inventoryItemResponse } },
        },
        '400': { description: 'Invalid product ID', content: errorContent },
        '403': { description: 'Admin role required', content: errorContent },
        '404': { description: 'Inventory not found', content: errorContent },
      },
    },
    patch: {
      tags: ['Inventory'],
      summary: 'Adjust inventory with optimistic locking (admin only)',
      security: [{ bearerAuth: [] }],
      requestParams: { path: inventoryProductParams },
      requestBody: { content: { 'application/json': { schema: updateInventoryBody } } },
      responses: {
        '200': {
          description: 'Updated inventory record',
          content: { 'application/json': { schema: inventoryItemResponse } },
        },
        '400': { description: 'Validation error', content: errorContent },
        '403': { description: 'Admin role required', content: errorContent },
        '409': { description: 'Version conflict, reload and retry', content: errorContent },
      },
    },
  },
};

export default inventoryRouter;
