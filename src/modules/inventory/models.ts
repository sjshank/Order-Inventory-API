import z from 'zod';

export const updateInventoryBody = z
  .object({
    quantityOnHand: z.number().int().min(0),
    expectedVersion: z.number().int().min(1),
  })
  .meta({ id: 'UpdateInventoryRequest' });

export const inventoryProductParams = z.object({ productId: z.uuid() }).strict();

export const inventoryItemResponse = z
  .object({
    productId: z.uuid(),
    quantityOnHand: z.number().int(),
    version: z.number().int(),
  })
  .meta({ id: 'InventoryItem' });

export interface InventoryItem {
  productId: string;
  quantityOnHand: number;
  version: number;
}

export interface InventoryRepository {
  getInventoryByProductId(productId: string): Promise<InventoryItem | undefined>;
  updateInventory(
    productId: string,
    quantityOnHand: number,
    expectedVersion: number,
  ): Promise<InventoryItem | undefined>;
}
