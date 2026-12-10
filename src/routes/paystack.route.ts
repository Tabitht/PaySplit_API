import { Router, type Router as ExpressRouter } from 'express';

import { paystackWebhookController } from '../dependencies/salaryPayment.dependencies.js';

const router: ExpressRouter = Router();

/**
 * @openapi
 * /paystack/webhook:
 *   post:
 *     summary: Receive Paystack test-mode webhook events
 *     description: Verifies the x-paystack-signature against the exact raw request body before processing salary payment or transfer events. Configure this URL in the Paystack test dashboard.
 *     tags: [Paystack]
 *     parameters:
 *       - in: header
 *         name: x-paystack-signature
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Webhook accepted or already processed.
 *       400:
 *         description: Invalid raw JSON body or webhook payload.
 *       401:
 *         description: Invalid webhook signature.
 *       503:
 *         description: Event processing failed and Paystack may retry.
 */
router.post(
  '/webhook',
  paystackWebhookController.receive.bind(paystackWebhookController),
);

export default router;
