import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { splitRuleController } from '../dependencies/splitRule.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';

import {
  createSplitRuleSchema,
  updateSplitRuleSchema,
} from '../schemas/splitRule.schema.js';

const router: Router = Router();

/**
 * @swagger
 * tags:
 *   name: Split Rules
 *   description: Salary allocation rule management
 */

/**
 * @swagger
 * /split-rules:
 *   post:
 *     summary: Create a draft split rule
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Draft split rule created
 */
router.post(
  '/',
  authenticate,
  validateRequest(createSplitRuleSchema),
  splitRuleController.createRule.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules:
 *   get:
 *     summary: List the authenticated user's split rules
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split rules retrieved
 */
router.get(
  '/',
  authenticate,
  splitRuleController.getRules.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}:
 *   get:
 *     summary: Get a split rule
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Split rule retrieved
 *       404:
 *         description: Split rule not found
 */
router.get(
  '/:ruleId',
  authenticate,
  splitRuleController.getRuleById.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}:
 *   patch:
 *     summary: Update a draft or paused split rule
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Split rule updated
 */
router.patch(
  '/:ruleId',
  authenticate,
  validateRequest(updateSplitRuleSchema),
  splitRuleController.updateRule.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}/activate:
 *   post:
 *     summary: Activate a draft split rule
 *     description: Requires completed onboarding and KYC eligibility.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split rule activated
 *       403:
 *         description: Onboarding or KYC requirements are incomplete
 */
router.post(
  '/:ruleId/activate',
  authenticate,
  requireCompletedOnboarding,
  splitRuleController.activateRule.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}/pause:
 *   post:
 *     summary: Pause an active split rule
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split rule paused
 */
router.post(
  '/:ruleId/pause',
  authenticate,
  splitRuleController.pauseRule.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}/resume:
 *   post:
 *     summary: Resume a paused split rule
 *     description: Requires completed onboarding and KYC eligibility.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split rule resumed
 *       403:
 *         description: Onboarding or KYC requirements are incomplete
 */
router.post(
  '/:ruleId/resume',
  authenticate,
  requireCompletedOnboarding,
  splitRuleController.resumeRule.bind(splitRuleController),
);

/**
 * @swagger
 * /split-rules/{ruleId}:
 *   delete:
 *     summary: Soft-delete a split rule
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Split rule deleted
 */
router.delete(
  '/:ruleId',
  authenticate,
  splitRuleController.deleteRule.bind(splitRuleController),
);

export default router;
