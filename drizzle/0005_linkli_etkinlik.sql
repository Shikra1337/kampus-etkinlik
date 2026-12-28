ALTER TABLE "event" ADD COLUMN "visibility" text DEFAULT 'acik' NOT NULL;--> statement-breakpoint
ALTER TABLE "event" ADD COLUMN "link_code" text;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_link_code_unique" UNIQUE("link_code");--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_link_has_code" CHECK ("event"."visibility" <> 'linkle' or "event"."link_code" is not null);