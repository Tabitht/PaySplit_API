import type { Request, Response } from 'express';

import type { IBeneficiaryTransferService } from '../interfaces/beneficiaryTransfer.interface.js';
import type { SubmitBeneficiaryTransferOtpInput } from '../schemas/beneficiaryTransfer.schema.js';

class BeneficiaryTransferController {
  constructor(private readonly service: IBeneficiaryTransferService) {}

  async submitOtp(req: Request, res: Response): Promise<void> {
    const body = req.body as SubmitBeneficiaryTransferOtpInput;
    await this.service.submitOtp(req.auth!.id, body.reference, body.otp);
    res.status(200).json({
      success: true,
      message: 'Transfer authorization submitted to Paystack.',
    });
  }
}

export default BeneficiaryTransferController;
