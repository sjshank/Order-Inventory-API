import * as z from 'zod';

// Shared response schemas used by every route's OpenAPI registration.
// Mirrors the envelope written by middleware/error-handler.ts.
export const errorResponse = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
      requestId: z.string().optional(),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'Standard error envelope' });

// Content block for error responses in route registrations.
export const errorContent = { 'application/json': { schema: errorResponse } };

// Shared response body for login and refresh.
export const tokenResponseSchema = z
  .object({
    accessToken: z.string(),
    tokenType: z.literal('Bearer'),
    expiresIn: z.string(),
  })
  .meta({ id: 'TokenResponse' });
