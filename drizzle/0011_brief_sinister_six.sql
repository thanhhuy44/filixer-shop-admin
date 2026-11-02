CREATE TYPE "public"."payment_provider" AS ENUM('cod', 'bank_transfer', 'vnpay');--> statement-breakpoint
CREATE TYPE "public"."shipping_rate_type" AS ENUM('flat', 'price_based', 'weight_based');--> statement-breakpoint
CREATE TABLE "payment_methods" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"provider" "payment_provider" NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"is_enabled" boolean DEFAULT false NOT NULL,
	"settings_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_methods_provider_unique" UNIQUE("provider")
);
--> statement-breakpoint
CREATE TABLE "shipping_rates" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"zone_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "shipping_rate_type" NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"min_value" numeric(12, 2),
	"max_value" numeric(12, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipping_rates_price_non_negative" CHECK ("shipping_rates"."price" >= 0),
	CONSTRAINT "shipping_rates_min_value_non_negative" CHECK ("shipping_rates"."min_value" IS NULL OR "shipping_rates"."min_value" >= 0),
	CONSTRAINT "shipping_rates_range_valid" CHECK ("shipping_rates"."min_value" IS NULL OR "shipping_rates"."max_value" IS NULL OR "shipping_rates"."max_value" >= "shipping_rates"."min_value"),
	CONSTRAINT "shipping_rates_flat_no_thresholds" CHECK ("shipping_rates"."type" != 'flat' OR ("shipping_rates"."min_value" IS NULL AND "shipping_rates"."max_value" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "shipping_zones" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"countries" text[] DEFAULT ARRAY['VN']::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tax_rates" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"rate" numeric(5, 4) NOT NULL,
	"country" varchar(2) DEFAULT 'VN' NOT NULL,
	"province" text,
	"is_compound" boolean DEFAULT false NOT NULL,
	"is_inclusive" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tax_rates_rate_valid_range" CHECK ("tax_rates"."rate" >= 0 AND "tax_rates"."rate" <= 1.0000)
);
--> statement-breakpoint
ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_zone_id_shipping_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."shipping_zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shipping_rates_zone_id_idx" ON "shipping_rates" USING btree ("zone_id");--> statement-breakpoint
CREATE INDEX "tax_rates_country_province_idx" ON "tax_rates" USING btree ("country","province");