// Database client setup for PostgreSQL using pg and Drizzle ORM
// This file sets up the PostgreSQL client using the pg library and integrates it with Drizzle ORM for database operations.
// It exports the connection pool and the Drizzle ORM client for use in other parts of the application.
// It also handles connection errors and logs them using the application's logger.
// is this file necessary for setting up the database connection and ORM integration? Yes, it centralizes the database setup and provides a single point of configuration for the connection pool and ORM client.
// how many times it will called? The connection pool will manage multiple connections and reuse them, so the client setup code will typically be called once, and the pool will handle subsequent database interactions.

import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

// Initialize PostgreSQL connection pool and Drizzle ORM client
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10, // maximum number of clients in the pool
  idleTimeoutMillis: 30_000, // close idle clients after 30 seconds
  connectionTimeoutMillis: 5_000, // return an error after 5 seconds if connection could not be established
  statement_timeout: 10000, // maximum time in milliseconds a statement can run before being aborted
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected error on idle client');
});

// Initialize Drizzle ORM client with the PostgreSQL connection pool and schema
export const db = drizzle(pool, { schema });
