import { describe, expect, it } from '@jest/globals';

import { SplitRuleAllocationMethod } from '../../../src/generated/prisma/client.js';
import { calculateRequestedSplitAmount } from '../../../src/utils/splitAllocation.util.js';

describe('calculateRequestedSplitAmount', () => {
  it('calculates each percentage from the original salary amount', () => {
    const salaryAmount = BigInt(10001);
    const rule = {
      allocationMethod: SplitRuleAllocationMethod.PERCENTAGE,
      fixedAmount: null,
      percentageBps: 2500,
    };

    expect(calculateRequestedSplitAmount(salaryAmount, rule)).toBe(
      BigInt(2500),
    );
    expect(calculateRequestedSplitAmount(salaryAmount, rule)).toBe(
      BigInt(2500),
    );
  });

  it('rounds fractional minor units down without exceeding the allocation', () => {
    expect(
      calculateRequestedSplitAmount(BigInt(999), {
        allocationMethod: SplitRuleAllocationMethod.PERCENTAGE,
        fixedAmount: null,
        percentageBps: 3333,
      }),
    ).toBe(BigInt(332));
  });

  it('returns the requested fixed amount unchanged', () => {
    expect(
      calculateRequestedSplitAmount(BigInt(5000), {
        allocationMethod: SplitRuleAllocationMethod.FIXED,
        fixedAmount: BigInt(1200),
        percentageBps: null,
      }),
    ).toBe(BigInt(1200));
  });
});
