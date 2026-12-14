import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import PaystackWebhookIntegration from '../integrations/paystack/paystackWebhook.integration.js';
import PaystackPaymentsIntegration from '../integrations/paystack/paystackPayments.integration.js';
import PaystackWebhookRepository from '../repositories/paystackWebhook.repository.js';
import SalaryPaymentService from '../services/salaryPayment.service.js';
import PaystackWebhookController from '../controllers/paystackWebhook.controller.js';

import { salaryAccountService } from './salaryAccount.dependencies.js';
import { splitExecutionService } from './splitExecution.dependencies.js';
import { beneficiaryTransferService } from './beneficiaryTransfer.dependencies.js';
import { notificationService } from './notification.dependencies.js';

export const paystackWebhookRepository = new PaystackWebhookRepository(prisma);
export const paystackWebhookIntegration = new PaystackWebhookIntegration();
export const paystackPaymentsIntegration = new PaystackPaymentsIntegration();

export const salaryPaymentService = new SalaryPaymentService(
  paystackWebhookRepository,
  paystackWebhookIntegration,
  paystackPaymentsIntegration,
  salaryAccountService,
  splitExecutionService,
  beneficiaryTransferService,
  logger,
  notificationService,
);

export const paystackWebhookController = new PaystackWebhookController(
  salaryPaymentService,
);
