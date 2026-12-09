import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import type { RequestHandler } from 'express';

import AuthRepository from '../repositories/auth.repository.js';
import EmailOutboxRepository from '../repositories/email-outbox.repository.js';

import AuthService from '../services/auth.service.js';
import AuthController from '../controllers/auth.controller.js';

import authenticateMiddleware from '../middleware/auth.middleware.js';

export const authRepository = new AuthRepository(prisma);

export const emailOutboxRepository = new EmailOutboxRepository(prisma);

export const authService = new AuthService(authRepository, logger);

export const authController = new AuthController(authService);

export const authenticate: RequestHandler =
  authenticateMiddleware(authRepository);
