CREATE TABLE "club" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"poster_shape" text DEFAULT 'duz' NOT NULL,
	"poster_color" text DEFAULT 'mavi' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	CONSTRAINT "club_name_key_unique" UNIQUE("name_key")
);
--> statement-breakpoint
CREATE TABLE "club_member" (
	"club_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "club_member_club_id_user_id_pk" PRIMARY KEY("club_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "club_member" ADD CONSTRAINT "club_member_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_member" ADD CONSTRAINT "club_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_member_user_id_idx" ON "club_member" USING btree ("user_id");