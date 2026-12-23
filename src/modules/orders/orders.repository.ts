import { eq, desc, and, lte, inArray, sql, gte } from 'drizzle-orm';
import { db } from '../../db/client.js';
import type { OrderRepository } from './model.js';
import {
  idempotencyKeys,
  inventoryItems,
  orderItems,
  orders,
  outboxEvents,
  products,
} from '../../db/schema.js';
import { createHash } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

const sortByProduct = <T extends { productId: string }>(items: T[]) =>
  [...items].sort((a, b) => a.productId.localeCompare(b.productId));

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

  async placeOrder(userId, idempotencyKey, input) {
    const requestHash = createHash('sha256')
      .update(JSON.stringify(sortByProduct(input.items)))
      .digest('hex');

    return db.transaction(async (tx) => {
      const now = new Date();

      // delete expired idempotency keys for this user and key combination
      await tx
        .delete(idempotencyKeys)
        // only delete keys that have expired
        .where(
          and(
            eq(idempotencyKeys.userId, userId),
            eq(idempotencyKeys.key, idempotencyKey),
            lte(idempotencyKeys.expiresAt, now),
          ),
        );

      // attempt to claim the idempotency key for this request
      // try to insert a new idempotency key record; if it already exists, do nothing
      const claimed = await tx
        .insert(idempotencyKeys)
        .values({
          userId,
          key: idempotencyKey,
          requestHash,
          expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
        })
        .onConflictDoNothing()
        .returning({ key: idempotencyKeys.key });

      // if no rows were inserted, it means the key was already claimed
      // fetch the existing idempotency key record to determine its status
      if (claimed.length === 0) {
        const [existing] = await tx
          .select()
          .from(idempotencyKeys)
          .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, idempotencyKey)));
        if (!existing) throw new AppError(409, 'REQUEST_IN_PROGRESS', 'Retry the request shortly');
        if (existing.requestHash !== requestHash) {
          throw new AppError(
            422,
            'IDEMPOTENCY_KEY_REUSED',
            'This Idempotency-Key was already used with a different request body',
          );
        }
        return {
          status: existing.requestStatus ?? 201,
          body: existing.responseBody,
          replayed: true,
        };
      }

      const productIds = input.items.map((i) => i.productId);
      const priceRows = await tx
        .select({ id: products.id, priceCents: products.priceCents })
        .from(products)
        .where(inArray(products.id, productIds));
      const priceById = new Map<string, number>(priceRows.map((p) => [p.id, p.priceCents]));

      const lines = sortByProduct(input.items).map((item) => {
        const unitPriceCents = priceById.get(item.productId);
        if (unitPriceCents === undefined) {
          throw new AppError(404, 'PRODUCT_NOT_FOUND', `Product ${item.productId} does not exist`);
        }
        return { productId: item.productId, quantity: item.quantity, unitPriceCents };
      });

      for (const line of lines) {
        const reserved = await tx
          .update(inventoryItems)
          .set({
            quantityOnHand: sql`${inventoryItems.quantityOnHand} - ${line.quantity}`,
            version: sql`${inventoryItems.version} + 1`,
          })
          .where(
            and(
              eq(inventoryItems.productId, line.productId),
              gte(inventoryItems.quantityOnHand, line.quantity),
            ),
          )
          .returning({ productId: inventoryItems.productId });
        if (reserved.length === 0) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Not enough stock for product ${line.productId}`,
          );
        }
      }

      const totalCents = lines.reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
      const [order] = await tx.insert(orders).values({ userId, totalCents }).returning();
      if (!order) throw new Error('Order insert returned no row');
      await tx.insert(orderItems).values(lines.map((l) => ({ orderId: order.id, ...l })));

      // 5. Outbox event in the same transaction.
      await tx.insert(outboxEvents).values({
        aggregateType: 'order',
        aggregateId: order.id,
        eventType: 'order.placed',
        payload: { orderId: order.id, userId, totalCents, items: lines },
      });

      const body = {
        id: order.id,
        status: order.status,
        totalCents,
        createdAt: order.createdAt.toISOString(),
        items: lines,
      };
      await tx
        .update(idempotencyKeys)
        .set({ requestStatus: 201, responseBody: body })
        .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, idempotencyKey)));

      return { status: 201, body, replayed: false };
    });
  },
};
