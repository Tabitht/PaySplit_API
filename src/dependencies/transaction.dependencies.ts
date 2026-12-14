import { prisma } from '../config/database.js';

import TransactionRepository from '../repositories/transaction.repository.js';
import TransactionService from '../services/transaction.service.js';
import TransactionController from '../controllers/transaction.controller.js';

export const transactionRepository = new TransactionRepository(prisma);

export const transactionService = new TransactionService(transactionRepository);

export const transactionController = new TransactionController(
  transactionService,
);
