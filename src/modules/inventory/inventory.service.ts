import type { InventoryRepository } from './models.js';
import { inventoryRepository as drizzleInventoryRepository } from './inventory.repository.js';

export const inventoryService = (
  inventoryRepository: InventoryRepository = drizzleInventoryRepository,
) => {
  const getInventoryByProductId = async (productId: string) =>
    await inventoryRepository.getInventoryByProductId(productId);

  const updateInventory = (productId: string, quantityOnHand: number, expectedVersion: number) =>
    inventoryRepository.updateInventory(productId, quantityOnHand, expectedVersion);

  return {
    getInventoryByProductId,
    updateInventory,
  };
};

export const { getInventoryByProductId, updateInventory } = inventoryService();
