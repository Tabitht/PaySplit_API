import {
  Router,
  type Router as ExpressRouter,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { splitExecutionService } from '../dependencies/splitExecution.dependencies.js';
import { AppError } from '../utils/appError.util.js';

const router: ExpressRouter = Router();

router.post('/webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.header('x-paystack-signature');
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body));

    if (!signature) {
      throw new AppError('Invalid Paystack webhook signature.', 401);
    }

    if (!env.PAYSTACK_WEBHOOK_SECRET) {
      throw new AppError('Paystack webhook verification is not configured.', 503);
    }

    const expected = createHmac('sha512', env.PAYSTACK_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      throw new AppError('Invalid Paystack webhook signature.', 401);
    }

    const payload = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      data?: {
        amount?: number;
        reference?: string;
        customer?: { customer_code?: string };
      };
    };

    if (payload.event !== 'charge.success' || !payload.data) {
      res.status(200).json({ success: true, received: true });
      return;
    }

    const amount = Number(payload.data.amount);
    const providerReference = payload.data.reference?.trim();
    const customerCode = payload.data.customer?.customer_code?.trim();

    if (!Number.isSafeInteger(amount) || amount <= 0 || !providerReference) {
      throw new AppError('Invalid confirmed payment payload.', 400);
    }

    if (!customerCode) {
      throw new AppError('Payment customer could not be identified.', 422);
    }

    const account = await prisma.salaryAccount.findFirst({
      where: { providerCustomerCode: customerCode, status: 'ACTIVE' },
    });

    if (!account) {
      throw new AppError('Salary account could not be identified.', 404);
    }

    await splitExecutionService.processConfirmedSalaryPayment(
      account.userId,
      providerReference,
      BigInt(amount),
    );

    res.status(200).json({ success: true, received: true });
  } catch (error) {
    next(error);
  }
});

export default router;
