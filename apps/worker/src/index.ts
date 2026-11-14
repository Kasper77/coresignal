import { createServer } from 'node:http';
import pino from 'pino';
import { categories } from '@coresignal/domain';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const port = Number.parseInt(process.env.PORT ?? '8080', 10);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

const server = createServer((request, response) => {
  if (
    request.method === 'GET' &&
    (request.url === '/healthz' || request.url === '/readyz')
  ) {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(
      JSON.stringify({ status: 'ok', service: 'coresignal-worker' }),
    );
    return;
  }

  response.writeHead(404, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

server.on('error', (error) => {
  logger.fatal({ err: error }, 'Worker health server failed');
  process.exitCode = 1;
});

server.listen(port, '0.0.0.0', () => {
  logger.info({ port, categories }, 'CoreSignal worker is ready');
  logger.info('No Temporal workflows are registered yet.');
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Worker shutting down');
  server.close((error) => {
    if (error) {
      logger.error({ err: error }, 'Worker shutdown failed');
      process.exitCode = 1;
    }
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
