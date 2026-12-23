import type { Request, Response } from 'express';
import { parseOrThrow } from '../../lib/validate.js';
import {
  getOrderById as getOrderByIdService,
  getOrderList as getOrderListService,
  placeOrder as placeOrderService,
} from './orders.service.js';
import { AppError } from '../../errors/app-error.js';
import { getAuthUser } from '../../middleware/authenticate.js';
import { assertOwnerOrAdmin } from '../auth/authorization.js';
import { listOrdersQuery, orderIdParams, orderItems } from './orders.schemas.js';

// get order by ID
export const getOrderById = async (req: Request, res: Response) => {
  // parse and validate the order ID from the request parameters
  const { orderId } = parseOrThrow(orderIdParams, req.params);
  const order = await getOrderByIdService(orderId);
  if (!order) {
    throw new AppError(404, 'NOT_FOUND', 'Order not found');
  }
  // why we need to assert owner or admin: to ensure that only the user who owns the order or an admin can access the order details
  assertOwnerOrAdmin(getAuthUser(req), order.userId);
  res.status(200).json(order);
};

export const getOrderList = async (req: Request, res: Response) => {
  // get the authenticated user's ID from the request object
  const { userId } = getAuthUser(req);
  const { limit, offset } = parseOrThrow(listOrdersQuery, req.query);
  // why we need to pass userId: to fetch only the orders belonging to the authenticated user
  const orders = await getOrderListService(userId, limit, offset);
  res.status(200).json(orders);
};

export const placeOrder = async (req: Request, res: Response) => {
  const { userId } = getAuthUser(req);
  const idempotencyKey = req.headers['idempotency-key'] as string;
  if (!idempotencyKey) {
    throw new AppError(400, 'IDEMPOTENCY_KEY_INVALID', 'Idempotency key is required');
  }
  const input = parseOrThrow(orderItems, req.body);
  const result = await placeOrderService(userId, idempotencyKey, input);
  res.setHeader('Idempotent-Replayed', String(result.replayed));
  res.status(result.status).json(result.body);
};
