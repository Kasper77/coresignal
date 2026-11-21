import { describe, expect, it } from 'vitest';
import { createShotstackEdit } from './shotstack.js';
import { generateStoryboard, validateStoryboard } from './storyboard.js';

const sample = {
  title: 'A system scales through partitioning',
  scenes: [
    {
      start: 0,
      duration: 6,
      kicker: 'THE BOTTLENECK',
      headline: 'One queue limits throughput',
      detail: 'Every request waits behind the same worker.',
      visual: 'flow',
      labels: ['Incoming work', 'Shared queue', 'Single worker'],
      accent: 'blue',
    },
    {
      start: 6,
      duration: 6,
      kicker: 'THE CHANGE',
      headline: 'Split work into partitions',
      detail: 'Independent workers now process separate keys.',
      visual: 'nodes',
      labels: ['Partition key', 'Worker A', 'Worker B'],
      accent: 'mint',
    },
    {
      start: 12,
      duration: 6,
      kicker: 'THE RESULT',
      headline: 'More work happens in parallel',
      detail: 'Throughput increases when partitions stay balanced.',
      visual: 'metric',
      labels: ['Throughput', 'Balanced keys'],
      accent: 'amber',
    },
  ],
};

describe('validateStoryboard', () => {
  it('accepts a valid storyboard of no more than 30 seconds', () => {
    expect(validateStoryboard(sample).durationSeconds).toBe(18);
  });

  it('rejects scenes that exceed 30 seconds', () => {
    expect(() =>
      validateStoryboard({
        ...sample,
        scenes: sample.scenes.map((scene, index) => ({
          ...scene,
          start: index * 11,
          duration: 11,
        })),
      }),
    ).toThrow(/15–30 seconds/);
  });

  it('rejects overlapping scenes', () => {
    expect(() =>
      validateStoryboard({
        ...sample,
        scenes: sample.scenes.map((scene, index) => ({
          ...scene,
          start: index === 2 ? 10 : scene.start,
        })),
      }),
    ).toThrow(/overlap/);
  });

  it('requires the first scene to start at zero', () => {
    expect(() =>
      validateStoryboard({
        ...sample,
        scenes: sample.scenes.map((scene, index) => ({
          ...scene,
          start: index === 0 ? 1 : scene.start,
        })),
      }),
    ).toThrow(/start at zero/);
  });

  it('rejects gaps and diagrams with the wrong number of labels', () => {
    const withGap = sample.scenes.map((scene, i) =>
      i === 2 ? { ...scene, start: 13 } : scene,
    );
    expect(() => validateStoryboard({ ...sample, scenes: withGap })).toThrow(
      /without gaps/,
    );

    const withTwoFlowLabels = sample.scenes.map((scene, i) =>
      i === 0 ? { ...scene, labels: ['Queue', 'Worker'] } : scene,
    );
    expect(() =>
      validateStoryboard({ ...sample, scenes: withTwoFlowLabels }),
    ).toThrow(/flow visual requires 3 labels/);
  });

  it('rejects excessive on-screen copy after schema validation', () => {
    const longButValidDetail = Array(29).fill('word').join(' ');
    expect(longButValidDetail.length).toBeLessThanOrEqual(150);
    expect(() =>
      validateStoryboard({
        ...sample,
        scenes: sample.scenes.map((scene) => ({
          ...scene,
          detail: longButValidDetail,
        })),
      }),
    ).toThrow(/90 words/);
  });
});

describe('briefing generation and rendering', () => {
  it('reads structured storyboard text from the metered Responses API envelope', async () => {
    const request = async () => ({
      status: 'completed',
      output: [
        { type: 'reasoning' },
        {
          type: 'message',
          content: [{ type: 'output_text', text: JSON.stringify(sample) }],
        },
      ],
    });
    await expect(
      generateStoryboard(
        {
          headline: 'Partitioned queues',
          category: 'distributed-systems',
          bigIdea: 'One queue limits throughput',
          whyItMatters: 'Workers can run in parallel',
          keyInsights: [],
        },
        { model: 'test-model', request },
      ),
    ).resolves.toMatchObject({ durationSeconds: 18 });
  });

  it('builds animated HTML5 clips with article-specific labels and no permanent Shotstack hosting', () => {
    const scenes = sample.scenes.map((scene, i) =>
      i === 0
        ? { ...scene, labels: ['Incoming work', '<queue>', 'Single worker'] }
        : scene,
    );
    const edit = createShotstackEdit(validateStoryboard({ ...sample, scenes }));
    const clips = edit.timeline.tracks[0]?.clips;

    expect(clips?.map(({ start, length }) => [start, length])).toEqual([
      [0, 6],
      [6, 6],
      [12, 6],
    ]);
    expect(clips?.[0]).toMatchObject({
      width: 1280,
      height: 720,
      asset: {
        type: 'html5',
        html: expect.stringContaining('&lt;queue&gt;'),
        css: expect.stringContaining('@keyframes reveal'),
      },
    });
    expect(clips?.[0]?.asset.html).not.toContain('<queue>');
    expect(clips?.[1]?.asset.html).toContain('class="branches"');
    expect(clips?.[2]?.asset.html).toContain('class="signal"');
    expect(edit.output.destinations).toEqual([
      { provider: 'shotstack', exclude: true },
    ]);
  });
});
