import express from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { getOrderById, getOrderList } from './orders.controller.js';

const ordersRouter = express.Router();
ordersRouter.use(authenticate);

// Retrieves a paginated list of products
ordersRouter.get('/:orderId', getOrderById);

// Creates a new product (admin only)
// Requires authentication and admin role to create a new product
ordersRouter.get('/', getOrderList);

export default ordersRouter;
