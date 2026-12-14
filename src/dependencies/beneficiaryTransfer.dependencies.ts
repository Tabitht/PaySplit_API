import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import PaystackTransferIntegration from '../integrations/paystack/paystackTransfer.integration.js';
import BeneficiaryTransferRepository from '../repositories/beneficiaryTransfer.repository.js';
import BeneficiaryTransferService from '../services/beneficiaryTransfer.service.js';
import BeneficiaryTransferWorker from '../jobs/workers/beneficiary-transfer.worker.js';
import BeneficiaryTransferController from '../controllers/beneficiaryTransfer.controller.js';
import { notificationService } from './notification.dependencies.js';

export const beneficiaryTransferRepository = new BeneficiaryTransferRepository(
  prisma,
);

export const paystackTransferIntegration = new PaystackTransferIntegration();

export const beneficiaryTransferService = new BeneficiaryTransferService(
  beneficiaryTransferRepository,
  paystackTransferIntegration,
  logger,
  notificationService,
);

export const beneficiaryTransferWorker = new BeneficiaryTransferWorker(
  beneficiaryTransferService,
  logger,
);

export const beneficiaryTransferController = new BeneficiaryTransferController(
  beneficiaryTransferService,
);
