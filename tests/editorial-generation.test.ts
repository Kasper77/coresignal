import { describe, expect, it, vi } from 'vitest';
import {
  EDITORIAL_PROMPT_VERSION,
  EditorialGenerationError,
  generateEditorialDraft,
  type EditorialGenerationInput,
  type EditorialModelOutput,
} from '../packages/editorial/src/index';

const sourceSummary = [
  'Distributed systems fail unexpectedly when replication lag affects availability.',
  'Teams should measure recovery during controlled failover exercises and document the operational lessons.',
  'A practical production review found that delayed replication increased recovery time during a regional outage.',
  'Engineers reduced the impact by monitoring lag, testing failover, and rehearsing recovery procedures.',
  'The review recommends measuring recovery time, defining ownership, and recording decisions after each incident.',
  'Monitor replication lag continuously and alert on sustained growth before it affects customer requests.',
  'Test failover during maintenance windows and record the result for the service owners.',
  'Document incident recovery steps so the next on-call engineer can act without guessing.',
  'The team also found that service dependencies were not visible in the existing operational dashboards.',
  'They added a dependency map and used it during the next game day exercise.',
  'This approach improved confidence in recovery and helped identify missing ownership for critical dependencies.',
  'The article describes the incident review, the operational changes, and the lessons learned from the exercise.',
].join(' ');

const output: EditorialModelOutput = {
  headline: 'What a replication incident teaches about recovery',
  bigIdea:
    'Reliable recovery is an operational capability that must be measured, rehearsed, and owned before a regional incident occurs.',
  whyItMatters:
    'A service can replicate data correctly most of the time and still fail to recover predictably under pressure. The source shows why teams need observable recovery objectives, clear ownership, and repeatable exercises. These practices turn a loosely understood operational risk into work that engineers can measure and improve.',
  keyInsights: [
    {
      insight: 'Replication lag is an availability risk.',
      explanation:
        'The incident review connects delayed replication with longer recovery during a regional outage, making lag an operational signal rather than a background database metric.',
      evidenceQuote: 'Distributed systems fail unexpectedly',
    },
    {
      insight: 'Recovery needs to be measured.',
      explanation:
        'The team recommends measuring recovery during controlled failover exercises so that expected recovery behaviour can be compared with actual results.',
      evidenceQuote: 'replication lag affects availability',
    },
    {
      insight: 'Operational learning must be recorded.',
      explanation:
        'Documented lessons and clear ownership let the next on-call engineer act using shared procedures instead of reconstructing decisions during an incident.',
      evidenceQuote: 'teams should measure recovery',
    },
  ],
  practicalTakeaways: [
    {
      action: 'Monitor replication lag continuously.',
      rationale:
        'Use sustained lag as an operational signal and alert before delays grow enough to affect customer requests or recovery objectives.',
      evidenceQuote: 'monitor replication lag continuously',
    },
    {
      action: 'Test failover during maintenance.',
      rationale:
        'Run controlled exercises, measure recovery time, and record the results with the service owners so gaps are visible before a real incident.',
      evidenceQuote: 'test failover during maintenance',
    },
    {
      action: 'Document incident recovery steps.',
      rationale:
        'Keep recovery instructions and decision ownership available to the on-call engineer so response does not depend on undocumented knowledge.',
      evidenceQuote: 'document incident recovery steps',
    },
  ],
};

const input: EditorialGenerationInput = {
  rawArticleId: 'article-123',
  title: 'Production postmortem: regional replication lag',
  sourceName: 'Example Engineering',
  canonicalUrl: 'https://example.com/replication-postmortem',
  category: 'distributed-systems',
  score: 91,
  summary: sourceSummary,
  author: 'Jane Engineer',
};

function mockRequest(response: unknown) {
  return vi.fn().mockResolvedValue(response);
}

describe('editorial generation', () => {
  it('uses structured generation and returns source-attributed draft metadata', async () => {
    const request = mockRequest({
      status: 'completed',
      output_text: JSON.stringify(output),
      output: [],
    });

    const result = await generateEditorialDraft(input, {
      model: 'gpt-6-astra',
      request,
    });

    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      model: 'gpt-6-astra',
      text: {
        format: {
          type: 'json_schema',
          name: 'coresignal_editorial_draft',
          strict: true,
        },
      },
    });
    expect(result).toMatchObject({
      headline: output.headline,
      category: 'distributed-systems',
      model: 'gpt-6-astra',
      promptVersion: EDITORIAL_PROMPT_VERSION,
      originalSource: {
        title: input.title,
        publisher: input.sourceName,
        author: input.author,
        url: input.canonicalUrl,
      },
    });
    expect(result.wordCount).toBeGreaterThanOrEqual(120);
    expect(result.wordCount).toBeLessThanOrEqual(1000);
    expect(result.readingTimeMinutes).toBeGreaterThan(0);
  });

  it('extracts structured text from the raw Responses API output envelope', async () => {
    const request = mockRequest({
      id: 'resp_test',
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          content: [{ type: 'output_text', text: JSON.stringify(output) }],
        },
      ],
    });

    const result = await generateEditorialDraft(input, { request });

    expect(result.headline).toBe(output.headline);
  });

  it('rejects summaries that do not contain enough source material before calling the model', async () => {
    const request = mockRequest({
      status: 'completed',
      output_text: JSON.stringify(output),
      output: [],
    });

    await expect(
      generateEditorialDraft(
        { ...input, summary: 'A very short summary about a database.' },
        { request },
      ),
    ).rejects.toMatchObject({
      code: 'INSUFFICIENT_SOURCE_MATERIAL',
    });
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects evidence anchors that are not exact source substrings', async () => {
    const unsupported = {
      ...output,
      keyInsights: output.keyInsights.map((item, index) =>
        index === 0
          ? { ...item, evidenceQuote: 'invented technical claims' }
          : item,
      ),
    };

    await expect(
      generateEditorialDraft(input, {
        request: mockRequest({
          status: 'completed',
          output_text: JSON.stringify(unsupported),
          output: [],
        }),
      }),
    ).rejects.toMatchObject({
      code: 'UNSUPPORTED_EVIDENCE',
    });
  });

  it('requires exactly four words per evidence anchor', async () => {
    const invalid = {
      ...output,
      keyInsights: output.keyInsights.map((item, index) =>
        index === 0
          ? { ...item, evidenceQuote: 'Distributed systems fail' }
          : item,
      ),
    };

    await expect(
      generateEditorialDraft(input, {
        request: mockRequest({
          status: 'completed',
          output_text: JSON.stringify(invalid),
          output: [],
        }),
      }),
    ).rejects.toMatchObject({
      code: 'UNSUPPORTED_EVIDENCE',
    });
  });

  it('handles model refusals and incomplete responses explicitly', async () => {
    await expect(
      generateEditorialDraft(input, {
        request: mockRequest({
          status: 'completed',
          output: [
            {
              type: 'message',
              content: [{ type: 'refusal', refusal: 'Cannot comply.' }],
            },
          ],
        }),
      }),
    ).rejects.toBeInstanceOf(EditorialGenerationError);

    await expect(
      generateEditorialDraft(input, {
        request: mockRequest({
          status: 'incomplete',
          incomplete_details: { reason: 'max_output_tokens' },
        }),
      }),
    ).rejects.toMatchObject({
      code: 'INCOMPLETE_RESPONSE',
    });
  });
});
