import z from 'zod';
import { parseOrThrow } from '../../lib/validate.js';
import { getInventoryByProductId, updateInventory } from './inventory.service.js';
import type { Request, Response } from 'express';
import { AppError } from '../../errors/app-error.js';

const updateInventoryInputBody = z.object({
  quantityOnHand: z.number().int().min(0),
  expectedVersion: z.number().int().min(1),
});

// get inventory by product ID
export const getInventory = async (req: Request, res: Response) => {
  const productId = parseOrThrow(z.uuid(), req.params.productId);
  const inventory = await getInventoryByProductId(productId);
  if (inventory) {
    res.json(inventory);
  } else {
    throw new AppError(404, 'NOT_FOUND', 'Inventory not found');
  }
};

// what is adjust inventory? Adjust inventory allows updating the quantity on hand for a product while ensuring the version matches the expected version to prevent conflicts.
export const adjustInventory = async (req: Request, res: Response) => {
  const productId = parseOrThrow(z.uuid(), req.params.productId);
  const { expectedVersion, quantityOnHand } = parseOrThrow(updateInventoryInputBody, req.body);
  const inventory = await updateInventory(productId, quantityOnHand, expectedVersion);
  if (!inventory) {
    throw new AppError(409, 'VERSION_CONFLICT', 'Inventory was changed by someone else');
  }
  res.json(inventory);
};
