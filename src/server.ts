import http from 'node:http';

import app from './app.js';

import { env } from './config/env.js';
import { logger } from './config/logger.js';

import { connectDatabase, disconnectDatabase } from './config/database.js';

const server = http.createServer(app);

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    logger.info('Database connection established.');

    server.listen(env.PORT, () => {
      logger.info(
        `PaySplit API running in ${env.NODE_ENV} mode at http://localhost:${env.PORT}`,
      );
    });
  } catch (error: unknown) {
    logger.fatal({ err: error }, 'Failed to start PaySplit API.');

    await disconnectDatabase();
    process.exit(1);
  }
};

const shutdown = (signal: string): void => {
  logger.info(`${signal} received. Shutting down gracefully...`);

  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, 'HTTP server shutdown failed.');
      process.exitCode = 1;
    }

    try {
      await disconnectDatabase();
      logger.info('Database disconnected. Process terminated.');
    } catch (disconnectError: unknown) {
      logger.error({ err: disconnectError }, 'Database disconnection failed.');
      process.exitCode = 1;
    }
  });
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

void startServer();
