import type { Request, Response } from 'express';

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

export const livenessCheck = (_request: Request, response: Response): void => {
  response.status(200).json({
    success: true,
    message: 'PaySplit API is running.',
  });
};

export const readinessCheck = async (
  _request: Request,
  response: Response,
): Promise<void> => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    response.status(200).json({
      success: true,
      message: 'PaySplit API is ready.',
      dependencies: {
        database: 'connected',
      },
    });
  } catch (error: unknown) {
    logger.error({ err: error }, 'Database readiness check failed.');

    response.status(503).json({
      success: false,
      message: 'PaySplit API is not ready.',
      dependencies: {
        database: 'unavailable',
      },
    });
  }
};
