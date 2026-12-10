import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import SalaryAccountRepository from '../repositories/salaryAccount.repository.js';
import SalaryAccountService from '../services/salaryAccount.service.js';
import SalaryAccountController from '../controllers/salaryAccount.controller.js';

import PaystackDvaIntegration from '../integrations/paystack/paystackDva.integration.js';

export const salaryAccountRepository = new SalaryAccountRepository(prisma);

export const paystackDvaIntegration = new PaystackDvaIntegration();

export const salaryAccountService = new SalaryAccountService(
  salaryAccountRepository,
  paystackDvaIntegration,
  logger,
);

export const salaryAccountController = new SalaryAccountController(
  salaryAccountService,
);
