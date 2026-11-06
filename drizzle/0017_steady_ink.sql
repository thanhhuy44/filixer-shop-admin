DROP INDEX "order_items_order_id_idx";--> statement-breakpoint
DROP INDEX "orders_customer_id_idx";--> statement-breakpoint
DROP INDEX "orders_status_idx";--> statement-breakpoint
CREATE INDEX "customer_notes_staff_id_idx" ON "customer_notes" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "discount_usage_discount_id_created_at_idx" ON "discount_usage_records" USING btree ("discount_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "discount_usage_discount_customer_idx" ON "discount_usage_records" USING btree ("discount_id","customer_id");--> statement-breakpoint
CREATE INDEX "discount_usage_order_id_idx" ON "discount_usage_records" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "inventory_adjustments_variant_id_created_at_idx" ON "inventory_adjustments" USING btree ("variant_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "inventory_adjustments_staff_id_idx" ON "inventory_adjustments" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "inventory_levels_location_updated_at_idx" ON "inventory_levels" USING btree ("location_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "order_items_order_id_quantity_idx" ON "order_items" USING btree ("order_id","quantity");--> statement-breakpoint
CREATE INDEX "orders_customer_id_created_at_idx" ON "orders" USING btree ("customer_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "orders_status_created_at_idx" ON "orders" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "orders_status_fulfillment_created_at_idx" ON "orders" USING btree ("status","fulfillment_status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "products_created_at_idx" ON "products" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "products_updated_at_idx" ON "products" USING btree ("updated_at" DESC NULLS LAST);