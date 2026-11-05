ALTER TABLE "discounts" ALTER COLUMN "code" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "discounts" ADD COLUMN "is_automatic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "discounts_is_automatic_idx" ON "discounts" USING btree ("is_automatic");--> statement-breakpoint
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_code_xor_automatic" CHECK (("discounts"."is_automatic" and "discounts"."code" is null) or (not "discounts"."is_automatic" and "discounts"."code" is not null));