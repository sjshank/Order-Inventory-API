CREATE TABLE "entra_identities" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" varchar(64) NOT NULL,
	"object_id" varchar(64) NOT NULL,
	"warehouse_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "idempotency_keys" ALTER COLUMN "request_status" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "entra_identities_tid_oid_uq" ON "entra_identities" USING btree ("tenant_id","object_id");