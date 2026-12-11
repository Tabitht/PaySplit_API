import type { NextFunction, Request, Response } from 'express';

import type { IKycService } from '../interfaces/kyc.interface.js';
import type { SubmitKycIdentityInput } from '../schemas/kyc.schema.js';

import { AppError } from '../utils/appError.util.js';

class KycController {
  constructor(private readonly kycService: IKycService) {}

  getProfile = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const profile = await this.kycService.getKycProfile(userId);

      res.status(200).json({
        success: true,
        message: profile
          ? 'KYC profile retrieved successfully.'
          : 'No KYC profile was found for this account.',
        data: profile,
      });
    } catch (error: unknown) {
      next(error);
    }
  };

  submitIdentity = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const body = req.body as SubmitKycIdentityInput;

      const result = await this.kycService.submitIdentity({
        userId,
        identityType: body.identityType,
        identityNumber: body.identityNumber,
      });

      res.status(200).json({
        success: true,
        message: result.message,
        data: result.profile,
      });
    } catch (error: unknown) {
      next(error);
    }
  };

  submitLiveness = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const contentType = req.header('content-type')?.split(';')[0]?.trim();
      const supportedContentTypes = ['image/jpeg', 'image/png', 'image/webp'];

      if (!contentType || !supportedContentTypes.includes(contentType)) {
        throw new AppError(
          'Submit the selfie as a JPEG, PNG, or WebP image.',
          415,
        );
      }

      if (!Buffer.isBuffer(req.body) || req.body.byteLength === 0) {
        throw new AppError('A selfie image is required.', 400);
      }

      const result = await this.kycService.submitLiveness({
        userId,
        photo: req.body,
        contentType,
      });

      res.status(200).json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (error: unknown) {
      next(error);
    }
  };
}

export default KycController;
