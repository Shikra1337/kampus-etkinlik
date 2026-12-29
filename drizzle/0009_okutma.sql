ALTER TABLE "ticket" ADD COLUMN "used_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "used_by" text;--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_used_by_user_id_fk" FOREIGN KEY ("used_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;