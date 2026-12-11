import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import PaystackWebhookRepository from '../repositories/paystackWebhook.repository.js';
import MonnifySalaryPaymentService from '../services/monnifySalaryPayment.service.js';
import MonnifyWebhookController from '../controllers/monnifyWebhook.controller.js';

import MonnifyWebhookIntegration from '../integrations/monnify/monnifyWebhook.integration.js';
import MonnifyPaymentsIntegration from '../integrations/monnify/monnifyPayments.integration.js';

import { monnifyApiIntegration } from './monnifySalaryAccount.dependencies.js';
import { splitExecutionService } from './splitExecution.dependencies.js';

export const monnifyWebhookRepository = new PaystackWebhookRepository(prisma);
export const monnifyWebhookIntegration = new MonnifyWebhookIntegration();
export const monnifyPaymentsIntegration = new MonnifyPaymentsIntegration(
  monnifyApiIntegration,
);

export const monnifySalaryPaymentService =
  new MonnifySalaryPaymentService(
    monnifyWebhookRepository,
    monnifyWebhookIntegration,
    monnifyPaymentsIntegration,
    splitExecutionService,
    logger,
  );

export const monnifyWebhookController = new MonnifyWebhookController(
  monnifySalaryPaymentService,
);
