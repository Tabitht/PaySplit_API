import type { Request, Response } from 'express';

import type { IBeneficiaryService } from '../interfaces/beneficiary.interface.js';

class BeneficiaryController {
  constructor(private readonly beneficiaryService: IBeneficiaryService) {}

  async getBanks(_req: Request, res: Response): Promise<void> {
    const banks = await this.beneficiaryService.getBanks();

    res.status(200).json({
      success: true,
      message: 'Supported banks retrieved successfully.',
      data: banks,
    });
  }

  async lookupAccount(req: Request, res: Response): Promise<void> {
    const result = await this.beneficiaryService.lookupAccount(req.body);

    res.status(200).json({
      success: true,
      message:
        'Bank account resolved successfully. Please confirm the account name.',
      data: result,
    });
  }

  async createBeneficiary(req: Request, res: Response): Promise<void> {
    const beneficiary = await this.beneficiaryService.createBeneficiary(
      req.auth!.id,
      req.body,
    );

    res.status(201).json({
      success: true,
      message: 'Beneficiary created successfully.',
      data: beneficiary,
    });
  }

  async getBeneficiaries(req: Request, res: Response): Promise<void> {
    const beneficiaries = await this.beneficiaryService.getBeneficiaries(
      req.auth!.id,
    );

    res.status(200).json({
      success: true,
      message: 'Beneficiaries retrieved successfully.',
      data: beneficiaries,
    });
  }

  async getBeneficiaryById(req: Request, res: Response): Promise<void> {
    const beneficiary = await this.beneficiaryService.getBeneficiaryById(
      req.auth!.id,
      Array.isArray(req.params.beneficiaryId)
        ? req.params.beneficiaryId[0]!
        : req.params.beneficiaryId!,
    );

    res.status(200).json({
      success: true,
      message: 'Beneficiary retrieved successfully.',
      data: beneficiary,
    });
  }

  async updateBeneficiary(req: Request, res: Response): Promise<void> {
    const beneficiary = await this.beneficiaryService.updateBeneficiary(
      req.auth!.id,
      Array.isArray(req.params.beneficiaryId)
        ? req.params.beneficiaryId[0]!
        : req.params.beneficiaryId!,
      req.body,
    );

    res.status(200).json({
      success: true,
      message: 'Beneficiary updated successfully.',
      data: beneficiary,
    });
  }

  async deleteBeneficiary(req: Request, res: Response): Promise<void> {
    await this.beneficiaryService.deleteBeneficiary(
      req.auth!.id,
      Array.isArray(req.params.beneficiaryId)
        ? req.params.beneficiaryId[0]!
        : req.params.beneficiaryId!,
    );

    res.status(200).json({
      success: true,
      message: 'Beneficiary deleted successfully.',
    });
  }
}

export default BeneficiaryController;
