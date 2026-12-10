import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { splitExecutionController } from '../dependencies/splitExecution.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';

const router: Router = Router();

/**
 * @openapi
 * /split-executions/preview-run-now:
 *   post:
 *     summary: Preview a manual salary split
 *     description: Previews eligible wallet allocations and beneficiary transfers without reserving or moving funds. Amounts are returned in kobo.
 *     tags: [Split Executions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Manual split preview retrieved successfully.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Account onboarding is incomplete.
 *       422:
 *         description: No confirmed salary balance is available.
 */
router.post(
  '/preview-run-now',
  authenticate,
  requireCompletedOnboarding,
  splitExecutionController.previewRunNow.bind(splitExecutionController),
);

/**
 * @openapi
 * /split-executions/run-now:
 *   post:
 *     summary: Execute a manual salary split
 *     description: Executes eligible wallet allocations and queues beneficiary transfers. The user must confirm the preview and provide a unique idempotency key.
 *     tags: [Split Executions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: header
 *         name: Idempotency-Key
 *         required: true
 *         schema:
 *           type: string
 *           maxLength: 100
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [confirm]
 *             properties:
 *               confirm:
 *                 type: boolean
 *                 enum: [true]
 *     responses:
 *       201:
 *         description: Manual split executed; beneficiary transfers may remain pending.
 *       400:
 *         description: Confirmation or idempotency key is missing or invalid.
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Account onboarding is incomplete.
 *       409:
 *         description: A split is already processing available salary funds.
 *       422:
 *         description: Confirmed salary funds are unavailable.
 */
router.post(
  '/run-now',
  authenticate,
  requireCompletedOnboarding,
  splitExecutionController.runNow.bind(splitExecutionController),
);

/**
 * @openapi
 * /split-executions:
 *   get:
 *     summary: Get split execution history
 *     description: Retrieves salary split executions and their wallet and beneficiary allocation statuses.
 *     tags: [Split Executions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split execution history retrieved successfully.
 *       401:
 *         description: Authentication required.
 */
router.get(
  '/',
  authenticate,
  splitExecutionController.getExecutions.bind(splitExecutionController),
);

/**
 * @openapi
 * /split-executions/{executionId}:
 *   get:
 *     summary: Get a split execution
 *     tags: [Split Executions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: executionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Split execution retrieved successfully.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Split execution not found.
 */
router.get(
  '/:executionId',
  authenticate,
  splitExecutionController.getExecutionById.bind(splitExecutionController),
);

export default router;
