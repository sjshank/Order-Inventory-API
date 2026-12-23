import type { OrderRepository } from './model.js';
import { orderRepository as drizzleOrderRepository } from './orders.repository.js';
import type { PlaceOrderInput } from './orders.schemas.js';

export const orderService = (orderRepository: OrderRepository = drizzleOrderRepository) => {
  const getOrderById = async (orderId: string) => {
    return await orderRepository.getOrderById(orderId);
  };
  const getOrderList = async (userId: string, limit: number, offset: number) => {
    return await orderRepository.getOrderList(userId, limit, offset);
  };
  const placeOrder = async (userId: string, idempotencyKey: string, input: PlaceOrderInput) => {
    return await orderRepository.placeOrder(userId, idempotencyKey, input);
  };
  return {
    getOrderById,
    getOrderList,
    placeOrder,
  };
};

export const { getOrderById, getOrderList, placeOrder } = orderService();
