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
