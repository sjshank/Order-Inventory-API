import z from 'zod';
import { AppError } from '../errors/app-error.js';

// Cursor payload schema for pagination
// why we need a cursor payload: to uniquely identify the position in a paginated list and ensure consistent pagination results
const cursorPayload = z
  .object({
    sortKey: z.string().min(1),
    id: z.uuid(),
  })
  .strict();
export type Cursor = z.infer<typeof cursorPayload>;

// why we need encodeCursor: to convert the cursor object into a string that can be safely used in URLs
export const encodeCursor = (cursor: Cursor): string => {
  const json = JSON.stringify(cursor);
  return Buffer.from(json).toString('base64url');
};

// why we need decodeCursor: to convert the encoded cursor string back into a cursor object and validate it against the schema
export const decodeCursor = (encoded: string): Cursor => {
  try {
    return cursorPayload.parse(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')));
  } catch {
    throw new AppError(400, 'INVALID_CURSOR', 'Cursor is invalid');
  }
};
