import type { OrderRepository } from './model.js';
import { orderRepository as drizzleOrderRepository } from './orders.repository.js';

export const orderService = (orderRepository: OrderRepository = drizzleOrderRepository) => {
  const getOrderById = async (orderId: string) => {
    return await orderRepository.getOrderById(orderId);
  };
  const getOrderList = async (userId: string, limit: number, offset: number) => {
    return await orderRepository.getOrderList(userId, limit, offset);
  };
  return {
    getOrderById,
    getOrderList,
  };
};

export const { getOrderById, getOrderList } = orderService();
