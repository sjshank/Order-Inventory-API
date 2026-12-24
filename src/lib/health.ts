import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { cacheRedis } from './redis.js';

// why we need a timeout for health checks
// Health checks should not hang indefinitely, so we set a maximum time to wait for them to complete.
const CHECK_TIMEOUT_MS = 1000; // Maximum time to wait for health check before timing out

// Wraps a promise with a timeout. If the promise does not resolve within the specified time, it rejects with an error.
// what if we don't set a timeout for health checks?
// In that case, a slow or unresponsive service could cause the health check to hang indefinitely, potentially affecting the overall system's health monitoring.
const withTimeout = <T>(promise: Promise<T>): Promise<T> =>
  // why promise.race?
  // We use Promise.race to race the original promise against a timeout promise.
  // If the original promise resolves first, we get its result.
  // If the timeout promise rejects first, we get a timeout error.
  Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => {
        reject(new Error('health check timed out'));
      }, CHECK_TIMEOUT_MS).unref(),
    ),
  ]);

// Represents the status of a health check, either 'up' or 'down'.
export type CheckStatus = 'up' | 'down';

// Checks the health of the database by executing a simple query.
// Returns 'up' if the query succeeds within the timeout, otherwise 'down'.
export const checkDatabase = async (): Promise<CheckStatus> => {
  try {
    await withTimeout(db.execute(sql`select 1`));
    return 'up';
  } catch {
    return 'down';
  }
};

// Checks the health of the Redis cache by sending a PING command.
// Returns 'up' if the PING succeeds within the timeout, otherwise 'down'.
export const checkRedis = async (): Promise<CheckStatus> => {
  try {
    await withTimeout(cacheRedis.ping());
    return 'up';
  } catch {
    return 'down';
  }
};
