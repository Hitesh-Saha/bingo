CREATE TABLE "players" (
	"id" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"avatar_color" text DEFAULT '#3B82F6' NOT NULL,
	"is_guest" boolean DEFAULT true NOT NULL,
	"is_bot" boolean DEFAULT false NOT NULL,
	"games_played" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"current_streak" integer DEFAULT 0 NOT NULL,
	"best_streak" integer DEFAULT 0 NOT NULL,
	"fastest_win_seconds" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "game_mode" text DEFAULT 'pvp' NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "bot_difficulty" text;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "turn_duration_seconds" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player1_is_bot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player1_bingo_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player2_is_bot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player2_bingo_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "called_numbers" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player1_board" jsonb;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player2_board" jsonb;--> statement-breakpoint
CREATE INDEX "idx_players_wins" ON "players" USING btree ("wins");--> statement-breakpoint
CREATE INDEX "idx_players_best_streak" ON "players" USING btree ("best_streak");--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_player1_id_players_id_fk" FOREIGN KEY ("player1_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_player2_id_players_id_fk" FOREIGN KEY ("player2_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_matches_game_mode" ON "matches" USING btree ("game_mode");