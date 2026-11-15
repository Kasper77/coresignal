import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AiMonthlyBudgetExceededError,
  createAiUsageRepository,
} from '../packages/database/src/ai-usage-repository';
import { createDatabase } from '../packages/database/src/client';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('PostgreSQL AI usage reservations', () => {
  const usageMonth = '2099-12';
  let database: ReturnType<typeof createDatabase> | undefined;
  let repository: ReturnType<typeof createAiUsageRepository> | undefined;

  beforeAll(async () => {
    if (!databaseUrl) throw new Error('DATABASE_URL is required.');
    database = createDatabase(databaseUrl);
    repository = createAiUsageRepository(database.client);
    await database.client`
      DELETE FROM ai_usage_events WHERE usage_month = ${usageMonth}
    `;
  });

  afterAll(async () => {
    if (!database) return;
    await database.client`
      DELETE FROM ai_usage_events WHERE usage_month = ${usageMonth}
    `;
    await database.client.end({ timeout: 5 });
  });

  it(
    'reserves budget atomically and rejects a reservation that would exceed the monthly limit',
    async () => {
      if (!repository) {
        throw new Error('Repository was not initialised.');
      }

      const first = await repository.reserve({
        usageMonth,
        model: 'test-model',
        operation: 'generation',
        reservedInputTokens: 100,
        reservedOutputTokens: 200,
        reservedCostMicrosEur: 60,
        monthlyBudgetMicrosEur: 100,
      });
      expect(first).toBeTruthy();

      await expect(
        repository.reserve({
          usageMonth,
          model: 'test-model',
          operation: 'validation',
          reservedInputTokens: 100,
          reservedOutputTokens: 100,
          reservedCostMicrosEur: 41,
          monthlyBudgetMicrosEur: 100,
        }),
      ).rejects.toBeInstanceOf(AiMonthlyBudgetExceededError);

      await repository.settle({
        reservationId: first,
        inputTokens: 40,
        outputTokens: 10,
        actualCostMicrosEur: 20,
      });

      const second = await repository.reserve({
        usageMonth,
        model: 'test-model',
        operation: 'validation',
        reservedInputTokens: 100,
        reservedOutputTokens: 100,
        reservedCostMicrosEur: 75,
        monthlyBudgetMicrosEur: 100,
      });
      expect(second).toBeTruthy();
      expect(await repository.getMonthlySpend(usageMonth)).toBe(95);
    },
  );

  it(
    'allows at most one concurrent reservation when the combined amount exceeds the cap',
    async () => {
      if (!repository || !database) {
        throw new Error('Repository was not initialised.');
      }
      const concurrentMonth = '2099-11';
      await database.client`
        DELETE FROM ai_usage_events WHERE usage_month = ${concurrentMonth}
      `;

      const results = await Promise.allSettled([
        repository.reserve({
          usageMonth: concurrentMonth,
          model: 'test-model',
          operation: 'generation',
          reservedInputTokens: 100,
          reservedOutputTokens: 100,
          reservedCostMicrosEur: 60,
          monthlyBudgetMicrosEur: 100,
        }),
        repository.reserve({
          usageMonth: concurrentMonth,
          model: 'test-model',
          operation: 'generation',
          reservedInputTokens: 100,
          reservedOutputTokens: 100,
          reservedCostMicrosEur: 60,
          monthlyBudgetMicrosEur: 100,
        }),
      ]);
      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1);
      expect(
        results.filter((result) => result.status === 'rejected'),
      ).toHaveLength(1);

      await database.client`
        DELETE FROM ai_usage_events WHERE usage_month = ${concurrentMonth}
      `;
    },
  );
});
