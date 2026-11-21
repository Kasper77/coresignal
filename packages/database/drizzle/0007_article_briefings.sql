CREATE TYPE "public"."briefing_status" AS ENUM ('pending','rendering','ready','failed','expired');
--> statement-breakpoint
CREATE TABLE "article_briefings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "editorial_article_id" uuid NOT NULL UNIQUE,
  "status" "briefing_status" DEFAULT 'pending' NOT NULL,
  "storyboard" jsonb, "provider" varchar(64), "provider_render_id" varchar(255),
  "object_key" text, "duration_seconds" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ready_at" timestamp with time zone, "expires_at" timestamp with time zone,
  "last_error_code" varchar(64),
  CONSTRAINT "article_briefings_article_fk" FOREIGN KEY ("editorial_article_id")
    REFERENCES "editorial_articles"("id") ON DELETE CASCADE,
  CONSTRAINT "article_briefings_duration_check" CHECK
    ("duration_seconds" IS NULL OR ("duration_seconds" > 0 AND "duration_seconds" <= 30)),
  CONSTRAINT "article_briefings_ready_check" CHECK
    ("status" <> 'ready' OR ("object_key" IS NOT NULL AND "duration_seconds" IS NOT NULL AND "expires_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX "article_briefings_status_expires_idx" ON "article_briefings" USING btree ("status","expires_at");
