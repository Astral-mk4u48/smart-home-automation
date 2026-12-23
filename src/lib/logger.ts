import pino from 'pino';
import { getEnv } from './env';

export const logger = pino({
  level: getEnv().LOG_LEVEL,
  base: { service: 'smart-home-automation' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createRequestLogger(requestId: string, route: string) {
  return logger.child({ requestId, route });
}
