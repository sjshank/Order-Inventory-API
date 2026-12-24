import type { InventoryItem, InventoryRepository } from './models.js';
import { inventoryRepository as drizzleInventoryRepository } from './inventory.repository.js';
import { getCache, setCache } from '../../lib/cache.js';
import { cacheRedis } from '../../lib/redis.js';

const INVENTORY_TTL_SECONDS = 30;
// why v1: to version the cache key, allowing future changes to the cache structure without conflicting with existing keys
const inventorKey = (productId: string) => `inventory:v1:${productId}`;

export const inventoryService = (
  inventoryRepository: InventoryRepository = drizzleInventoryRepository,
) => {
  const getInventoryByProductId = async (productId: string) => {
    const cacheKey = inventorKey(productId);
    const cached = await getCache<InventoryItem>(cacheKey);
    if (cached) return cached;
    const inventoryItem = await inventoryRepository.getInventoryByProductId(productId);
    if (inventoryItem) await setCache(cacheKey, inventoryItem, INVENTORY_TTL_SECONDS);
    return inventoryItem;
  };

  const updateInventory = async (
    productId: string,
    quantityOnHand: number,
    expectedVersion: number,
  ) => {
    const updatedInventory = await inventoryRepository.updateInventory(
      productId,
      quantityOnHand,
      expectedVersion,
    );
    // what we are doing here is invalidating the cache for the updated product to ensure consistency
    // instead of updating the cache directly, we remove the stale cache entry so that the next read will fetch fresh data
    if (updatedInventory) await cacheRedis.del(inventorKey(productId)).catch(() => {});
    return updatedInventory;
  };

  return {
    getInventoryByProductId,
    updateInventory,
  };
};

export const { getInventoryByProductId, updateInventory } = inventoryService();
