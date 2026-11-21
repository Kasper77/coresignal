import { describe, expect, it } from 'vitest';
import { validateStoryboard } from './storyboard.js';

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
      accent: 'blue',
    },
    {
      start: 6,
      duration: 6,
      kicker: 'THE CHANGE',
      headline: 'Split work into partitions',
      detail: 'Independent workers now process separate keys.',
      visual: 'nodes',
      accent: 'mint',
    },
    {
      start: 12,
      duration: 6,
      kicker: 'THE RESULT',
      headline: 'More work happens in parallel',
      detail: 'Throughput increases when partitions stay balanced.',
      visual: 'metric',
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
