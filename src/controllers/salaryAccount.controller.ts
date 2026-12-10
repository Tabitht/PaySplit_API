import type { Request, Response } from 'express';

import type { ISalaryAccountService } from '../interfaces/salaryAccount.interface.js';

import {
  submitPaystackIdentificationSchema,
  updateSalarySettingsSchema,
} from '../schemas/salaryAccount.schema.js';

class SalaryAccountController {
  constructor(private readonly salaryAccountService: ISalaryAccountService) {}

  async getSalaryAccount(req: Request, res: Response): Promise<void> {
    const result = await this.salaryAccountService.getSalaryAccount(
      req.auth!.id,
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  }

  async provisionSalaryAccount(req: Request, res: Response): Promise<void> {
    const result = await this.salaryAccountService.provisionSalaryAccount({
      userId: req.auth!.id,
    });

    res.status(202).json({
      success: true,
      ...result,
    });
  }

  async submitCustomerIdentification(
    req: Request,
    res: Response,
  ): Promise<void> {
    const input = submitPaystackIdentificationSchema.parse(req.body);

    const result = await this.salaryAccountService.submitCustomerIdentification(
      {
        userId: req.auth!.id,
        ...input,
      },
    );

    res.status(202).json({
      success: true,
      ...result,
    });
  }

  async getSalarySettings(req: Request, res: Response): Promise<void> {
    const result = await this.salaryAccountService.getSalarySettings(
      req.auth!.id,
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  }

  async updateSalarySettings(req: Request, res: Response): Promise<void> {
    const input = updateSalarySettingsSchema.parse(req.body);

    const result = await this.salaryAccountService.updateExpectedSalarySettings(
      {
        userId: req.auth!.id,
        expectedSalaryDay: input.expectedSalaryDay,
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      },
    );

    res.status(200).json({
      success: true,
      data: result,
    });
  }
}

export default SalaryAccountController;
