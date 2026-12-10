import { SplitRuleAllocationMethod } from '../generated/prisma/client.js';

export interface SplitAllocationRuleAmount {
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount: bigint | null;
  percentageBps: number | null;
}

export const calculateRequestedSplitAmount = (
  originalSalaryAmount: bigint,
  rule: SplitAllocationRuleAmount,
): bigint => {
  if (rule.allocationMethod === SplitRuleAllocationMethod.FIXED) {
    return rule.fixedAmount ?? BigInt(0);
  }

  return (
    (originalSalaryAmount * BigInt(rule.percentageBps ?? 0)) / BigInt(10000)
  );
};
