ALTER TABLE "opportunities" DROP CONSTRAINT "opportunities_has_channel";--> statement-breakpoint
ALTER TABLE "opportunities" ALTER COLUMN "deadline_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "apply_by_contact" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_has_channel" CHECK ("opportunities"."internal_selection_enabled" OR "opportunities"."external_url" IS NOT NULL OR "opportunities"."apply_by_contact");