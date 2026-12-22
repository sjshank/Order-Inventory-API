import { z, type ZodType } from 'zod';
import { AppError } from '../errors/app-error.js';

// Utility function to parse and validate data against a Zod schema, throwing an AppError if validation fails.
export const parseOrThrow = <T>(schema: ZodType<T>, data: unknown): T => {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid input data',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
};

// Zod schema for validating pagination query parameters (limit and offset).
export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(10),
  offset: z.coerce.number().int().min(0).default(0),
});
