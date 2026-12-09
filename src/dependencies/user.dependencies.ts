import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

import UserRepository from '../repositories/user.repository.js';
import UserService from '../services/user.service.js';
import UserController from '../controllers/user.controller.js';

export const userRepository = new UserRepository(prisma);

export const userService = new UserService(userRepository, logger);

export const userController = new UserController(userService);
