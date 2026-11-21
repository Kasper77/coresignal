import { describe, expect, it, vi } from 'vitest';
import {
  cleanExpiredBriefings,
  downloadBriefing,
  reconcileBriefing,
} from './lifecycle.js';
import type { ShotstackClient } from './shotstack.js';

const url = 'https://render.example.test/temporary.mp4';
const mp4 = '0000ftypisom';
const briefing = {
  id: 'briefing-id',
  providerRenderId: 'render-id',
  storyboard: { durationSeconds: 20 },
  createdAt: new Date(),
};

function fixture() {
  const status = vi.fn<ShotstackClient['status']>();
  const upload = vi
    .fn<(key: string, data: Buffer) => Promise<void>>()
    .mockResolvedValue(undefined);
  const markReady = vi.fn(async () => true);
  const markFailed = vi.fn(async () => true);
  const fetcher = vi.fn<typeof fetch>();
  return {
    options: {
      provider: { status },
      storage: { upload },
      repository: { markReady, markFailed },
      download: (source: string) => downloadBriefing(source, fetcher),
    },
    status,
    upload,
    markReady,
    markFailed,
    fetcher,
  };
}

describe('briefing reconciliation', () => {
  it('resumes the same render and publishes metadata only after the MP4 upload', async () => {
    const f = fixture();
    f.status
      .mockResolvedValueOnce({ status: 'rendering' })
      .mockResolvedValueOnce({ status: 'done' })
      .mockResolvedValueOnce({ status: 'done', url, duration: 19.5 });
    f.fetcher.mockResolvedValueOnce(new Response(mp4));

    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe(
      'rendering',
    );
    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe(
      'rendering',
    );
    expect(f.fetcher).not.toHaveBeenCalled();
    expect(f.markReady).not.toHaveBeenCalled();

    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe('ready');
    expect(f.status.mock.calls).toEqual([
      ['render-id'],
      ['render-id'],
      ['render-id'],
    ]);
    expect(f.upload).toHaveBeenCalledWith(
      'briefings/briefing-id.mp4',
      Buffer.from(mp4),
    );
    expect(f.markReady).toHaveBeenCalledWith({
      id: 'briefing-id',
      objectKey: 'briefings/briefing-id.mp4',
      durationSeconds: 20,
    });
    expect(f.upload.mock.invocationCallOrder[0]).toBeLessThan(
      f.markReady.mock.invocationCallOrder[0]!,
    );
  });

  it('records provider failure and refuses outputs longer than 30 seconds', async () => {
    const f = fixture();
    f.status
      .mockResolvedValueOnce({ status: 'failed' })
      .mockResolvedValueOnce({ status: 'done', url, duration: 31 });
    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe(
      'failed',
    );
    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe(
      'failed',
    );
    expect(f.markFailed.mock.calls).toEqual([
      ['briefing-id', 'rendering', 'RENDER_FAILED'],
      ['briefing-id', 'rendering', 'INVALID_RENDER_DURATION'],
    ]);
    expect(f.upload).not.toHaveBeenCalled();
  });

  it('leaves missing and invalid media recoverable without exposing a player', async () => {
    const f = fixture();
    f.status.mockResolvedValue({ status: 'done', url });
    f.fetcher
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('<html>Not a video</html>'));
    await expect(reconcileBriefing(briefing, f.options)).rejects.toThrow(
      /HTTP 404/,
    );
    await expect(reconcileBriefing(briefing, f.options)).rejects.toThrow(
      /MP4 file header/,
    );
    expect(f.upload).not.toHaveBeenCalled();
    expect(f.markReady).not.toHaveBeenCalled();
    expect(f.markFailed).not.toHaveBeenCalled();
  });

  it('can retry the same object key after an upload fails', async () => {
    const f = fixture();
    f.status.mockResolvedValue({ status: 'done', url });
    f.fetcher.mockImplementation(async () => new Response(mp4));
    f.upload.mockRejectedValueOnce(new Error('temporary R2 failure'));
    await expect(reconcileBriefing(briefing, f.options)).rejects.toThrow(
      /R2 failure/,
    );
    expect(f.markReady).not.toHaveBeenCalled();

    await expect(reconcileBriefing(briefing, f.options)).resolves.toBe('ready');
    expect(f.upload.mock.calls).toEqual([
      ['briefings/briefing-id.mp4', Buffer.from(mp4)],
      ['briefings/briefing-id.mp4', Buffer.from(mp4)],
    ]);
  });

  it('stops polling a render after the recovery window', async () => {
    const f = fixture();
    const stale = { ...briefing, createdAt: new Date(Date.now() - 86_400_000) };
    await expect(reconcileBriefing(stale, f.options)).resolves.toBe('failed');
    expect(f.markFailed).toHaveBeenCalledWith(
      briefing.id,
      'rendering',
      'RENDER_EXPIRED',
    );
    expect(f.status).not.toHaveBeenCalled();
  });

  it('checks the download limit before retaining the provider response', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(mp4, {
        headers: { 'content-length': String(65 * 1024 * 1024) },
      }),
    );
    await expect(downloadBriefing(url, fetcher)).rejects.toThrow(/size limit/);
  });
});

describe('briefing expiry', () => {
  it('deletes R2 objects before marking them expired and leaves failed deletes retryable', async () => {
    const now = new Date('2026-11-21T12:00:00Z');
    const listExpired = vi.fn(async () => [
      { id: 'first', objectKey: 'briefings/first.mp4' },
      { id: 'second', objectKey: 'briefings/second.mp4' },
    ]);
    const markExpired = vi.fn(async () => true);
    const remove = vi
      .fn<(key: string) => Promise<void>>()
      .mockResolvedValue(undefined)
      .mockRejectedValueOnce(new Error('R2 unavailable'));

    const result = await cleanExpiredBriefings(
      { listExpired, markExpired },
      { delete: remove },
      'shotstack',
      now,
    );

    expect(result).toEqual({ removed: 1, errors: ['first'] });
    expect(listExpired).toHaveBeenCalledWith('shotstack', now);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(markExpired).toHaveBeenCalledExactlyOnceWith(
      'second',
      'briefings/second.mp4',
      now,
    );
    expect(remove.mock.invocationCallOrder[1]).toBeLessThan(
      markExpired.mock.invocationCallOrder[0]!,
    );
  });
});
