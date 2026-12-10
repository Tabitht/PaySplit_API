import { prisma } from '../config/database.js';

import SplitExecutionRepository from '../repositories/splitExecution.repository.js';
import SplitExecutionService from '../services/splitExecution.service.js';
import SplitExecutionController from '../controllers/splitExecution.controller.js';

export const splitExecutionRepository =
  new SplitExecutionRepository(prisma);

export const splitExecutionService =
  new SplitExecutionService(splitExecutionRepository);

export const splitExecutionController =
  new SplitExecutionController(splitExecutionService);
