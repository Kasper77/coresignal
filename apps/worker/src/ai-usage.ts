import {
  AiMonthlyBudgetExceededError,
  type AiUsageRepository,
} from '@coresignal/database';

export interface AiModelPrice {
  inputEurPerMillionTokens: number;
  outputEurPerMillionTokens: number;
}

export type AiModelPricing = Record<string, AiModelPrice>;
export type AiOperation =
  | 'generation'
  | 'validation'
  | 'regeneration'
  | 'briefing-storyboard'
  | 'weekly-generation'
  | 'weekly-validation';

export interface AiBudgetConfig {
  monthlyBudgetEur: number;
  monthlyBudgetMicrosEur: number;
  timeZone: string;
  modelPricing: AiModelPricing;
}

interface MeteredResponsesRequestOptions {
  apiKey: string;
  operation: AiOperation;
  config: AiBudgetConfig;
  repository: AiUsageRepository;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

interface ResponsesPayload {
  model?: unknown;
  max_output_tokens?: unknown;
  [key: string]: unknown;
}

interface ResponsesUsage {
  input_tokens?: unknown;
  output_tokens?: unknown;
}

function parsePositivePrice(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a finite, positive EUR price.`);
  }
  return value;
}

export function loadAiBudgetConfig(
  env: NodeJS.ProcessEnv = process.env,
): AiBudgetConfig {
  const monthlyBudgetEur = Number(env.AI_MONTHLY_BUDGET_EUR ?? '35');
  if (
    !Number.isFinite(monthlyBudgetEur) ||
    monthlyBudgetEur <= 0 ||
    monthlyBudgetEur > 35
  ) {
    throw new Error(
      'AI_MONTHLY_BUDGET_EUR must be greater than 0 and no more than 35 EUR.',
    );
  }

  const timeZone = env.AI_BUDGET_TIME_ZONE ?? 'Europe/Dublin';
  try {
    new Intl.DateTimeFormat('en-IE', { timeZone }).format(new Date(0));
  } catch {
    throw new Error('AI_BUDGET_TIME_ZONE must be a valid IANA time zone.');
  }

  const rawPricing = env.AI_MODEL_PRICING_EUR_PER_MILLION;
  if (!rawPricing) {
    throw new Error(
      [
        'AI_MODEL_PRICING_EUR_PER_MILLION is required; configure current EUR',
        'input/output rates for every enabled model.',
      ].join(' '),
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPricing);
  } catch {
    throw new Error('AI_MODEL_PRICING_EUR_PER_MILLION must be valid JSON.');
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    Array.isArray(parsed) ||
    Object.keys(parsed).length === 0
  ) {
    throw new Error(
      [
        'AI_MODEL_PRICING_EUR_PER_MILLION must be a non-empty',
        'model pricing object.',
      ].join(' '),
    );
  }

  const modelPricing: AiModelPricing = {};
  for (const [model, rates] of Object.entries(parsed)) {
    if (!model.trim() || typeof rates !== 'object' || rates === null) {
      throw new Error(
        'Each AI model must have an input/output pricing object.',
      );
    }
    const record = rates as Record<string, unknown>;
    modelPricing[model] = {
      inputEurPerMillionTokens: parsePositivePrice(
        record.inputEurPerMillionTokens,
        `Input rate for ${model}`,
      ),
      outputEurPerMillionTokens: parsePositivePrice(
        record.outputEurPerMillionTokens,
        `Output rate for ${model}`,
      ),
    };
  }

  return {
    monthlyBudgetEur,
    monthlyBudgetMicrosEur: Math.floor(monthlyBudgetEur * 1_000_000),
    timeZone,
    modelPricing,
  };
}

export function assertAiModelsPriced(
  config: AiBudgetConfig,
  models: string[],
): void {
  const missing = [...new Set(models)].filter(
    (model) => !config.modelPricing[model],
  );
  if (missing.length > 0) {
    throw new Error(
      `AI budget pricing is missing for enabled model(s): ` +
        `${missing.join(', ')}. No editorial API calls were made.`,
    );
  }
}

export function getAiUsageMonth(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) {
    throw new Error('Could not determine the current AI budget month.');
  }
  return `${year}-${month}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function costMicrosEur(
  inputTokens: number,
  outputTokens: number,
  price: AiModelPrice,
): number {
  const amount =
    inputTokens * price.inputEurPerMillionTokens +
    outputTokens * price.outputEurPerMillionTokens;
  if (!Number.isFinite(amount) || !Number.isSafeInteger(Math.ceil(amount))) {
    throw new Error(
      'Calculated AI usage cost is outside the safe integer range.',
    );
  }
  // One token at a EUR-per-million rate equals that many micro-euros.
  return Math.ceil(amount);
}

function assertTokenCount(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || typeof value !== 'number' || value < 0) {
    throw new Error(`OpenAI response did not include valid ${label} usage.`);
  }
  return value;
}

export function isAiBudgetExceededError(
  error: unknown,
): error is AiMonthlyBudgetExceededError {
  return error instanceof AiMonthlyBudgetExceededError;
}

export function createMeteredResponsesRequest(
  options: MeteredResponsesRequestOptions,
): (payload: unknown) => Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date());
  const timeoutMs = options.timeoutMs ?? 90_000;

  return async (payload: unknown): Promise<unknown> => {
    if (!isRecord(payload)) {
      throw new Error('OpenAI request payload must be an object.');
    }
    const request = payload as ResponsesPayload;
    if (typeof request.model !== 'string' || !request.model.trim()) {
      throw new Error(
        'OpenAI request model is required for budget accounting.',
      );
    }
    const model = request.model;
    const price = options.config.modelPricing[model];
    if (!price) {
      throw new Error(
        `No EUR token pricing is configured for OpenAI model "${model}". ` +
          'Request blocked to protect the AI budget.',
      );
    }
    if (
      !Number.isSafeInteger(request.max_output_tokens) ||
      typeof request.max_output_tokens !== 'number' ||
      request.max_output_tokens <= 0
    ) {
      throw new Error(
        'OpenAI max_output_tokens must be configured for budget reservation.',
      );
    }

    const serializedPayload = JSON.stringify(payload);
    const payloadBytes = Buffer.byteLength(serializedPayload, 'utf8');
    // Reserve conservatively before sending. The response's actual token usage
    // replaces this reservation only after the provider returns valid usage.
    const estimatedInputTokens = Math.ceil(payloadBytes * 2.5 + 2048);
    const reservedCostMicrosEur = costMicrosEur(
      estimatedInputTokens,
      request.max_output_tokens,
      price,
    );
    const usageMonth = getAiUsageMonth(now(), options.config.timeZone);
    const reservationId = await options.repository.reserve({
      usageMonth,
      model,
      operation: options.operation,
      reservedInputTokens: estimatedInputTokens,
      reservedOutputTokens: request.max_output_tokens,
      reservedCostMicrosEur,
      monthlyBudgetMicrosEur: options.config.monthlyBudgetMicrosEur,
    });

    let response: Response;
    try {
      response = await fetchImpl('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${options.apiKey}`,
          'content-type': 'application/json',
        },
        body: serializedPayload,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      // A network timeout can occur after the provider accepted the request.
      // Keep the reservation rather than risk making unaccounted calls.
      throw error;
    }

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      if (response.status >= 400 && response.status < 500) {
        // Explicit client errors (for example, an invalid key or model) are
        // rejected before inference and are not expected to incur token usage.
        await options.repository.release(reservationId);
      }
      throw new Error(
        `OpenAI Responses API returned HTTP ${response.status}: ${detail}`,
      );
    }

    const result: unknown = await response.json();
    if (!isRecord(result) || !isRecord(result.usage)) {
      // Leave the reservation in place if usage is absent or malformed.
      throw new Error(
        [
          'OpenAI response did not include usage; the budget reservation was',
          'retained and the draft was not accepted.',
        ].join(' '),
      );
    }

    const usage = result.usage as ResponsesUsage;
    const inputTokens = assertTokenCount(usage.input_tokens, 'input token');
    const outputTokens = assertTokenCount(usage.output_tokens, 'output token');
    const actualCostMicrosEur = costMicrosEur(inputTokens, outputTokens, price);
    await options.repository.settle({
      reservationId,
      inputTokens,
      outputTokens,
      actualCostMicrosEur,
    });

    if (actualCostMicrosEur > reservedCostMicrosEur) {
      throw new Error(
        [
          'Actual OpenAI usage exceeded its conservative reservation. ' +
            'The actual',
          'cost was recorded and further calls will be blocked if the monthly',
          'budget is exhausted.',
        ].join(' '),
      );
    }

    return result;
  };
}
