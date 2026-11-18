ALTER TABLE "student_profiles" ALTER COLUMN "email_alerts_enabled" SET DEFAULT false;--> statement-breakpoint
-- Quem se candidatou ganhou a linha com true sem ter optado (D56).
UPDATE "student_profiles" SET "email_alerts_enabled" = false;