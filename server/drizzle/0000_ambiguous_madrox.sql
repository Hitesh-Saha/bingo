CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"room_code" text NOT NULL,
	"player1_id" text NOT NULL,
	"player1_name" text NOT NULL,
	"player1_avatar_color" text DEFAULT '#3B82F6' NOT NULL,
	"player2_id" text NOT NULL,
	"player2_name" text NOT NULL,
	"player2_avatar_color" text DEFAULT '#FF5A5F' NOT NULL,
	"winner_id" text NOT NULL,
	"winner_name" text NOT NULL,
	"result_type" text NOT NULL,
	"simultaneous_bingo" boolean DEFAULT false NOT NULL,
	"total_moves" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"duration_seconds" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_matches_ended_at" ON "matches" USING btree ("ended_at");--> statement-breakpoint
CREATE INDEX "idx_matches_player1_id" ON "matches" USING btree ("player1_id");--> statement-breakpoint
CREATE INDEX "idx_matches_player2_id" ON "matches" USING btree ("player2_id");--> statement-breakpoint
CREATE INDEX "idx_matches_winner_id" ON "matches" USING btree ("winner_id");