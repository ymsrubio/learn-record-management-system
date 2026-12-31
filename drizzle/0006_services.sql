CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`appointment_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`description` text NOT NULL,
	`amount_centavos` integer NOT NULL,
	`recorded_by` text NOT NULL,
	`recorded_at` integer NOT NULL,
	`crossed_out_by` text,
	`crossed_out_at` integer,
	`crossed_out_reason` text,
	CONSTRAINT "services_amount_check" CHECK("services"."amount_centavos" >= 0),
	CONSTRAINT "services_crossed_out_check" CHECK(("services"."crossed_out_at" IS NULL) = ("services"."crossed_out_by" IS NULL) AND ("services"."crossed_out_at" IS NULL) = ("services"."crossed_out_reason" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `services_appointment_idx` ON `services` (`appointment_id`);