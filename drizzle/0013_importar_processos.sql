ALTER TABLE "projects" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "imported_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_imported_by_user_id_users_id_fk" FOREIGN KEY ("imported_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;