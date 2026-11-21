import type { createArticleBriefingRepository } from '@coresignal/database';
import { MAX_BRIEFING_DURATION_SECONDS } from '@coresignal/domain';
import type { ShotstackClient } from './shotstack.js';

type Repository = ReturnType<typeof createArticleBriefingRepository>;
type RenderingBriefing = NonNullable<
  Awaited<ReturnType<Repository['findRendering']>>
>;
type RenderStatus = Awaited<ReturnType<ShotstackClient['status']>>;

const MAX_MEDIA_BYTES = 64 * 1024 * 1024;
const MAX_RENDER_AGE_MS = 24 * 60 * 60 * 1000;

export async function downloadBriefing(
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<Buffer> {
  if (new URL(url).protocol !== 'https:') {
    throw new Error('Briefing download requires an HTTPS URL.');
  }
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Briefing download failed (HTTP ${response.status}).`);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (Number(response.headers.get('content-length')) > MAX_MEDIA_BYTES) {
      throw new Error('Briefing media exceeds the download size limit.');
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_MEDIA_BYTES) {
        throw new Error('Briefing media exceeds the download size limit.');
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const media = Buffer.concat(chunks, size);
  if (media.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Briefing output is missing an MP4 file header.');
  }
  return media;
}

function getDuration(
  status: RenderStatus,
  storyboard: unknown,
): number | undefined {
  const storyboardDuration =
    storyboard &&
    typeof storyboard === 'object' &&
    'durationSeconds' in storyboard
      ? storyboard.durationSeconds
      : undefined;
  const duration = status.duration ?? storyboardDuration;
  return typeof duration === 'number' &&
    Number.isFinite(duration) &&
    duration > 0 &&
    duration <= MAX_BRIEFING_DURATION_SECONDS
    ? Math.ceil(duration)
    : undefined;
}

export async function reconcileBriefing(
  briefing: RenderingBriefing,
  options: {
    repository: Pick<Repository, 'markReady' | 'markFailed'>;
    provider: Pick<ShotstackClient, 'status'>;
    storage: { upload: (key: string, media: Buffer) => Promise<void> };
    download?: (url: string) => Promise<Buffer>;
  },
): Promise<'rendering' | 'ready' | 'failed' | 'unchanged'> {
  const {
    repository,
    provider,
    storage,
    download = downloadBriefing,
  } = options;
  async function fail(code: string) {
    return (await repository.markFailed(briefing.id, 'rendering', code))
      ? 'failed'
      : 'unchanged';
  }

  if (!briefing.providerRenderId) return fail('RENDER_ID_MISSING');
  if (Date.now() - briefing.createdAt.getTime() >= MAX_RENDER_AGE_MS) {
    return fail('RENDER_EXPIRED');
  }

  const result = await provider.status(briefing.providerRenderId);
  if (result.status === 'failed') return fail('RENDER_FAILED');
  // Status and media may take time to become available. The next run polls the
  // same render ID, without another submission or a new storyboard.
  if (result.status !== 'done' || !result.url) return 'rendering';

  const durationSeconds = getDuration(result, briefing.storyboard);
  if (!durationSeconds) return fail('INVALID_RENDER_DURATION');

  const objectKey = `briefings/${briefing.id}.mp4`;
  const media = await download(result.url);
  await storage.upload(objectKey, media);

  const ready = await repository.markReady({
    id: briefing.id,
    objectKey,
    durationSeconds,
  });
  return ready ? 'ready' : 'unchanged';
}

export async function cleanExpiredBriefings(
  repository: Pick<Repository, 'listExpired' | 'markExpired'>,
  storage: { delete: (key: string) => Promise<void> },
  provider: string,
  now = new Date(),
) {
  const expired = await repository.listExpired(provider, now);
  let removed = 0;
  const errors: string[] = [];
  for (const { id, objectKey } of expired) {
    if (!objectKey) continue;
    try {
      await storage.delete(objectKey);
      if (await repository.markExpired(id, objectKey, now)) removed++;
    } catch {
      errors.push(id);
    }
  }
  return { removed, errors };
}
