import { z } from 'zod';

export interface Product {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
}
export const createProductBody = z
  .object({
    sku: z.string().trim().min(1).max(64),
    name: z.string().min(1),
    priceCents: z.number().int().min(0),
    initialQuantity: z.number().int().min(0),
  })
  .meta({ id: 'CreateProductRequest' });

export const productResponse = z
  .object({
    id: z.uuid(),
    sku: z.string(),
    name: z.string(),
    priceCents: z.number().int(),
  })
  .meta({ id: 'Product' });

export type CreateProductInput = z.infer<typeof createProductBody>;

export interface ProductRepository {
  getProductList(limit: number, offset: number): Promise<Product[]>;
  createProduct(product: CreateProductInput): Promise<Product>;
}
