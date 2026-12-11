import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import SalaryAccountRepository from '../repositories/salaryAccount.repository.js';
import MonnifySalaryAccountService from '../services/monnifySalaryAccount.service.js';
import MonnifySalaryAccountController from '../controllers/monnifySalaryAccount.controller.js';

import MonnifyApiIntegration from '../integrations/monnify/monnifyApi.integration.js';
import MonnifyReservedAccountIntegration from '../integrations/monnify/monnifyReservedAccount.integration.js';

export const monnifySalaryAccountRepository =
  new SalaryAccountRepository(prisma);

export const monnifyApiIntegration = new MonnifyApiIntegration();

export const monnifyReservedAccountIntegration =
  new MonnifyReservedAccountIntegration(monnifyApiIntegration);

export const monnifySalaryAccountService =
  new MonnifySalaryAccountService(
    monnifySalaryAccountRepository,
    monnifyReservedAccountIntegration,
    logger,
  );

export const monnifySalaryAccountController =
  new MonnifySalaryAccountController(monnifySalaryAccountService);
