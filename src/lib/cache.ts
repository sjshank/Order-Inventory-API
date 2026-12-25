import { logger } from './logger.js';
import { cacheRedis } from './redis.js';

// how it works
// 1. Attempt to get the cached value for the given key from Redis.
// 2. If no cached value is found, return null.
// 3. If a cached value is found, parse it from JSON and return it.
// 4. If any error occurs during the process, log a warning with the error and key.
export const getCache = async <T>(key: string): Promise<T | null> => {
  try {
    const cached = await cacheRedis.get(key);
    if (!cached) return null;
    return JSON.parse(cached) as T;
  } catch (err) {
    logger.warn({ err, key }, `Error getting cache for key ${key}:`);
    return null;
  }
};

// what are we doing here is setting a cache key with an optional expiration time in seconds. If ttlSeconds is provided, the cache will expire after that duration; otherwise, it will persist indefinitely.
// how it works
// 1. Convert the value to a JSON string.
// 2. If ttlSeconds is provided, set the cache with an expiration time using the 'EX' option.
// 3. If ttlSeconds is not provided, set the cache without an expiration time.
// 4. If any error occurs during the process, log a warning with the error and key.
export const setCache = async (key: string, value: unknown, ttlSeconds?: number): Promise<void> => {
  try {
    const stringValue = JSON.stringify(value);
    if (ttlSeconds) {
      // set the cache with an expiration time in seconds
      // what is EX
      // EX sets the expiration time in seconds for the cache key
      await cacheRedis.set(key, stringValue, 'EX', ttlSeconds);
    } else {
      // set the cache without an expiration time
      await cacheRedis.set(key, stringValue);
    }
  } catch (err) {
    logger.warn({ err, key }, `Error setting cache for key ${key}:`);
  }
};

// Removes a cache key so the next read goes back to the source of truth. Errors are logged, not thrown, matching getCache and setCache.
export const deleteCache = async (key: string): Promise<void> => {
  try {
    await cacheRedis.del(key);
  } catch (err) {
    logger.warn({ err, key }, `Error deleting cache for key ${key}:`);
  }
};
