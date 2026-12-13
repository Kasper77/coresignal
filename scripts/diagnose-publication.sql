-- Run in the Supabase SQL editor. Returns counts only, without article text or credentials.
-- Current eligibility snapshot using the production defaults in m7-ingest-rank.yml.
WITH candidates AS (
  SELECT row_number() OVER (
           ORDER BY (s.name = 'Google DeepMind') DESC, a.total DESC, r.published_at DESC
         ) AS position,
         coalesce(regexp_count(r.feed_summary, '[^[:space:]]+'), 0) AS words
  FROM raw_articles r
  JOIN sources s ON s.id = r.source_id
  JOIN article_scores a ON a.raw_article_id = r.id
  WHERE s.enabled AND a.scoring_version = 'heuristic-v1'
    AND (a.total >= 30 OR s.name = 'Google DeepMind')
    AND r.published_at BETWEEN now() - interval '336 hours' AND now()
    AND NOT EXISTS (
      SELECT 1 FROM editorial_articles e
      WHERE e.raw_article_id = r.id AND e.prompt_version = 'coresignal-editorial-v1'
    )
    AND NOT EXISTS (
      SELECT 1 FROM publications p JOIN editorial_articles e ON e.id = p.editorial_article_id
      WHERE e.raw_article_id = r.id
    )
)
SELECT count(*) AS ranked_candidates,
       count(*) FILTER (WHERE position <= 5 AND words >= 100) AS usable_in_old_batch,
       count(*) FILTER (WHERE words >= 100) AS usable_total,
       (SELECT round(coalesce(sum(budget_cost_micros_eur), 0) / 1000000.0, 4)
        FROM ai_usage_events
        WHERE usage_month = to_char(now() AT TIME ZONE 'Europe/Dublin', 'YYYY-MM')
       ) AS month_budget_used_eur,
       (SELECT max(created_at) FROM ai_usage_events) AS latest_ai_event,
       (SELECT max(edition_date) FROM publications) AS latest_edition
FROM candidates;
