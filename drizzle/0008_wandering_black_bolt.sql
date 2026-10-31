CREATE TYPE "public"."discount_applies_to" AS ENUM('all_products', 'specific_collections', 'specific_products');--> statement-breakpoint
CREATE TYPE "public"."discount_min_requirement" AS ENUM('none', 'minimum_amount', 'minimum_quantity');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed_amount', 'free_shipping');--> statement-breakpoint
CREATE TABLE "discount_usage_records" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"discount_id" uuid NOT NULL,
	"customer_id" uuid,
	"customer_email" text,
	"order_id" uuid,
	"amount_subtotal" numeric(12, 2) NOT NULL,
	"amount_discounted" numeric(12, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discounts" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"code" text NOT NULL,
	"type" "discount_type" NOT NULL,
	"value" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"applies_to" "discount_applies_to" DEFAULT 'all_products' NOT NULL,
	"target_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"min_requirement_type" "discount_min_requirement" DEFAULT 'none' NOT NULL,
	"min_requirement_value" numeric(12, 2) DEFAULT '0.00',
	"usage_limit_total" integer,
	"usage_limit_per_customer" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"start_date" timestamp DEFAULT now() NOT NULL,
	"end_date" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "discount_usage_records" ADD CONSTRAINT "discount_usage_records_discount_id_discounts_id_fk" FOREIGN KEY ("discount_id") REFERENCES "public"."discounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage_records" ADD CONSTRAINT "discount_usage_records_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discount_usage_discount_id_idx" ON "discount_usage_records" USING btree ("discount_id");--> statement-breakpoint
CREATE INDEX "discount_usage_customer_id_idx" ON "discount_usage_records" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "discount_usage_customer_email_idx" ON "discount_usage_records" USING btree ("customer_email");--> statement-breakpoint
CREATE UNIQUE INDEX "discounts_code_lower_unique" ON "discounts" USING btree (lower("code"));--> statement-breakpoint
CREATE INDEX "discounts_is_active_idx" ON "discounts" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "discounts_start_date_idx" ON "discounts" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "discounts_end_date_idx" ON "discounts" USING btree ("end_date");