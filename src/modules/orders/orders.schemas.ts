import z from 'zod';

export const orderIdParams = z.object({ orderId: z.uuid() }).strict();
export const listOrdersQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(10),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();
export const idempotencyKeyHeader = z.string().trim().min(1).max(255);

export const orderItems = z
  .object({
    items: z.array(
      z.object({
        productId: z.uuid(),
        quantity: z.number().int().min(1),
      }),
    ),
  })
  .meta({ id: 'PlaceOrderRequest' });

export const orderItemResponse = z
  .object({
    id: z.uuid(),
    orderId: z.uuid(),
    productId: z.uuid(),
    quantity: z.number().int(),
    unitPriceCents: z.number().int(),
  })
  .meta({ id: 'OrderItem' });

export const orderSummaryResponse = z
  .object({
    id: z.uuid(),
    userId: z.uuid(),
    status: z.enum(['pending', 'paid', 'cancelled']),
    totalCents: z.number().int(),
  })
  .meta({ id: 'OrderSummary' });

export const orderResponse = orderSummaryResponse
  .extend({ items: z.array(orderItemResponse) })
  .meta({ id: 'Order' });

export const placeOrderBody = z.object({
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().min(1),
      }),
    )
    .min(1)
    .max(50)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, {
      error: 'Each productId may appear only once',
    }),
});

export type ListOrdersQueryInput = z.infer<typeof listOrdersQuery>;
export type PlaceOrderInput = z.infer<typeof placeOrderBody>;
