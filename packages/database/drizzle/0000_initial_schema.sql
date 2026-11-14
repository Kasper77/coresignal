CREATE TYPE "public"."category" AS ENUM('distributed-systems', 'cybersecurity', 'software-architecture');
--> statement-breakpoint
CREATE TABLE "sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "url" text NOT NULL,
  "feed_url" text,
  "categories" "category"[] NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "polling_interval_minutes" integer DEFAULT 60 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "sources_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "raw_articles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_id" uuid NOT NULL,
  "canonical_url" text NOT NULL,
  "title" text NOT NULL,
  "author" text,
  "published_at" timestamp with time zone,
  "discovered_at" timestamp with time zone DEFAULT now() NOT NULL,
  "content_fingerprint" varchar(128) NOT NULL,
  CONSTRAINT "raw_articles_canonical_url_unique" UNIQUE("canonical_url")
);
--> statement-breakpoint
CREATE TABLE "editorial_articles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "raw_article_id" uuid NOT NULL,
  "headline" text NOT NULL,
  "category" "category" NOT NULL,
  "big_idea" text NOT NULL,
  "why_it_matters" text NOT NULL,
  "key_insights" jsonb NOT NULL,
  "practical_takeaways" jsonb NOT NULL,
  "original_source" jsonb NOT NULL,
  "word_count" integer NOT NULL,
  "reading_time_minutes" integer NOT NULL,
  "prompt_version" varchar(64) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "article_scores" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "raw_article_id" uuid NOT NULL,
  "relevance" integer NOT NULL,
  "practical_applicability" integer NOT NULL,
  "novelty" integer NOT NULL,
  "technical_depth" integer NOT NULL,
  "industry_impact" integer NOT NULL,
  "total" integer NOT NULL,
  "evaluated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "editorial_article_id" uuid NOT NULL,
  "edition_date" timestamp with time zone NOT NULL,
  "position" integer NOT NULL,
  "published_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "publications_editorial_article_id_unique" UNIQUE("editorial_article_id")
);
--> statement-breakpoint
CREATE TABLE "editorial_evaluations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "raw_article_id" uuid NOT NULL,
  "passed" boolean NOT NULL,
  "reasons" jsonb NOT NULL,
  "prompt_version" varchar(64) NOT NULL,
  "evaluated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "raw_articles" ADD CONSTRAINT "raw_articles_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "editorial_articles" ADD CONSTRAINT "editorial_articles_raw_article_id_raw_articles_id_fk" FOREIGN KEY ("raw_article_id") REFERENCES "public"."raw_articles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "article_scores" ADD CONSTRAINT "article_scores_raw_article_id_raw_articles_id_fk" FOREIGN KEY ("raw_article_id") REFERENCES "public"."raw_articles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "publications" ADD CONSTRAINT "publications_editorial_article_id_editorial_articles_id_fk" FOREIGN KEY ("editorial_article_id") REFERENCES "public"."editorial_articles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "editorial_evaluations" ADD CONSTRAINT "editorial_evaluations_raw_article_id_raw_articles_id_fk" FOREIGN KEY ("raw_article_id") REFERENCES "public"."raw_articles"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "raw_articles_source_id_idx" ON "raw_articles" USING btree ("source_id");
