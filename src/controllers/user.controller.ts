import type { Request, Response, NextFunction } from 'express';

import type { IUserProfileService } from '../interfaces/user.interface.js';

import { AppError } from '../utils/appError.util.js';

class UserController {
  constructor(private readonly userService: IUserProfileService) {}

  async getProfile(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const profile = await this.userService.getProfile(userId);

      res.status(200).json({
        message: 'Profile retrieved successfully.',
        data: profile,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const profile = await this.userService.updateProfile(userId, req.body);

      res.status(200).json({
        message: 'Profile completed successfully.',
        data: profile,
      });
    } catch (error) {
      next(error);
    }
  }

  async closeAccount(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      await this.userService.closeAccount(userId, req.body);

      res.status(200).json({
        message: 'Account closed successfully.',
      });
    } catch (error) {
      next(error);
    }
  }
}

export default UserController;
