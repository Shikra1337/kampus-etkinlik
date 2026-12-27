CREATE TABLE "event" (
	"id" text PRIMARY KEY NOT NULL,
	"club_id" text NOT NULL,
	"created_by" text,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"place" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"capacity" integer NOT NULL,
	"poster_shape" text NOT NULL,
	"poster_color" text NOT NULL,
	"status" text DEFAULT 'taslak' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "event_ends_after_start" CHECK ("event"."ends_at" > "event"."starts_at"),
	CONSTRAINT "event_capacity_min" CHECK ("event"."capacity" >= 1)
);
--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_club_id_idx" ON "event" USING btree ("club_id");