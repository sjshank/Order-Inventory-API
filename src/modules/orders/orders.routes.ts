import express from 'express';
import z from 'zod';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { authenticate } from '../../middleware/authenticate.js';
import { API_V1 } from '../../lib/api-version.js';
import { errorContent } from '../../lib/openapi-common.js';
import { getOrderById, getOrderList, placeOrder } from './orders.controller.js';
import {
  idempotencyKeyHeader,
  listOrdersQuery,
  orderIdParams,
  orderItems,
  orderResponse,
  orderSummaryResponse,
} from './orders.schemas.js';

const ordersRouter = express.Router();
ordersRouter.use(authenticate);

// Retrieves a paginated list of products
ordersRouter.get('/:orderId', getOrderById);

// Creates a new product (admin only)
// Requires authentication and admin role to create a new product
ordersRouter.get('/', getOrderList);

// Places a new order for the authenticated user
ordersRouter.post('/', placeOrder);

export const ordersOpenApiPaths: ZodOpenApiPathsObject = {
  [`${API_V1}/orders`]: {
    get: {
      tags: ['Orders'],
      summary: "List the authenticated user's orders",
      security: [{ bearerAuth: [] }],
      requestParams: { query: listOrdersQuery },
      responses: {
        '200': {
          description: 'Orders for the current user',
          content: { 'application/json': { schema: z.array(orderSummaryResponse) } },
        },
        '400': { description: 'Invalid query', content: errorContent },
        '401': { description: 'Missing or invalid access token', content: errorContent },
      },
    },
    post: {
      tags: ['Orders'],
      summary: 'Place an order (idempotent via Idempotency-Key)',
      security: [{ bearerAuth: [] }],
      requestParams: { header: z.object({ 'idempotency-key': idempotencyKeyHeader }) },
      requestBody: { content: { 'application/json': { schema: orderItems } } },
      responses: {
        '201': {
          description: 'Order created',
          content: { 'application/json': { schema: orderResponse } },
        },
        '200': {
          description: 'Replay of a previously completed request with the same key',
          content: { 'application/json': { schema: orderResponse } },
        },
        '400': { description: 'Validation or missing key', content: errorContent },
        '401': { description: 'Missing or invalid access token', content: errorContent },
        '409': { description: 'Request with this key is still in progress', content: errorContent },
        '422': { description: 'Key reused with a different body', content: errorContent },
      },
    },
  },
  [`${API_V1}/orders/{orderId}`]: {
    get: {
      tags: ['Orders'],
      summary: 'Get an order by ID (owner or admin)',
      security: [{ bearerAuth: [] }],
      requestParams: { path: orderIdParams },
      responses: {
        '200': {
          description: 'The order with its items',
          content: { 'application/json': { schema: orderResponse } },
        },
        '401': { description: 'Missing or invalid access token', content: errorContent },
        '403': { description: 'Not the owner and not an admin', content: errorContent },
        '404': { description: 'Order not found', content: errorContent },
      },
    },
  },
};

export default ordersRouter;
