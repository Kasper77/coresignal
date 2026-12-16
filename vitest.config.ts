import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The integration files share one PostgreSQL database, and publication
    // selects all eligible drafts. Let each file finish cleanup before another
    // creates fixtures. Keep parallel execution for database-free runs.
    fileParallelism: !process.env.DATABASE_URL,
  },
});
