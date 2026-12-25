import type { Request, Response } from 'express';
import { parseOrThrow } from '../../lib/validate.js';
import { AppError } from '../../errors/app-error.js';
import { listOrdersQuery, orderIdParams } from '../orders/orders.schemas.js';
import { findWarehouseOrder, listWarehouseOrders } from './entra-orders.repository.js';

// Reads the warehouse from the identity loaded by resolveEntraIdentity.
// A null warehouse means no business data has been assigned yet, so the caller sees nothing.
const warehouseOf = (req: Request): string | null => {
  if (!req.entraIdentity) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.entraIdentity.warehouseId;
};

export const listEntraOrders = async (req: Request, res: Response) => {
  const warehouseId = warehouseOf(req);
  const { limit, offset } = parseOrThrow(listOrdersQuery, req.query);
  if (!warehouseId) {
    res.status(200).json([]);
    return;
  }
  res.status(200).json(await listWarehouseOrders(warehouseId, limit, offset));
};

export const getEntraOrder = async (req: Request, res: Response) => {
  const warehouseId = warehouseOf(req);
  const { orderId } = parseOrThrow(orderIdParams, req.params);
  // Out-of-scope orders return 404 too, so callers cannot discover which order IDs exist.
  const order = warehouseId ? await findWarehouseOrder(orderId, warehouseId) : undefined;
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }
  res.status(200).json(order);
};
