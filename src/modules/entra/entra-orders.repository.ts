import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { orderItems, orders } from '../../db/schema.js';

// Every query takes warehouseId from the stored identity, never from request input.
// That keeps the record filter server-side: a caller can only reach orders in their own warehouse.

export const listWarehouseOrders = (warehouseId: string, limit: number, offset: number) =>
  db
    .select({
      id: orders.id,
      userId: orders.userId,
      status: orders.status,
      totalCents: orders.totalCents,
    })
    .from(orders)
    .where(eq(orders.warehouseId, warehouseId))
    .orderBy(desc(orders.createdAt))
    .limit(limit)
    .offset(offset);

// Returns undefined when the order does not exist or belongs to another warehouse. The caller cannot tell which.
export const findWarehouseOrder = async (orderId: string, warehouseId: string) => {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.warehouseId, warehouseId)));
  if (!order) return undefined;
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return { ...order, items };
};
