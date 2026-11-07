CREATE TYPE "public"."banner_placement" AS ENUM('home_hero', 'category_top', 'cart_drawer');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'scheduled', 'active', 'ended');--> statement-breakpoint
CREATE TABLE "campaign_banners" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"title" text NOT NULL,
	"desktop_image_url" text NOT NULL,
	"mobile_image_url" text,
	"target_url" text NOT NULL,
	"placement" "banner_placement" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_banners_date_range_valid" CHECK ("campaign_banners"."ends_at" is null or "campaign_banners"."starts_at" is null or "campaign_banners"."ends_at" >= "campaign_banners"."starts_at"),
	CONSTRAINT "campaign_banners_position_non_negative" CHECK ("campaign_banners"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "campaign_status" DEFAULT 'draft' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"budget" numeric(12, 2),
	"utm_source" text DEFAULT 'shop_admin' NOT NULL,
	"utm_campaign" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaigns_budget_non_negative" CHECK ("campaigns"."budget" is null or "campaigns"."budget" >= 0),
	CONSTRAINT "campaigns_date_range_valid" CHECK ("campaigns"."ends_at" is null or "campaigns"."ends_at" >= "campaigns"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "campaign_banners" ADD CONSTRAINT "campaign_banners_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_banners_campaign_id_idx" ON "campaign_banners" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "campaign_banners_placement_idx" ON "campaign_banners" USING btree ("placement");--> statement-breakpoint
CREATE INDEX "campaign_banners_is_active_idx" ON "campaign_banners" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "campaign_banners_position_idx" ON "campaign_banners" USING btree ("position");--> statement-breakpoint
CREATE INDEX "campaigns_status_idx" ON "campaigns" USING btree ("status");--> statement-breakpoint
CREATE INDEX "campaigns_starts_at_idx" ON "campaigns" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "campaigns_created_at_idx" ON "campaigns" USING btree ("created_at");