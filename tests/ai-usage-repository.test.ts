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

  it('reserves budget atomically and rejects a reservation that would exceed the monthly limit', async () => {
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
  });

  it('records an actual-cost overrun and blocks subsequent reservations', async () => {
    if (!repository || !database) {
      throw new Error('Repository was not initialised.');
    }
    const overrunMonth = '2099-10';
    await database.client`
      DELETE FROM ai_usage_events WHERE usage_month = ${overrunMonth}
    `;

    const reservation = await repository.reserve({
      usageMonth: overrunMonth,
      model: 'test-model',
      operation: 'generation',
      reservedInputTokens: 100,
      reservedOutputTokens: 100,
      reservedCostMicrosEur: 90,
      monthlyBudgetMicrosEur: 100,
    });

    // The provider has already incurred this cost, so it must be recorded
    // even though it is higher than the reservation and monthly allocation.
    await repository.settle({
      reservationId: reservation,
      inputTokens: 10_000,
      outputTokens: 10_000,
      actualCostMicrosEur: 110,
    });
    expect(await repository.getMonthlySpend(overrunMonth)).toBe(110);

    await expect(
      repository.reserve({
        usageMonth: overrunMonth,
        model: 'test-model',
        operation: 'validation',
        reservedInputTokens: 1,
        reservedOutputTokens: 1,
        reservedCostMicrosEur: 1,
        monthlyBudgetMicrosEur: 100,
      }),
    ).rejects.toBeInstanceOf(AiMonthlyBudgetExceededError);

    await database.client`
      DELETE FROM ai_usage_events WHERE usage_month = ${overrunMonth}
    `;
  });

  it('allows at most one concurrent reservation when the combined amount exceeds the cap', async () => {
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
  });
});

describe.skipIf(!databaseUrl)('Weekly budget isolation', () => {
  it('enforces weekly cap but leaves daily allowance intact', async () => {
    const database = createDatabase(databaseUrl!);
    const repository = createAiUsageRepository(database.client);
    const usageMonth = '2098-01';
    const base = {
      usageMonth,
      model: 'test-model',
      reservedInputTokens: 1,
      reservedOutputTokens: 1,
      monthlyBudgetMicrosEur: 35_000_000,
    };
    try {
      await database.client`DELETE FROM ai_usage_events WHERE usage_month=${usageMonth}`;
      await repository.reserve({
        ...base,
        operation: 'weekly-generation',
        reservedCostMicrosEur: 4_999_999,
      });
      await expect(
        repository.reserve({
          ...base,
          operation: 'weekly-validation',
          reservedCostMicrosEur: 2,
        }),
      ).rejects.toBeInstanceOf(AiMonthlyBudgetExceededError);
      await expect(
        repository.reserve({
          ...base,
          operation: 'generation',
          reservedCostMicrosEur: 10_000_000,
        }),
      ).resolves.toBeTruthy();
    } finally {
      await database.client`DELETE FROM ai_usage_events WHERE usage_month=${usageMonth}`;
      await database.client.end();
    }
  });
});
