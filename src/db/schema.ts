// This file defines the database schema for the order-inventory API
// how is the schema structured and what each part represents. design it
// The schema is structured with separate tables for users, products, inventory items, orders, and order items.
// Each table has a primary key, relevant columns, and constraints to ensure data integrity.
// Enums are used for fixed sets of values, such as order status.
// Audit columns are included in each table to track creation, updates, and versioning. They help maintain a history of changes and support concurrency control.

import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  unique,
  uuid,
  varchar,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// The primaryId function generates a UUIDv7 primary key column for tables. It ensures that the primary key is time-ordered and index-friendly.

const primaryId = () =>
  uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`);

// The auditColumns function generates standard auditing columns for tables, including createdAt, updatedAt, and version.
const auditColumns = () => ({
  // Standard auditing columns for tracking creation, updates, and versioning.
  // createdAt stores the timestamp when the record was created.
  // updatedAt stores the timestamp when the record was last updated.
  // version stores the version number of the record, useful for optimistic concurrency control.
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  version: integer('version').notNull().default(1),
});

// Enum for order status values. It defines the possible states an order can be in.
// pgEnum ? It is used to define PostgreSQL enum types, which are useful for storing a fixed set of values efficiently.
export const orderStatus = pgEnum('order_status', ['pending', 'paid', 'cancelled']);

export const userRole = pgEnum('user_role', ['admin', 'customer']);

// Users table definition. It stores information about the users of the system.
// pgTable ? It is used to define PostgreSQL tables with columns and constraints.
export const users = pgTable('users', {
  id: primaryId(),
  // varchar column for storing the user's email address. It has a maximum length of 255 characters and must be unique.
  email: varchar('email', { length: 255 }).notNull().unique(),
  role: userRole('role').notNull().default('customer'),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  ...auditColumns(),
});

// Products table definition. It stores information about the products available in the system.
// pgTable ? It is used to define PostgreSQL tables with columns and constraints.
export const products = pgTable(
  'products',
  {
    id: primaryId(),
    // varchar column for storing the product's SKU. It has a maximum length of 64 characters and must be unique.
    sku: varchar('sku', { length: 64 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    // Integer price in cents to avoid floating point issues.
    priceCents: integer('price_cents').notNull(),
    ...auditColumns(),
  },
  // Check constraint to ensure that the product price is non-negative.
  // sql ? It is used to write raw SQL expressions for defining constraints, such as the check constraint below.
  // products_price_nonneg ? It is the name of the check constraint that ensures the product price is non-negative.
  (t) => [check('products_price_nonneg', sql`${t.priceCents} >= 0`)],
);

export const inventoryItems = pgTable(
  'inventory_items',
  {
    // UUID column for storing the associated product ID. It is the primary key for this table and references the products table.
    // primaryKey ? It indicates that this column is the primary key for the table.
    // notNull ? It ensures that the column cannot have null values.
    // references ? It defines a foreign key relationship with the products table, with a restrict action on delete.
    productId: uuid('product_id')
      .primaryKey()
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantityOnHand: integer('quantity_on_hand').notNull(),
    ...auditColumns(),
  },
  // Check constraint to ensure that the inventory quantity is non-negative.
  // sql ? It is used to write raw SQL expressions for defining constraints, such as the check constraint below.
  // inventory_qty_nonneg ? It is the name of the check constraint that ensures the inventory quantity is non-negative.
  (t) => [check('inventory_qty_nonneg', sql`${t.quantityOnHand} >= 0`)],
);

export const orders = pgTable(
  'orders',
  {
    id: primaryId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    // Warehouse that owns the order. Nullable: orders placed before warehouse scoping existed have no warehouse.
    warehouseId: uuid('warehouse_id'),
    status: orderStatus('status').notNull().default('pending'),
    totalCents: integer('total_cents').notNull(),
    ...auditColumns(),
  },
  // Check constraint to ensure that the order total is non-negative.
  (t) => [
    check('orders_total_nonneg', sql`${t.totalCents} >= 0`),
    // Index to optimize queries filtering by user ID and creation date.
    // The index is defined below to improve query performance for common queries filtering by user ID and creation date.
    index('orders_user_created_idx').on(t.userId, t.createdAt),
    // Index for warehouse-scoped order lists, newest first.
    index('orders_warehouse_created_idx').on(t.warehouseId, t.createdAt),
  ],
);

// Table to store individual items within an order, including quantity and unit price.
export const orderItems = pgTable(
  'order_items',
  {
    id: primaryId(),
    // Foreign key to the orders table, indicating which order this item belongs to.
    orderId: uuid('order_id')
      .notNull()
      // Cascade delete ensures that when an order is deleted, its associated order items are also deleted.
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      // Restrict delete ensures that a product cannot be deleted if it is referenced by any order items.
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
  },
  (t) => [
    // Check constraint to ensure that the order item quantity is positive.
    check('order_items_qty_positive', sql`${t.quantity} > 0`),
    // Check constraint to ensure that the order item unit price is non-negative.
    check('order_items_unit_price_nonneg', sql`${t.unitPriceCents} >= 0`),
    // Unique constraint to ensure that each order has only one entry per product.
    unique('order_items_order_product_uq').on(t.orderId, t.productId),
  ],
);

// Table to store refresh tokens for users, including their expiration and revocation status.
// why are we storing refresh tokens in the database: Storing refresh tokens allows the server to manage token revocation and expiration, enhancing security.
// what if we don't store refresh tokens in the database: We would lose the ability to revoke tokens individually or in groups, reducing security control.
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: primaryId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // why we need familyId: It allows grouping refresh tokens into families, which can be useful for revoking all tokens in a family at once.
    // does it really require a family ID for each token? It depends on whether you want to support revoking tokens in groups.
    familyId: uuid('family_id').notNull(),
    // The token itself, stored as a hash for security reasons.
    token: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('refresh_tokens_family_idx').on(t.familyId),
    index('refresh_tokens_user_idx').on(t.userId),
  ],
);

// why do we need this table?
// This table ensures that repeated requests with the same idempotency key are handled idempotently, preventing duplicate processing of the same request.
// what we are storing & why ?
// We are storing the user ID, idempotency key, request hash, request status, response body, creation timestamp, and expiration timestamp.
// This information allows us to determine if a request with the same key has already been processed and to return the appropriate response without reprocessing the request.
// does it really require a separate table for idempotency keys?
// It depends on whether you want to persist idempotency information across server restarts and ensure consistent handling of repeated requests.
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: uuid('user_id')
      .notNull()
      // Cascade delete ensures that when a user is deleted, their associated idempotency keys are also deleted.
      .references(() => users.id, { onDelete: 'cascade' }),
    key: varchar('key', { length: 255 }).notNull(),
    // Hash of the request payload to ensure idempotency for identical requests.
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    // Status of the request (e.g., pending, completed, failed).
    requestStatus: integer('request_status'),
    // The response body of the request, stored as JSON for flexibility.
    // are we going to store huge response bodies? Consider the size and performance implications of storing large JSON objects in the database.
    // Consider compressing or truncating large response bodies if necessary to optimize storage and performance.
    responseBody: jsonb('response_body'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    // Composite primary key ensures uniqueness of idempotency keys per user.
    primaryKey({ columns: [t.userId, t.key] }),
    // Index on the expiration timestamp to efficiently query and clean up expired idempotency keys.
    index('idempotency_keys_expires_idx').on(t.expiresAt),
  ],
);

// why do we need an outbox events table?
// The outbox pattern is used to reliably publish events that correspond to changes in the database.
// By storing events in a dedicated table, we can ensure that events are not lost and can be processed asynchronously.
// The index on createdAt with a condition on publishedAt being NULL helps efficiently query unpublished events for processing.
// what events should be stored in the outbox table?
// Typically, these are domain events that represent significant changes in the system, such as order created, order updated, inventory adjusted, etc.
export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: primaryId(),
    aggregateId: uuid('aggregate_id').notNull(),
    aggregateType: varchar('aggregate_type', { length: 64 }).notNull(),
    eventType: varchar('event_type', { length: 128 }).notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => [
    index('outbox_events_aggregate_idx')
      .on(t.createdAt)
      .where(sql`${t.publishedAt} IS NULL`),
  ],
);

// The Entra identities table stores information about users authenticated via Entra.
// Each entry is uniquely identified by the combination of tenant ID and object ID.
// The warehouse ID links the identity to a specific warehouse, if applicable.
// The createdAt timestamp records when the identity was added to the system.
// why we need this table?
// This table is necessary to keep track of Entra-authenticated users and their association with warehouses.
// It allows the system to efficiently manage and query user identities, enforce uniqueness, and maintain a record of when identities were added.
export const entraIdentities = pgTable(
  'entra_identities',
  {
    id: primaryId(),
    tenantId: varchar('tenant_id', { length: 64 }).notNull(),
    objectId: varchar('object_id', { length: 64 }).notNull(),
    warehouseId: uuid('warehouse_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('entra_identities_tid_oid_uq').on(t.tenantId, t.objectId)],
);
