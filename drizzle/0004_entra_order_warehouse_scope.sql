ALTER TABLE "orders" ADD COLUMN "warehouse_id" uuid;--> statement-breakpoint
CREATE INDEX "orders_warehouse_created_idx" ON "orders" USING btree ("warehouse_id","created_at");