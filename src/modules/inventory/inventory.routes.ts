import express from 'express';
import { authenticate, requireRole } from '../../middleware/authenticate.js';
import { adjustInventory, getInventory } from './inventory.controller.js';

const inventoryRouter = express.Router();

inventoryRouter.use(authenticate, requireRole('admin'));

// get inventory by product ID
inventoryRouter.get('/:productId', getInventory);

// update inventory for a product
inventoryRouter.patch('/:productId', adjustInventory);

export default inventoryRouter;
