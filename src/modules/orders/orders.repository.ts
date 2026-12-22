import { eq, desc } from 'drizzle-orm';
import { db } from '../../db/client.js';
import type { OrderRepository } from './model.js';
import { orderItems, orders } from '../../db/schema.js';

export const orderRepository: OrderRepository = {
  async getOrderById(orderId: string) {
    // fetch the order by ID from the database
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
    if (!order) {
      return undefined;
    }
    // fetch the order items associated with the order from the database
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    return {
      ...order,
      items,
    };
  },

  async getOrderList(userId: string, limit: number, offset: number) {
    // fetch the list of orders for the specified user from the database
    return await db
      .select({
        id: orders.id,
        userId: orders.userId,
        status: orders.status,
        totalCents: orders.totalCents,
      })
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset(offset);
  },
};
