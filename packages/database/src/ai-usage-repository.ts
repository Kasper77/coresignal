import type { createDatabase } from './client.js';

type PostgresClient = ReturnType<typeof createDatabase>['client'];

export interface ReserveAiUsageInput {
  usageMonth: string;
  model: string;
  operation: string;
  reservedInputTokens: number;
  reservedOutputTokens: number;
  reservedCostMicrosEur: number;
  monthlyBudgetMicrosEur: number;
}

export interface SettleAiUsageInput {
  reservationId: string;
  inputTokens: number;
  outputTokens: number;
  actualCostMicrosEur: number;
}

export class AiMonthlyBudgetExceededError extends Error {
  constructor(
    readonly usageMonth: string,
    readonly spentMicrosEur: number,
    readonly requestedMicrosEur: number,
    readonly budgetMicrosEur: number,
  ) {
    super(
      `CoreSignal AI budget for ${usageMonth} would be exceeded: ` +
        `${spentMicrosEur + requestedMicrosEur} micros EUR requested ` +
        'against a ' +
        `${budgetMicrosEur} micros EUR limit.`,
    );
    this.name = 'AiMonthlyBudgetExceededError';
  }
}

function assertNonNegativeSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer.`);
  }
}

export function createAiUsageRepository(client: PostgresClient) {
  return {
    async reserve(input: ReserveAiUsageInput): Promise<string> {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.usageMonth)) {
        throw new Error('AI usage month must use YYYY-MM format.');
      }
      if (!input.model.trim() || !input.operation.trim()) {
        throw new Error('AI model and operation are required.');
      }
      assertNonNegativeSafeInteger(
        input.reservedInputTokens,
        'Reserved input tokens',
      );
      assertNonNegativeSafeInteger(
        input.reservedOutputTokens,
        'Reserved output tokens',
      );
      assertNonNegativeSafeInteger(
        input.reservedCostMicrosEur,
        'Reserved AI cost',
      );
      assertNonNegativeSafeInteger(
        input.monthlyBudgetMicrosEur,
        'Monthly AI budget',
      );

      return client.begin(async (tx) => {
        // Serialise reservations for this usage month across all workflow runs.
        await tx`
          SELECT pg_advisory_xact_lock(
            hashtextextended(${`coresignal-ai-budget:${input.usageMonth}`}, 0)
          )
        `;

        const [usage] = await tx`
          SELECT COALESCE(SUM("budget_cost_micros_eur"), 0)::text AS spent
          FROM "ai_usage_events"
          WHERE "usage_month" = ${input.usageMonth}
        `;
        const spentMicrosEur = Number(usage?.spent ?? 0);
        if (!Number.isSafeInteger(spentMicrosEur) || spentMicrosEur < 0) {
          throw new Error(
            'Stored AI usage total is outside the safe integer range.',
          );
        }

        if (
          spentMicrosEur + input.reservedCostMicrosEur >
          input.monthlyBudgetMicrosEur
        ) {
          throw new AiMonthlyBudgetExceededError(
            input.usageMonth,
            spentMicrosEur,
            input.reservedCostMicrosEur,
            input.monthlyBudgetMicrosEur,
          );
        }

        if (input.operation.startsWith('weekly-')) {
          const [weekly] = await tx`
            SELECT COALESCE(SUM("budget_cost_micros_eur"),0)::text AS spent
            FROM "ai_usage_events"
            WHERE "usage_month" = ${input.usageMonth}
              AND "operation" LIKE 'weekly-%'
          `;
          const weeklySpent = Number(weekly?.spent ?? 0);
          if (
            !Number.isSafeInteger(weeklySpent) ||
            weeklySpent < 0 ||
            weeklySpent + input.reservedCostMicrosEur > 5_000_000
          ) {
            throw new AiMonthlyBudgetExceededError(
              input.usageMonth,
              weeklySpent,
              input.reservedCostMicrosEur,
              5_000_000,
            );
          }
        }
        const [reservation] = await tx`
          INSERT INTO "ai_usage_events" (
            "usage_month",
            "model",
            "operation",
            "reserved_input_tokens",
            "reserved_output_tokens",
            "budget_cost_micros_eur",
            "status"
          )
          VALUES (
            ${input.usageMonth},
            ${input.model},
            ${input.operation},
            ${input.reservedInputTokens},
            ${input.reservedOutputTokens},
            ${input.reservedCostMicrosEur},
            'reserved'
          )
          RETURNING "id"::text AS id
        `;
        if (!reservation?.id) {
          throw new Error('Could not persist the AI usage reservation.');
        }
        return String(reservation.id);
      });
    },

    async settle(input: SettleAiUsageInput): Promise<void> {
      assertNonNegativeSafeInteger(input.inputTokens, 'Input tokens');
      assertNonNegativeSafeInteger(input.outputTokens, 'Output tokens');
      assertNonNegativeSafeInteger(input.actualCostMicrosEur, 'Actual AI cost');

      await client.begin(async (tx) => {
        const [reservation] = await tx`
          SELECT "usage_month"
          FROM "ai_usage_events"
          WHERE "id" = ${input.reservationId}::uuid
            AND "status" = 'reserved'
        `;
        if (!reservation?.usage_month) {
          throw new Error(
            'AI usage reservation was missing or already settled.',
          );
        }

        // Settlement changes the amount counted against the monthly budget.
        // Use the same lock as reserve() so a new reservation cannot read the
        // old estimate while an actual provider cost is being recorded.
        await tx`
          SELECT pg_advisory_xact_lock(
            hashtextextended(
              ${`coresignal-ai-budget:${String(reservation.usage_month)}`},
              0
            )
          )
        `;

        const rows = await tx`
          UPDATE "ai_usage_events"
          SET
            "input_tokens" = ${input.inputTokens},
            "output_tokens" = ${input.outputTokens},
            "budget_cost_micros_eur" = ${input.actualCostMicrosEur},
            "status" = 'settled',
            "settled_at" = now()
          WHERE "id" = ${input.reservationId}::uuid
            AND "status" = 'reserved'
          RETURNING "id"
        `;
        if (rows.length !== 1) {
          throw new Error(
            'AI usage reservation was missing or already settled.',
          );
        }
      });
    },

    async release(reservationId: string): Promise<void> {
      const rows = await client`
        UPDATE "ai_usage_events"
        SET
          "budget_cost_micros_eur" = 0,
          "status" = 'released',
          "settled_at" = now()
        WHERE "id" = ${reservationId}::uuid
          AND "status" = 'reserved'
        RETURNING "id"
      `;
      if (rows.length !== 1) {
        throw new Error(
          'AI usage reservation was missing or already finalised.',
        );
      }
    },

    async getMonthlySpend(usageMonth: string): Promise<number> {
      const [usage] = await client`
        SELECT COALESCE(SUM("budget_cost_micros_eur"), 0)::text AS spent
        FROM "ai_usage_events"
        WHERE "usage_month" = ${usageMonth}
      `;
      const spentMicrosEur = Number(usage?.spent ?? 0);
      if (!Number.isSafeInteger(spentMicrosEur) || spentMicrosEur < 0) {
        throw new Error(
          'Stored AI usage total is outside the safe integer range.',
        );
      }
      return spentMicrosEur;
    },
  };
}

export type AiUsageRepository = ReturnType<typeof createAiUsageRepository>;
