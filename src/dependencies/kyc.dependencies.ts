import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import AuthRepository from '../repositories/auth.repository.js';
import KycRepository from '../repositories/kyc.respository.js';

import KycService from '../services/kyc.service.js';

import DojahClient from '../integrations/dojah/dojah.client.js';
import LuxandClient from '../integrations/luxand/luxand.client.js';

import KycController from '../controllers/kyc.controller.js';

import { kycRateLimiter } from '../middleware/rateLimiter.middleware.js';
import authenticate from '../middleware/auth.middleware.js';
import validateRequest from '../middleware/validation.middleware.js';

import { submitKycIdentitySchema } from '../schemas/kyc.schema.js';
import type { RequestHandler } from 'express';

const authRepository = new AuthRepository(prisma);
const kycRepository = new KycRepository(prisma);

const dojahClient = new DojahClient(logger);
const luxandClient = new LuxandClient(logger);

const kycService = new KycService(
  kycRepository,
  authRepository,
  dojahClient,
  luxandClient,
  logger,
);

const kycController = new KycController(kycService);

interface KycRouteDependencies {
  controller: KycController;
  authenticate: RequestHandler;
  validateKycSubmission: RequestHandler;
  kycRateLimiter: RequestHandler;
}

const kycRouteDependencies: KycRouteDependencies = {
  controller: kycController,
  authenticate: authenticate(authRepository),
  validateKycSubmission: validateRequest(submitKycIdentitySchema),
  kycRateLimiter,
};

export default kycRouteDependencies;
