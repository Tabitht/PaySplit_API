import { prisma } from '../config/database.js';

import BeneficiaryRepository from '../repositories/beneficiary.repository.js';
import BeneficiaryService from '../services/beneficiary.service.js';
import PaystackBankIntegration from '../integrations/paystack/paystackBank.integration.js';

import BeneficiaryController from '../controllers/beneficiary.controller.js';

export const beneficiaryRepository = new BeneficiaryRepository(prisma);

export const paystackBankIntegration = new PaystackBankIntegration();

export const beneficiaryService = new BeneficiaryService(
  beneficiaryRepository,
  paystackBankIntegration,
);

export const beneficiaryController = new BeneficiaryController(
  beneficiaryService,
);
