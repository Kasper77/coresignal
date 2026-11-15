CREATE TABLE "ai_usage_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "usage_month" varchar(7) NOT NULL,
  "model" varchar(128) NOT NULL,
  "operation" varchar(32) NOT NULL,
  "reserved_input_tokens" integer NOT NULL,
  "reserved_output_tokens" integer NOT NULL,
  "input_tokens" integer,
  "output_tokens" integer,
  "budget_cost_micros_eur" bigint NOT NULL,
  "status" varchar(16) DEFAULT 'reserved' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "settled_at" timestamp with time zone,
  CONSTRAINT "ai_usage_events_month_format_check"
    CHECK ("usage_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "ai_usage_events_cost_nonnegative_check"
    CHECK ("budget_cost_micros_eur" >= 0),
  CONSTRAINT "ai_usage_events_status_check"
    CHECK ("status" IN ('reserved', 'settled', 'released')),
  CONSTRAINT "ai_usage_events_reserved_tokens_nonnegative_check"
    CHECK (
      "reserved_input_tokens" >= 0
      AND "reserved_output_tokens" >= 0
    ),
  CONSTRAINT "ai_usage_events_tokens_nonnegative_check"
    CHECK (
      ("input_tokens" IS NULL OR "input_tokens" >= 0)
      AND ("output_tokens" IS NULL OR "output_tokens" >= 0)
    )
);
--> statement-breakpoint
CREATE INDEX "ai_usage_events_month_created_idx"
  ON "ai_usage_events" USING btree ("usage_month", "created_at");
