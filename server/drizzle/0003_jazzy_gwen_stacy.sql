CREATE TABLE "player_friends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"friend_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "elo_rating" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "peak_elo_rating" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "push_token" text;--> statement-breakpoint
ALTER TABLE "player_friends" ADD CONSTRAINT "player_friends_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_friends" ADD CONSTRAINT "player_friends_friend_id_players_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_player_friends_pair" ON "player_friends" USING btree ("player_id","friend_id");--> statement-breakpoint
CREATE INDEX "idx_player_friends_player_id" ON "player_friends" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "idx_players_elo_rating" ON "players" USING btree ("elo_rating");