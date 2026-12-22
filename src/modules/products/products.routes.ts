import express from 'express';
import { createNewProduct, getProductList } from './products.controller.js';
import { authenticate, requireRole } from '../../middleware/authenticate.js';

const productsRouter = express.Router();

// Retrieves a paginated list of products
productsRouter.get('/', getProductList);

// Creates a new product (admin only)
// Requires authentication and admin role to create a new product
productsRouter.post('/', authenticate, requireRole('admin'), createNewProduct);

export default productsRouter;
