ALTER TABLE "raw_articles" ADD COLUMN "feed_summary" text;
--> statement-breakpoint
ALTER TABLE "article_scores" ADD COLUMN "category" "category" NOT NULL DEFAULT 'software-architecture';
--> statement-breakpoint
ALTER TABLE "article_scores" ALTER COLUMN "category" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "article_scores" ADD COLUMN "scoring_version" varchar(64) NOT NULL DEFAULT 'heuristic-v1';
--> statement-breakpoint
ALTER TABLE "article_scores" ADD COLUMN "rationale" jsonb;
--> statement-breakpoint
CREATE UNIQUE INDEX "article_scores_article_version_unique" ON "article_scores" USING btree ("raw_article_id", "scoring_version");
--> statement-breakpoint
CREATE INDEX "article_scores_total_idx" ON "article_scores" USING btree ("total");
