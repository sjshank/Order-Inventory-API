import type { PlaceOrderInput } from './orders.schemas.js';

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  status: 'pending' | 'paid' | 'cancelled';
  totalCents: number;
}

export type OrderWithoutItems = Omit<Order, 'items'>;

export type PlaceOrderResult = { status: number; body: unknown; replayed: boolean };

export interface OrderRepository {
  getOrderById(orderId: string): Promise<Order | undefined>;
  getOrderList(userId: string, limit: number, offset: number): Promise<OrderWithoutItems[]>;
  placeOrder(
    userId: string,
    idempotencyKey: string,
    input: PlaceOrderInput,
  ): Promise<{ status: number; body: unknown; replayed: boolean }>;
}
