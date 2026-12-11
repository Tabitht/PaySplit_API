import { Router, type Router as ExpressRouter } from 'express';

import { monnifyWebhookController } from '../dependencies/monnifySalaryPayment.dependencies.js';

const router: ExpressRouter = Router();

/**
 * @openapi
 * /monnify/webhook:
 *   post:
 *     summary: Receive Monnify transaction webhook events
 *     description: Verifies the monnify-signature against the exact raw request body before processing salary account payments.
 *     tags: [Monnify]
 *     parameters:
 *       - in: header
 *         name: monnify-signature
 *         required: false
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
 *         description: Event processing failed and Monnify may retry.
 */
router.post(
  '/webhook',
  monnifyWebhookController.receive.bind(monnifyWebhookController),
);

export default router;
