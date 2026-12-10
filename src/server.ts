import http from 'node:http';

import app from './app.js';

import { env } from './config/env.js';
import { logger } from './config/logger.js';

import { connectDatabase, disconnectDatabase } from './config/database.js';

import { emailOutboxWorker } from './dependencies/email.dependencies.js';
import { beneficiaryTransferWorker } from './dependencies/beneficiaryTransfer.dependencies.js';

const server = http.createServer(app);

let isShuttingDown = false;

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    logger.info('Database connection established.');

    server.listen(env.PORT, () => {
      const baseUrl = `http://localhost:${env.PORT}`;
      logger.info(
        `PaySplit API running in ${env.NODE_ENV} mode at http://localhost:${env.PORT}`,
      );
      logger.info(`Health check: ${baseUrl}/health/live`);

      logger.info(`Health check: ${baseUrl}/health/ready`);

      logger.info(`API documentation: ${baseUrl}/api-docs`);

      emailOutboxWorker.start();
      beneficiaryTransferWorker.start();
    });
  } catch (error: unknown) {
    logger.fatal({ err: error }, 'Failed to start PaySplit API.');

    try {
      await disconnectDatabase();
    } catch (disconnectError: unknown) {
      logger.error(
        { err: disconnectError },
        'Database disconnection failed during startup.',
      );
    }

    process.exitCode = 1;
  }
};

const shutdown = async (signal: string): Promise<void> => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  logger.info(`${signal} received. Shutting down gracefully...`);

  try {
    await emailOutboxWorker.stop();
    logger.info('Email outbox worker stopped.');
  } catch (error: unknown) {
    logger.error({ err: error }, 'Email outbox worker shutdown failed.');
    process.exitCode = 1;
  }

  try {
    await beneficiaryTransferWorker.stop();
  } catch (error: unknown) {
    logger.error(
      { err: error },
      'Beneficiary transfer worker shutdown failed.',
    );
    process.exitCode = 1;
  }

  if (server.listening) {
    await new Promise<void>((resolve) => {
      server.close((error) => {
        if (error) {
          logger.error({ err: error }, 'HTTP server shutdown failed.');
          process.exitCode = 1;
        } else {
          logger.info('HTTP server closed.');
        }

        resolve();
      });
    });
  }

  try {
    await disconnectDatabase();
    logger.info('Database disconnected. Process terminated.');
  } catch (error: unknown) {
    logger.error({ err: error }, 'Database disconnection failed.');
    process.exitCode = 1;
  }
};

process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});

void startServer();
