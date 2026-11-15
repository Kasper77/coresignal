import { describe, expect, it, vi } from 'vitest';
import {
  assertAiModelsPriced,
  createMeteredResponsesRequest,
  getAiUsageMonth,
  loadAiBudgetConfig,
} from '../apps/worker/src/ai-usage';
import type { AiUsageRepository } from '@coresignal/database';

const pricing = {
  'test-model': {
    inputEurPerMillionTokens: 1,
    outputEurPerMillionTokens: 2,
  },
};

function config() {
  return loadAiBudgetConfig({
    AI_MONTHLY_BUDGET_EUR: '35',
    AI_BUDGET_TIME_ZONE: 'Europe/Dublin',
    AI_MODEL_PRICING_EUR_PER_MILLION: JSON.stringify(pricing),
  });
}

function repository() {
  return {
    reserve: vi.fn().mockResolvedValue('reservation-1'),
    settle: vi.fn().mockResolvedValue(undefined),
    release: vi.fn().mockResolvedValue(undefined),
    getMonthlySpend: vi.fn().mockResolvedValue(0),
  } as unknown as AiUsageRepository;
}

function okResponse(usage: { input_tokens: number; output_tokens: number }) {
  return new Response(JSON.stringify({ id: 'response-1', usage }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

describe('AI budget configuration', () => {
  it(
    'requires explicit model pricing and caps the configured AI budget at EUR 35',
    () => {
      expect(() =>
        loadAiBudgetConfig({
          AI_MODEL_PRICING_EUR_PER_MILLION: '{}',
        }),
      ).toThrow(/non-empty model pricing object/);

      expect(() =>
        loadAiBudgetConfig({
          AI_MONTHLY_BUDGET_EUR: '35.01',
          AI_MODEL_PRICING_EUR_PER_MILLION: JSON.stringify(pricing),
        }),
      ).toThrow(/no more than 35 EUR/);
    },
  );

  it('fails closed when an enabled model has no configured price', () => {
    expect(() =>
      assertAiModelsPriced(config(), ['test-model', 'unpriced-model']),
    ).toThrow(/No editorial API calls were made/);
  });

  it('rejects invalid pricing and invalid time zones', () => {
    expect(() =>
      loadAiBudgetConfig({
        AI_MODEL_PRICING_EUR_PER_MILLION: JSON.stringify({
          'test-model': {
            inputEurPerMillionTokens: 0,
            outputEurPerMillionTokens: 2,
          },
        }),
      }),
    ).toThrow(/positive EUR price/);

    expect(() =>
      loadAiBudgetConfig({
        AI_BUDGET_TIME_ZONE: 'Not/A_Timezone',
        AI_MODEL_PRICING_EUR_PER_MILLION: JSON.stringify(pricing),
      }),
    ).toThrow(/valid IANA time zone/);
  });

  it('uses the configured local calendar month', () => {
    expect(
      getAiUsageMonth(new Date('2026-11-01T00:30:00.000Z'), 'Europe/Dublin'),
    ).toBe('2026-11');
    expect(
      getAiUsageMonth(new Date('2026-03-31T23:30:00.000Z'), 'Europe/Dublin'),
    ).toBe('2026-04');
  });
});

describe('metered OpenAI Responses requests', () => {
  it(
    'reserves budget before the request and settles using the provider-reported token usage',
    async () => {
      const repo = repository();
      const fetchImpl = vi.fn().mockResolvedValue(
        okResponse({
          input_tokens: 100,
          output_tokens: 20,
        }),
      );
      const request = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'generation',
        config: config(),
        repository: repo,
        fetchImpl,
        now: () => new Date('2026-11-15T12:00:00.000Z'),
      });

      const result = await request({
        model: 'test-model',
        max_output_tokens: 500,
        input: [{ role: 'user', content: 'hello' }],
      });

      expect(result).toMatchObject({ id: 'response-1' });
      expect(repo.reserve).toHaveBeenCalledOnce();
      expect(repo.reserve).toHaveBeenCalledWith(
        expect.objectContaining({
          usageMonth: '2026-11',
          model: 'test-model',
          operation: 'generation',
          reservedOutputTokens: 500,
          monthlyBudgetMicrosEur: 35_000_000,
        }),
      );
      expect(fetchImpl).toHaveBeenCalledOnce();
      expect(repo.settle).toHaveBeenCalledWith({
        reservationId: 'reservation-1',
        inputTokens: 100,
        outputTokens: 20,
        actualCostMicrosEur: 140,
      });
    },
  );

  it(
    'blocks models without a configured EUR price before reserving or making a request',
    async () => {
      const repo = repository();
      const fetchImpl = vi.fn();
      const request = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'validation',
        config: config(),
        repository: repo,
        fetchImpl,
      });

      await expect(
        request({
          model: 'unpriced-model',
          max_output_tokens: 100,
        }),
      ).rejects.toThrow(/No EUR token pricing is configured/);
      expect(repo.reserve).not.toHaveBeenCalled();
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it(
    'does not call the provider if the monthly reservation is rejected',
    async () => {
      const repo = repository();
      vi.mocked(repo.reserve).mockRejectedValue(
        new Error('monthly budget exceeded'),
      );
      const fetchImpl = vi.fn();
      const request = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'generation',
        config: config(),
        repository: repo,
        fetchImpl,
      });

      await expect(
        request({
          model: 'test-model',
          max_output_tokens: 100,
        }),
      ).rejects.toThrow(/monthly budget exceeded/);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it(
    'releases a reservation after a client error but retains it after a server error',
    async () => {
      const repo = repository();
      const clientErrorFetch = vi.fn().mockResolvedValue(
        new Response('invalid model', { status: 400 }),
      );
      const clientRequest = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'generation',
        config: config(),
        repository: repo,
        fetchImpl: clientErrorFetch,
      });
      await expect(
        clientRequest({
          model: 'test-model',
          max_output_tokens: 100,
        }),
      ).rejects.toThrow(/HTTP 400/);
      expect(repo.release).toHaveBeenCalledOnce();

      const serverErrorFetch = vi.fn().mockResolvedValue(
        new Response('temporary error', { status: 500 }),
      );
      const serverRequest = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'generation',
        config: config(),
        repository: repo,
        fetchImpl: serverErrorFetch,
      });
      await expect(
        serverRequest({
          model: 'test-model',
          max_output_tokens: 100,
        }),
      ).rejects.toThrow(/HTTP 500/);
      expect(repo.release).toHaveBeenCalledOnce();
    },
  );

  it(
    'retains a reservation when a successful response has no usage information',
    async () => {
      const repo = repository();
      const fetchImpl = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: 'response-1' }), { status: 200 }),
      );
      const request = createMeteredResponsesRequest({
        apiKey: 'test-key',
        operation: 'validation',
        config: config(),
        repository: repo,
        fetchImpl,
      });

      await expect(
        request({
          model: 'test-model',
          max_output_tokens: 100,
        }),
      ).rejects.toThrow(/usage; the budget reservation was retained/);
      expect(repo.settle).not.toHaveBeenCalled();
      expect(repo.release).not.toHaveBeenCalled();
    },
  );
});
