import { eq, and, sql } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { inventoryItems } from '../../db/schema.js';
import type { InventoryRepository } from './models.js';
import { AppError } from '../../errors/app-error.js';

// Inventory repository implementation using Drizzle ORM
export const inventoryRepository: InventoryRepository = {
  // Fetch inventory item by product ID
  // why product ID is used to fetch inventory item
  // Because each inventory item is uniquely identified by its product ID
  // This ensures that we can always retrieve the correct inventory item for a given product.
  async getInventoryByProductId(productId: string) {
    const [result] = await db
      .select({
        productId: inventoryItems.productId,
        quantityOnHand: inventoryItems.quantityOnHand,
        version: inventoryItems.version,
      })
      .from(inventoryItems)
      .where(eq(inventoryItems.productId, productId))
      .limit(1);

    return result;
  },

  // Update inventory item by product ID with optimistic concurrency control
  // The expectedVersion ensures that we only update the inventory if it hasn't been modified by someone else since we last fetched it.
  async updateInventory(productId: string, quantityOnHand: number, expectedVersion: number) {
    const [updated] = await db
      .update(inventoryItems)
      .set({ quantityOnHand, version: sql`${inventoryItems.version} + 1` })
      // Only update the inventory if the current version matches the expected version
      .where(
        and(eq(inventoryItems.productId, productId), eq(inventoryItems.version, expectedVersion)),
      )
      .returning({
        productId: inventoryItems.productId,
        quantityOnHand: inventoryItems.quantityOnHand,
        version: inventoryItems.version,
      });
    if (updated) return updated;
    // If no rows were updated, it means either the inventory item doesn't exist or the version conflict occurred
    const current = await this.getInventoryByProductId(productId);
    if (!current) throw new AppError(404, 'NOT_FOUND', 'Inventory item not found');
    throw new AppError(409, 'VERSION_CONFLICT', 'Inventory was changed by someone else', {
      currentVersion: current.version,
    });
  },
};
