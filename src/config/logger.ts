import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,

  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      'res.headers["set-cookie"]',
    ],
    censor: '[REDACTED]',
  },

  base: {
    service: 'paysplit-api',
    environment: env.NODE_ENV,
  },

  timestamp: pino.stdTimeFunctions.isoTime,
});
