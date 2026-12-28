ALTER TABLE "event" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "removed_by" text;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_removed_by_user_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;