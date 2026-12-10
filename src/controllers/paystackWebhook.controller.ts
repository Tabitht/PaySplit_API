import type { Request, Response, NextFunction } from 'express';

import type { ProcessSalaryWebhookInput } from '../services/salaryPayment.service.js';
import SalaryPaymentService from '../services/salaryPayment.service.js';

class PaystackWebhookController {
  constructor(private readonly service: SalaryPaymentService) {}

  async receive(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({
          success: false,
          message: 'Paystack webhook requires a raw JSON request body.',
        });
        return;
      }

      const input: ProcessSalaryWebhookInput = {
        rawBody: req.body,
        signature: req.header('x-paystack-signature'),
      };

      const result = await this.service.processWebhook(input);
      res.status(200).json({ success: true, received: true, ...result });
    } catch (error) {
      next(error);
    }
  }
}

export default PaystackWebhookController;
