import type { Request, Response, NextFunction } from 'express';

import type { ProcessMonnifyWebhookInput } from '../services/monnifySalaryPayment.service.js';
import MonnifySalaryPaymentService from '../services/monnifySalaryPayment.service.js';

class MonnifyWebhookController {
  constructor(private readonly service: MonnifySalaryPaymentService) {}

  async receive(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({
          success: false,
          message: 'Monnify webhook requires a raw JSON request body.',
        });
        return;
      }

      const input: ProcessMonnifyWebhookInput = {
        rawBody: req.body,
        signature: req.header('monnify-signature'),
      };

      const result = await this.service.processWebhook(input);
      res.status(200).json({ success: true, received: true, ...result });
    } catch (error) {
      next(error);
    }
  }
}

export default MonnifyWebhookController;
