CREATE TABLE "opportunity_alert_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "opportunity_alert_deliveries" ADD CONSTRAINT "opportunity_alert_deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_alert_deliveries" ADD CONSTRAINT "opportunity_alert_deliveries_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "opportunity_alert_deliveries_user_opp_idx" ON "opportunity_alert_deliveries" USING btree ("user_id","opportunity_id");--> statement-breakpoint
CREATE INDEX "opportunity_alert_deliveries_user_sent_idx" ON "opportunity_alert_deliveries" USING btree ("user_id","sent_at");