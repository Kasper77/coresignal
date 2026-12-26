CREATE TABLE "weekly_editions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "editorial_tag" varchar(32) NOT NULL CHECK ("editorial_tag" IN ('mit-tech-review','ai-frontier')),
  "edition_date" varchar(10) NOT NULL CHECK ("edition_date" ~ '^\d{4}-\d{2}-\d{2}$'),
  "items" jsonb NOT NULL CHECK (jsonb_typeof("items") = 'array' AND jsonb_array_length("items") BETWEEN 1 AND 5),
  "published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_edition_tag_date_unique" ON "weekly_editions" ("editorial_tag","edition_date");
--> statement-breakpoint
ALTER TABLE "weekly_editions" ENABLE ROW LEVEL SECURITY;
