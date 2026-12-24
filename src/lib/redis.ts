import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const connections = new Set<Redis>();

// what we are doing here is creating a Redis connection with a specific name and storing it in a set for later reference. This allows us to manage multiple Redis connections efficiently.
export const createRedis = (name: string, { forQueue = false } = {}) => {
  const redis = new Redis(env.REDIS_URL, {
    connectionName: name,
    // if this connection is for a queue, we don't want to limit retries
    maxRetriesPerRequest: forQueue ? null : 3,
    // cache commands fail fast when Redis is down, so callers can fall back to Postgres instead of waiting
    enableOfflineQueue: forQueue,
    commandTimeout: forQueue ? undefined : 1000,
  });
  connections.add(redis);
  // listen for error events on the Redis connection and log them using the provided logger
  redis.on('error', (err) => {
    logger.error({ err, connection: name }, `Redis connection error for ${name}:`);
  });
  return redis;
};

// waitUntilReady resolves once the connection is ready, or after timeoutMs. It lets startup-time commands wait for the connection instead of failing.
export const waitUntilReady = (redis: Redis, timeoutMs = 1000) =>
  new Promise<void>((resolve, reject) => {
    if (redis.status === 'ready') {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      redis.off('ready', onReady);
      reject(new Error('Redis not ready'));
    }, timeoutMs);
    const onReady = () => {
      clearTimeout(timer);
      resolve();
    };
    redis.once('ready', onReady);
  });

// closeRedis closes all active Redis connections and clears the connection set.
export const closeRedis = async () => {
  // quit all Redis connections concurrently before clearing the set
  await Promise.all(Array.from(connections).map((redis) => redis.quit())); // quit() sends Redis the QUIT command
  connections.clear();
};

export const cacheRedis = createRedis('cache');
export const queueRedis = createRedis('queue', { forQueue: true });
