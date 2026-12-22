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

export interface OrderRepository {
  getOrderById(orderId: string): Promise<Order | undefined>;
  getOrderList(userId: string, limit: number, offset: number): Promise<OrderWithoutItems[]>;
  //placeOrder(order: Order): Promise<Order>;
}
