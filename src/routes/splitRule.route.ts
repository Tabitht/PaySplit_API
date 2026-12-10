import { Router } from 'express';

import { authenticate } from '../dependencies/auth.dependencies.js';
import { splitRuleController } from '../dependencies/splitRule.dependencies.js';
import { requireCompletedOnboarding } from '../dependencies/onboarding.dependencies.js';

import validateRequest from '../middleware/validation.middleware.js';

import {
  createSplitRuleSchema,
  updateSplitRuleSchema,
} from '../schemas/splitRule.schema.js';

/**
 * @swagger
 * tags:
 *   name: Split Rules
 *   description: Create and manage automatic salary allocation rules.
 *
 * components:
 *   schemas:
 *     CreateSplitRule:
 *       type: object
 *       required:
 *         - name
 *         - destinationType
 *         - allocationMethod
 *         - priority
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 100
 *           example: Monthly Rent
 *         destinationType:
 *           type: string
 *           enum: [WALLET, BENEFICIARY]
 *           description: The type of destination receiving the allocation.
 *         walletId:
 *           type: string
 *           description: Required only when destinationType is WALLET.
 *           example: cmxxxxxxxxxxxxxxxxxxxxxxxx
 *         beneficiaryId:
 *           type: string
 *           description: Required only when destinationType is BENEFICIARY.
 *           example: cmxxxxxxxxxxxxxxxxxxxxxxxx
 *         allocationMethod:
 *           type: string
 *           enum: [FIXED, PERCENTAGE]
 *         fixedAmount:
 *           type: string
 *           pattern: '^[1-9]\d*$'
 *           description: Positive whole amount in kobo. Required for FIXED allocation.
 *           example: '5000000'
 *         percentageBps:
 *           type: integer
 *           minimum: 1
 *           maximum: 10000
 *           description: Percentage in basis points. 1000 means 10%; required for PERCENTAGE allocation.
 *           example: 2000
 *         priority:
 *           type: integer
 *           minimum: 1
 *           maximum: 10
 *           description: Execution order. Lower numbers have higher priority.
 *           example: 1
 *
 *     UpdateSplitRule:
 *       type: object
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           maxLength: 100
 *         allocationMethod:
 *           type: string
 *           enum: [FIXED, PERCENTAGE]
 *         fixedAmount:
 *           type: string
 *           nullable: true
 *           description: Positive whole amount in kobo. Required when changing to FIXED.
 *         percentageBps:
 *           type: integer
 *           nullable: true
 *           minimum: 1
 *           maximum: 10000
 *           description: Required when changing to PERCENTAGE.
 *         priority:
 *           type: integer
 *           minimum: 1
 *           maximum: 10
 *
 *     SplitRule:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         destinationType:
 *           type: string
 *           enum: [WALLET, BENEFICIARY]
 *         walletId:
 *           type: string
 *           nullable: true
 *         beneficiaryId:
 *           type: string
 *           nullable: true
 *         destinationName:
 *           type: string
 *         allocationMethod:
 *           type: string
 *           enum: [FIXED, PERCENTAGE]
 *         fixedAmount:
 *           type: string
 *           nullable: true
 *           description: Amount in kobo.
 *         percentageBps:
 *           type: integer
 *           nullable: true
 *         priority:
 *           type: integer
 *         status:
 *           type: string
 *           enum: [DRAFT, ACTIVE, PAUSED]
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *
 *     SplitRuleDetails:
 *       allOf:
 *         - $ref: '#/components/schemas/SplitRule'
 *         - type: object
 *           properties:
 *             destination:
 *               type: object
 *               properties:
 *                 id:
 *                   type: string
 *                 name:
 *                   type: string
 *                 type:
 *                   type: string
 *                   enum: [WALLET, BENEFICIARY]
 *
 *     ApiError:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           example: false
 *         message:
 *           type: string
 *           example: Validation failed.
 *
 *   examples:
 *     CreateFixedWalletRule:
 *       summary: Allocate a fixed amount to a wallet
 *       value:
 *         name: Monthly Rent
 *         destinationType: WALLET
 *         walletId: cmxxxxxxxxxxxxxxxxxxxxxxxx
 *         allocationMethod: FIXED
 *         fixedAmount: '5000000'
 *         priority: 1
 *
 *     CreatePercentageWalletRule:
 *       summary: Allocate a percentage to a wallet
 *       value:
 *         name: Emergency Savings
 *         destinationType: WALLET
 *         walletId: cmxxxxxxxxxxxxxxxxxxxxxxxx
 *         allocationMethod: PERCENTAGE
 *         percentageBps: 2000
 *         priority: 2
 *
 *     CreateFixedBeneficiaryRule:
 *       summary: Allocate a fixed amount to a beneficiary
 *       value:
 *         name: Family Allowance
 *         destinationType: BENEFICIARY
 *         beneficiaryId: cmxxxxxxxxxxxxxxxxxxxxxxxx
 *         allocationMethod: FIXED
 *         fixedAmount: '10000000'
 *         priority: 3
 */

const router: Router = Router();

/**
 * @swagger
 * /split-rules:
 *   post:
 *     summary: Create a draft split rule
 *     description: |
 *       Creates a salary allocation rule in DRAFT status.
 *
 *       Exactly one destination ID must be provided:
 *       - WALLET requires walletId.
 *       - BENEFICIARY requires beneficiaryId.
 *
 *       FIXED requires fixedAmount only, expressed in kobo.
 *       PERCENTAGE requires percentageBps only.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateSplitRule'
 *           examples:
 *             fixedWallet:
 *               $ref: '#/components/examples/CreateFixedWalletRule'
 *             percentageWallet:
 *               $ref: '#/components/examples/CreatePercentageWalletRule'
 *             fixedBeneficiary:
 *               $ref: '#/components/examples/CreateFixedBeneficiaryRule'
 *     responses:
 *       201:
 *         description: Draft split rule created.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Split rule created successfully.
 *                 data:
 *                   $ref: '#/components/schemas/SplitRule'
 *       400:
 *         description: Invalid request body or allocation configuration.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Wallet or beneficiary not found.
 *       409:
 *         description: A rule already exists for this destination.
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
 *     description: Returns the user's split rules and their destination names.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Split rules retrieved.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Split rules retrieved successfully.
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/SplitRule'
 *       401:
 *         description: Authentication required.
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
 *     description: Returns a split rule including its destination details.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID of the split rule.
 *     responses:
 *       200:
 *         description: Split rule retrieved.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/SplitRuleDetails'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Split rule not found.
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
 *     description: |
 *       Updates the name, allocation method, allocation value or priority.
 *
 *       Active rules cannot be edited.
 *
 *       When changing allocation values, allocationMethod must also be
 *       supplied. FIXED requires fixedAmount; PERCENTAGE requires
 *       percentageBps.
 *     tags: [Split Rules]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ruleId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateSplitRule'
 *           examples:
 *             changeFixedAmount:
 *               summary: Change the fixed allocation amount
 *               value:
 *                 allocationMethod: FIXED
 *                 fixedAmount: '7500000'
 *             changePercentage:
 *               summary: Change to percentage allocation
 *               value:
 *                 allocationMethod: PERCENTAGE
 *                 percentageBps: 2500
 *             changePriority:
 *               summary: Change execution priority
 *               value:
 *                 priority: 2
 *     responses:
 *       200:
 *         description: Split rule updated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/SplitRule'
 *       400:
 *         description: Invalid update data.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Split rule not found.
 *       409:
 *         description: Active rule cannot be updated.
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
 *     description: |
 *       Activates a draft rule after checking onboarding, KYC eligibility
 *       and the user's active percentage allocation total.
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
 *         description: Split rule activated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/SplitRule'
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Onboarding or KYC requirements are incomplete.
 *       404:
 *         description: Split rule not found.
 *       409:
 *         description: Rule cannot be activated or percentage allocation exceeds the allowed total.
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
 *     description: Prevents this rule from participating in future split executions.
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
 *         description: Split rule paused.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/SplitRule'
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Split rule not found.
 *       409:
 *         description: Rule cannot be paused.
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
 *     description: |
 *       Reactivates a paused rule after checking onboarding, KYC eligibility
 *       and percentage allocation limits.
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
 *         description: Split rule resumed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/SplitRule'
 *       401:
 *         description: Authentication required.
 *       403:
 *         description: Onboarding or KYC requirements are incomplete.
 *       404:
 *         description: Split rule not found.
 *       409:
 *         description: Rule cannot be resumed or percentage allocation exceeds the allowed total.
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
 *     description: Marks the rule as deleted. It will no longer participate in future allocations.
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
 *         description: Split rule deleted.
 *       401:
 *         description: Authentication required.
 *       404:
 *         description: Split rule not found.
 */
router.delete(
  '/:ruleId',
  authenticate,
  splitRuleController.deleteRule.bind(splitRuleController),
);

export default router;
