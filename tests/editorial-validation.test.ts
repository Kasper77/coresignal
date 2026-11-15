import { describe, expect, it, vi } from 'vitest';
import type { GeneratedEditorialContent } from '../packages/domain/src/index';
import {
  EditorialValidationError,
  validateEditorialDraft,
  type EditorialValidationInput,
} from '../packages/editorial/src/validation';

const summary = [
  'Distributed systems need predictable recovery procedures when replication lag threatens availability.',
  'The engineering team measured recovery time during controlled failover exercises and recorded operational lessons.',
  'A regional outage showed delayed replication increased recovery time for customer-facing services.',
  'Engineers reduced impact by monitoring replication lag and rehearsing recovery procedures.',
  'The review recommends defining service ownership and documenting recovery steps for on-call engineers.',
  'Teams should alert on sustained replication lag before customer requests are affected.',
  'They should test failover during maintenance windows and record results for service owners.',
  'Clear service ownership lets on-call engineers follow documented recovery procedures.',
  'The source also explains how dependency maps reveal services without an operational owner.',
  'The team used its next game day to identify gaps in the recovery plan.',
  'These exercises made service dependencies and recovery actions easier to understand.',
  'The report describes the incident review, operational changes, and lessons learned from the exercise.',
].join(' ');

function wordCount(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

const draftText = [
  'What the regional outage teaches about predictable recovery',
  'Reliable recovery depends on measured failover exercises, early replication lag signals, and clear operational ownership.',
  'A regional outage can expose weaknesses that ordinary service monitoring does not reveal. The source describes how delayed replication increased recovery time and how engineers improved their response through monitoring, rehearsals, and clearer responsibilities. These changes provide a practical way to reduce uncertainty during service disruption without assuming that a procedure works merely because it is documented.',
  'Replication lag threatens service availability.',
  'The incident review connects delayed replication with longer recovery for customer-facing services. The team treated sustained lag as an operational signal and added monitoring so engineers could act before customer requests were affected.',
  'Failover exercises expose recovery gaps.',
  'The engineering team measured recovery time during controlled exercises and recorded the operational lessons. Rehearsal helped the team identify weaknesses before the next outage and made recovery behaviour easier to assess.',
  'Clear ownership reduces response uncertainty.',
  'The review recommends defining service ownership and documenting recovery steps. Clear responsibility gives on-call engineers a known route to follow when a disruption occurs.',
  'Monitor sustained replication lag.',
  'Alert on sustained replication lag before it affects customer requests. This follows the source recommendation to detect growing delays before customers experience their impact.',
  'Rehearse failover during maintenance windows.',
  'Test failover during maintenance windows and record the results for service owners. The source describes these exercises as a way to measure recovery and identify gaps.',
  'Document clear ownership for recovery.',
  'Document clear ownership for critical service recovery and make recovery steps available to on-call engineers. The source links service ownership with a more predictable response.',
].join(' ');

const count = wordCount(draftText);

const draft: GeneratedEditorialContent = {
  headline: 'What the regional outage teaches about predictable recovery',
  category: 'distributed-systems',
  bigIdea:
    'Reliable recovery depends on measured failover exercises, early replication lag signals, and clear operational ownership.',
  whyItMatters:
    'A regional outage can expose weaknesses that ordinary service monitoring does not reveal. The source describes how delayed replication increased recovery time and how engineers improved their response through monitoring, rehearsals, and clearer responsibilities. These changes provide a practical way to reduce uncertainty during service disruption without assuming that a procedure works merely because it is documented.',
  keyInsights: [
    {
      insight: 'Replication lag threatens service availability.',
      explanation:
        'The incident review connects delayed replication with longer recovery for customer-facing services. The team treated sustained lag as an operational signal and added monitoring so engineers could act before customer requests were affected.',
      evidenceQuote: 'replication lag threatens availability',
    },
    {
      insight: 'Failover exercises expose recovery gaps.',
      explanation:
        'The engineering team measured recovery time during controlled exercises and recorded the operational lessons. Rehearsal helped the team identify weaknesses before the next outage and made recovery behaviour easier to assess.',
      evidenceQuote: 'measured recovery time during',
    },
    {
      insight: 'Clear ownership reduces response uncertainty.',
      explanation:
        'The review recommends defining service ownership and documenting recovery steps. Clear responsibility gives on-call engineers a known route to follow when a disruption occurs.',
      evidenceQuote: 'Clear service ownership lets',
    },
  ],
  practicalTakeaways: [
    {
      action: 'Monitor sustained replication lag.',
      rationale:
        'Alert on sustained replication lag before it affects customer requests. This follows the source recommendation to detect growing delays before customers experience their impact.',
      evidenceQuote: 'sustained replication lag before',
    },
    {
      action: 'Rehearse failover during maintenance windows.',
      rationale:
        'Test failover during maintenance windows and record the results for service owners. The source describes these exercises as a way to measure recovery and identify gaps.',
      evidenceQuote: 'test failover during maintenance',
    },
    {
      action: 'Document clear ownership for recovery.',
      rationale:
        'Document clear ownership for critical service recovery and make recovery steps available to on-call engineers. The source links service ownership with a more predictable response.',
      evidenceQuote: 'defining service ownership and',
    },
  ],
  originalSource: {
    title: 'Regional replication postmortem',
    publisher: 'Example Engineering',
    url: 'https://example.com/postmortem',
  },
  wordCount: count,
  readingTimeMinutes: Math.max(1, Math.ceil(count / 200)),
  model: 'test-model',
  promptVersion: 'coresignal-editorial-v1',
};

const input: EditorialValidationInput = {
  sourceTitle: 'Regional replication postmortem',
  publisher: 'Example Engineering',
  sourceUrl: 'https://example.com/postmortem',
  summary,
  draft,
};

function modelResponse(value: unknown) {
  return {
    status: 'completed',
    output_text: JSON.stringify(value),
    output: [],
  };
}

describe('independent editorial validation', () => {
  it('passes a source-grounded draft after an independent structured review', async () => {
    const request = vi.fn().mockResolvedValue(
      modelResponse({
        passed: true,
        summary:
          'All material claims and takeaways are supported by the source.',
        issues: [],
      }),
    );

    const result = await validateEditorialDraft(input, { request });

    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      text: {
        format: {
          type: 'json_schema',
          name: 'coresignal_editorial_validation',
          strict: true,
        },
      },
    });
    expect(result).toMatchObject({
      passed: true,
      reasons: [],
    });
  });

  it('returns machine-readable issues when the independent reviewer rejects a draft', async () => {
    const request = vi.fn().mockResolvedValue(
      modelResponse({
        passed: false,
        summary: 'The article adds an unsupported recommendation.',
        issues: [
          {
            code: 'UNSUPPORTED_TAKEAWAY',
            section: 'practicalTakeaway',
            itemIndex: 1,
            message:
              'The source does not recommend changing the replication topology.',
          },
        ],
      }),
    );

    const result = await validateEditorialDraft(input, { request });

    expect(result.passed).toBe(false);
    expect(result.reasons[0]).toMatchObject({
      code: 'UNSUPPORTED_TAKEAWAY',
      section: 'practicalTakeaway',
      itemIndex: 1,
    });
  });

  it('rejects invalid provenance anchors before calling the model', async () => {
    const request = vi.fn();
    const invalid = {
      ...input,
      draft: {
        ...draft,
        keyInsights: draft.keyInsights.map((item, index) =>
          index === 0
            ? { ...item, evidenceQuote: 'invented supporting text' }
            : item,
        ),
      },
    };

    const result = await validateEditorialDraft(invalid, { request });

    expect(result.passed).toBe(false);
    expect(result.reasons).toContainEqual(
      expect.objectContaining({
        code: 'UNSUPPORTED_CLAIM',
        section: 'keyInsight',
      }),
    );
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects mismatched source attribution deterministically', async () => {
    const request = vi.fn();
    const result = await validateEditorialDraft(
      {
        ...input,
        draft: {
          ...draft,
          originalSource: {
            ...draft.originalSource,
            publisher: 'Different Publisher',
          },
        },
      },
      { request },
    );

    expect(result.passed).toBe(false);
    expect(result.reasons).toContainEqual(
      expect.objectContaining({ section: 'sourceAttribution' }),
    );
    expect(request).not.toHaveBeenCalled();
  });

  it('fails closed when the validator output is malformed or contradictory', async () => {
    await expect(
      validateEditorialDraft(input, {
        request: vi.fn().mockResolvedValue(
          modelResponse({
            passed: true,
            summary: 'The draft has unsupported claims.',
            issues: [
              {
                code: 'UNSUPPORTED_CLAIM',
                section: 'bigIdea',
                itemIndex: 0,
                message: 'A claim is unsupported by the source.',
              },
            ],
          }),
        ),
      }),
    ).rejects.toBeInstanceOf(EditorialValidationError);
  });

  it('does not call the model when source material is insufficient', async () => {
    const request = vi.fn();
    const result = await validateEditorialDraft(
      { ...input, summary: 'A short source summary.' },
      { request },
    );

    expect(result.passed).toBe(false);
    expect(result.reasons[0]?.code).toBe('MISSING_CONTEXT');
    expect(request).not.toHaveBeenCalled();
  });

  it('extracts a structured decision from the raw Responses API envelope', async () => {
    const request = vi.fn().mockResolvedValue({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({
                passed: true,
                summary:
                  'All material claims and takeaways are supported by the source.',
                issues: [],
              }),
            },
          ],
        },
      ],
    });

    const result = await validateEditorialDraft(input, { request });

    expect(result).toMatchObject({ passed: true, reasons: [] });
  });
});
