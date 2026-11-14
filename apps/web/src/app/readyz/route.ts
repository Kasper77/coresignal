import { isDatabaseReady } from '../../lib/publication';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const ready = await isDatabaseReady();

  return Response.json(
    {
      status: ready ? 'ready' : 'not_ready',
      service: 'coresignal-web',
      dependencies: {
        postgres: ready ? 'ready' : 'unavailable',
      },
    },
    { status: ready ? 200 : 503 },
  );
}
