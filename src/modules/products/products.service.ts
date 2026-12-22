import type { CreateProductInput, ProductRepository } from './models.js';
import { productRepository as drizzleProductRepository } from './products.repository.js';

export const ProductsService = (
  productRepository: ProductRepository = drizzleProductRepository,
) => {
  const listProducts = async (limit: number, offset: number) => {
    // Implement the logic to fetch and return the list of products from the database.
    return productRepository.getProductList(limit, offset);
  };

  const createProduct = async (input: CreateProductInput) => {
    return productRepository.createProduct(input);
  };

  return {
    listProducts,
    createProduct,
  };
};

export const { listProducts, createProduct } = ProductsService();
