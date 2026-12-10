import { z } from 'zod';

import {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
} from '../generated/prisma/client.js';

const fixedAmountSchema = z
  .string()
  .regex(/^[1-9]\d*$/, 'Fixed amount must be a positive whole number.')
  .refine((value) => {
    try {
      return BigInt(value) <= 9223372036854775807n;
    } catch {
      return false;
    }
  }, 'Fixed amount exceeds the supported limit.');

export const createSplitRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    destinationType: z.enum(SplitRuleDestinationType),
    walletId: z.string().cuid().optional(),
    beneficiaryId: z.string().cuid().optional(),
    allocationMethod: z.enum(SplitRuleAllocationMethod),
    fixedAmount: fixedAmountSchema.optional(),
    percentageBps: z.number().int().min(1).max(10000).optional(),
    priority: z.number().int().min(1).max(10),
  })
  .superRefine((data, ctx) => {
    const hasWallet = data.walletId !== undefined;
    const hasBeneficiary = data.beneficiaryId !== undefined;

    if (
      data.destinationType === SplitRuleDestinationType.WALLET &&
      (!hasWallet || hasBeneficiary)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'A wallet rule must contain walletId only.',
        path: ['walletId'],
      });
    }

    if (
      data.destinationType === SplitRuleDestinationType.BENEFICIARY &&
      (!hasBeneficiary || hasWallet)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'A beneficiary rule must contain beneficiaryId only.',
        path: ['beneficiaryId'],
      });
    }

    if (
      data.allocationMethod === SplitRuleAllocationMethod.FIXED &&
      (data.fixedAmount === undefined || data.percentageBps !== undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Fixed allocation requires fixedAmount only.',
        path: ['fixedAmount'],
      });
    }

    if (
      data.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE &&
      (data.percentageBps === undefined || data.fixedAmount !== undefined)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Percentage allocation requires percentageBps only.',
        path: ['percentageBps'],
      });
    }
  });

export const updateSplitRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    allocationMethod: z.enum(SplitRuleAllocationMethod).optional(),
    fixedAmount: fixedAmountSchema.nullable().optional(),
    percentageBps: z.number().int().min(1).max(10000).nullable().optional(),
    priority: z.number().int().min(1).max(10).optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided.',
  )
  .refine(
    (data) =>
      (data.fixedAmount === undefined && data.percentageBps === undefined) ||
      data.allocationMethod !== undefined,
    {
      message:
        'Allocation method must be provided when changing allocation values.',
      path: ['allocationMethod'],
    },
  )
  .superRefine((data, ctx) => {
    if (data.allocationMethod === SplitRuleAllocationMethod.FIXED) {
      if (data.fixedAmount === undefined || data.fixedAmount === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'A fixed allocation requires fixedAmount.',
          path: ['fixedAmount'],
        });
      }

      if (data.percentageBps !== undefined && data.percentageBps !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'A fixed allocation cannot include percentageBps.',
          path: ['percentageBps'],
        });
      }
    }

    if (data.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE) {
      if (data.percentageBps === undefined || data.percentageBps === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'A percentage allocation requires percentageBps.',
          path: ['percentageBps'],
        });
      }

      if (data.fixedAmount !== undefined && data.fixedAmount !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'A percentage allocation cannot include fixedAmount.',
          path: ['fixedAmount'],
        });
      }
    }
  });

export type CreateSplitRuleInput = z.infer<typeof createSplitRuleSchema>;
export type UpdateSplitRuleInput = z.infer<typeof updateSplitRuleSchema>;
