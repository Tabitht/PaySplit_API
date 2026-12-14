import { prisma } from '../config/database.js';

import DashboardRepository from '../repositories/dashboard.repository.js';
import DashboardService from '../services/dashboard.service.js';
import DashboardController from '../controllers/dashboard.controller.js';
import { transactionService } from './transaction.dependencies.js';

export const dashboardRepository = new DashboardRepository(prisma);

export const dashboardService = new DashboardService(
  dashboardRepository,
  transactionService,
);

export const dashboardController = new DashboardController(dashboardService);
