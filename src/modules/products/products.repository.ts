import { asc } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { inventoryItems, products } from '../../db/schema.js';
import type { ProductRepository } from './models.js';
import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../errors/app-error.js';

export const productRepository: ProductRepository = {
  async getProductList(limit: number, offset: number) {
    // why not db.query? Because db.query is used for more complex queries, while db.select is specifically for selecting records from a table.
    return db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        priceCents: products.priceCents,
      })
      .from(products)
      .orderBy(asc(products.sku))
      .limit(limit)
      .offset(offset);
  },

  // Create a new product and initialize its inventory quantity
  async createProduct(input) {
    try {
      // why db.transaction? Because we need to ensure that both the product creation and inventory initialization happen atomically. If either operation fails, the transaction will roll back.
      // why not db.insert directly? Because we need both the product creation and inventory initialization to succeed together. Using a transaction ensures atomicity.
      return await db.transaction(async (tx) => {
        // Insert the new product into the products table and get the created product back. This ensures we have the product ID for initializing the inventory.
        const [createdProduct] = await tx
          .insert(products)
          .values({
            sku: input.sku,
            name: input.name,
            priceCents: input.priceCents,
          })
          .returning({
            id: products.id,
            sku: products.sku,
            name: products.name,
            priceCents: products.priceCents,
          });
        if (!createdProduct) {
          throw new Error('Failed to create product');
        }
        // why tx.insert? Because we are inside a transaction, we need to use the transaction object to perform the insert. This ensures that the inventory initialization is part of the same atomic operation as the product creation.
        await tx.insert(inventoryItems).values({
          productId: createdProduct.id,
          quantityOnHand: input.initialQuantity,
        });
        return createdProduct;
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new AppError(409, 'SKU_EXISTS', `SKU ${input.sku} already exists`);
      throw error;
    }
  },
};
