import { prisma } from '../config/database.js';

import SplitRuleRepository from '../repositories/splitRule.repository.js';
import SplitRuleService from '../services/splitRule.service.js';
import SplitRuleController from '../controllers/splitRule.controller.js';

export const splitRuleRepository = new SplitRuleRepository(prisma);

export const splitRuleService = new SplitRuleService(splitRuleRepository);

export const splitRuleController = new SplitRuleController(splitRuleService);
