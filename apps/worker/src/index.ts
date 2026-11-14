import pino from 'pino';
import { categories } from '@coresignal/domain';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

logger.info({ categories }, 'CoreSignal worker starting');
logger.info('No workflows registered yet; worker bootstrap is healthy.');
