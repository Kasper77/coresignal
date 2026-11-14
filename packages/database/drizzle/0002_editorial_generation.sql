CREATE TYPE "public"."editorial_status" AS ENUM('draft', 'validated', 'rejected', 'published');
--> statement-breakpoint
ALTER TABLE "editorial_articles" ADD COLUMN "model" varchar(128) NOT NULL DEFAULT 'unknown';
--> statement-breakpoint
ALTER TABLE "editorial_articles" ADD COLUMN "status" "editorial_status" NOT NULL DEFAULT 'draft';
--> statement-breakpoint
CREATE UNIQUE INDEX "editorial_articles_article_prompt_unique" ON "editorial_articles" USING btree ("raw_article_id", "prompt_version");
--> statement-breakpoint
CREATE INDEX "editorial_articles_status_created_idx" ON "editorial_articles" USING btree ("status", "created_at");
