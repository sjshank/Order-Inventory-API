import { metrics, SpanStatusCode, trace } from '@opentelemetry/api';
import { getCache, setCache } from '../../lib/cache.js';
import { cacheRedis } from '../../lib/redis.js';
import type { CreateProductInput, Product, ProductRepository } from './models.js';
import { productRepository as drizzleProductRepository } from './products.repository.js';

// Cache settings for the product list
const LIST_TTL_SECONDS = 60; // Time-to-live for the product list cache in seconds
const LIST_VERSION_KEY = 'products:list:version'; // Key for storing the version of the product list cache

// Telemetry: spans show each operation inside the request trace; the counter tracks cache results.
// These are no-ops when OpenTelemetry is not started, so they are safe in tests and local runs.
const tracer = trace.getTracer('products');
const cacheLookups = metrics
  .getMeter('products')
  .createCounter('products.cache.lookups', { description: 'Product list cache lookups by result' });

// what we are doing here is reading the current version of the product list cache. This helps in invalidating the cache when the list changes.
// If the key is missing (flushed or evicted), we seed it with a timestamp. A timestamp is larger than any version we have used before, so old cached pages can never match again.
// If Redis is unavailable we return null, and the caller skips the cache.
const seedListVersion = () => cacheRedis.set(LIST_VERSION_KEY, Date.now().toString(), 'NX');

const currentListVersion = async (): Promise<string | null> => {
  try {
    const version = await cacheRedis.get(LIST_VERSION_KEY);
    if (version) return version;
    // Seed the version if it was missing, ensuring that the cache key will be based on a fresh version.
    await seedListVersion();
    return await cacheRedis.get(LIST_VERSION_KEY);
  } catch {
    return null;
  }
};

export const ProductsService = (
  productRepository: ProductRepository = drizzleProductRepository,
) => {
  const listProducts = (limit: number, offset: number) =>
    tracer.startActiveSpan('products.list', async (span) => {
      try {
        span.setAttributes({ 'products.limit': limit, 'products.offset': offset });
        const version = await currentListVersion();
        // If Redis is down, go straight to the database.
        if (version === null) {
          span.setAttribute('cache.result', 'bypass');
          cacheLookups.add(1, { result: 'bypass' });
          return await productRepository.getProductList(limit, offset);
        }
        // Construct the cache key using the current list version, limit, and offset. This ensures that the cache is invalidated when the list changes.
        // why we added products:v1:list: is to version the cache key. If we ever change the structure of the cached product list, we can increment the version to invalidate old cache entries.
        const key = `products:v1:list:${version}:${limit.toString()}:${offset.toString()}`; // what can be key look like? Example: products:v1:list:0:10:0
        const cached = await getCache<Product[]>(key);
        if (cached) {
          span.setAttribute('cache.result', 'hit');
          cacheLookups.add(1, { result: 'hit' });
          return cached;
        }
        span.setAttribute('cache.result', 'miss');
        cacheLookups.add(1, { result: 'miss' });
        const products = await productRepository.getProductList(limit, offset);
        await setCache(key, products, LIST_TTL_SECONDS);
        return products;
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({ code: SpanStatusCode.ERROR, message: 'listProducts failed' });
        throw err;
      } finally {
        span.end();
      }
    });

  const createProduct = (input: CreateProductInput) =>
    tracer.startActiveSpan('products.create', async (span) => {
      try {
        const newProduct = await productRepository.createProduct(input);
        // Seed the version first. Without this, INCR on a missing key would start at 1 and could reuse an old version.
        // how it will increment? It will increment the value stored at LIST_VERSION_KEY in Redis by 1. This effectively changes the current list version, causing the cache key for the product list to change and invalidating the old cache entries.
        // expected look like: products:v1:list:1700000000000:10:0 after the version is incremented
        await seedListVersion().catch(() => {}); // Ensure the list version is seeded before incrementing it.
        // Increment the version of the product list cache to invalidate old cache entries. Fails open, so record whether it actually happened.
        const bumped = await cacheRedis.incr(LIST_VERSION_KEY).then(
          () => true,
          () => false,
        );
        span.setAttribute('products.version_bumped', bumped);
        return newProduct;
      } catch (err) {
        span.recordException(err as Error);
        span.setStatus({ code: SpanStatusCode.ERROR, message: 'createProduct failed' });
        throw err;
      } finally {
        span.end();
      }
    });

  return {
    listProducts,
    createProduct,
  };
};

export const { listProducts, createProduct } = ProductsService();
