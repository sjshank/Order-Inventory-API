import express from 'express';
import {
  authenticateEntra,
  requireEntraPermission,
  resolveEntraIdentity,
} from '../../middleware/entra-authenticate.js';
import { getEntraOrder, listEntraOrders } from './entra-orders.controller.js';

export const entraOrdersRouter = express.Router();

// Every route needs a valid Entra access token. Order: token check, then permission, then identity lookup.
// The identity lookup comes last so tokens without access never create identity rows.
entraOrdersRouter.use(authenticateEntra);
const orderAccess = [
  requireEntraPermission('Orders.Read', 'Warehouse.Manager'),
  resolveEntraIdentity,
];

entraOrdersRouter.get('/', ...orderAccess, listEntraOrders);
entraOrdersRouter.get('/:orderId', ...orderAccess, getEntraOrder);
