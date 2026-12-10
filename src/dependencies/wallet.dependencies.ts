import { prisma } from '../config/database.js';

import WalletRepository from '../repositories/wallet.repository.js';
import WalletService from '../services/wallet.service.js';
import WalletController from '../controllers/wallet.controller.js';

export const walletRepository = new WalletRepository(prisma);

export const walletService = new WalletService(walletRepository);

export const walletController = new WalletController(walletService);
