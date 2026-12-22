import { paginationQuery, parseOrThrow } from '../../lib/validate.js';
import type { Request, Response } from 'express';
import { listProducts, createProduct } from './products.service.js';
import { createProductBody } from './models.js';

// Retrieves a paginated list of products from the service layer and returns it as JSON.
export const getProductList = async (req: Request, res: Response) => {
  const { limit, offset } = parseOrThrow(paginationQuery, req.query);
  res.status(200).json(await listProducts(limit, offset));
};

// Creates a new product using the service layer and returns the created product as JSON.
export const createNewProduct = async (req: Request, res: Response) => {
  const input = parseOrThrow(createProductBody, req.body);
  res.status(201).json(await createProduct(input));
};
