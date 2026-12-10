CREATE TYPE "SplitExecutionType" AS ENUM ('AUTOMATIC', 'MANUAL');
CREATE TYPE "SplitExecutionStatus" AS ENUM ('PENDING', 'SUCCESSFUL', 'PARTIALLY_COMPLETED', 'FAILED');
CREATE TYPE "SplitAllocationStatus" AS ENUM ('SUCCESSFUL', 'PENDING', 'FAILED', 'SKIPPED_INSUFFICIENT_FUNDS', 'SKIPPED_ELIGIBILITY');
CREATE TYPE "SalaryPaymentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'FAILED');

ALTER TABLE "SalaryAccount"
ADD COLUMN "availableBalance" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "SalaryAccount"
ADD CONSTRAINT "SalaryAccount_availableBalance_check"
CHECK ("availableBalance" >= 0);

CREATE TABLE "SalaryPayment" (
    "id" TEXT NOT NULL,
    "salaryAccountId" TEXT NOT NULL,
    "providerReference" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "SalaryPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "SalaryPayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SalaryPayment_amount_check" CHECK ("amount" > 0)
);

CREATE TABLE "SplitExecution" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "salaryAccountId" TEXT,
    "salaryPaymentId" TEXT,
    "type" "SplitExecutionType" NOT NULL,
    "status" "SplitExecutionStatus" NOT NULL,
    "salaryAmount" BIGINT NOT NULL,
    "allocatedAmount" BIGINT NOT NULL DEFAULT 0,
    "remainingAmount" BIGINT NOT NULL DEFAULT 0,
    "walletAmount" BIGINT NOT NULL DEFAULT 0,
    "beneficiaryAmount" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SplitExecution_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SplitExecutionAllocation" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "ruleId" TEXT,
    "ruleName" TEXT NOT NULL,
    "destinationType" "SplitRuleDestinationType" NOT NULL,
    "destinationId" TEXT,
    "destinationName" TEXT NOT NULL,
    "allocationMethod" "SplitRuleAllocationMethod" NOT NULL,
    "requestedAmount" BIGINT NOT NULL,
    "actualAmount" BIGINT NOT NULL DEFAULT 0,
    "priority" INTEGER NOT NULL,
    "status" "SplitAllocationStatus" NOT NULL,
    "reason" TEXT,
    "transactionReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SplitExecutionAllocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SalaryPayment_providerReference_key" ON "SalaryPayment"("providerReference");
CREATE INDEX "SalaryPayment_salaryAccountId_receivedAt_idx" ON "SalaryPayment"("salaryAccountId", "receivedAt");
CREATE INDEX "SalaryPayment_status_receivedAt_idx" ON "SalaryPayment"("status", "receivedAt");

CREATE INDEX "SplitExecution_userId_createdAt_idx" ON "SplitExecution"("userId", "createdAt");
CREATE INDEX "SplitExecution_salaryPaymentId_idx" ON "SplitExecution"("salaryPaymentId");
CREATE INDEX "SplitExecution_salaryAccountId_createdAt_idx" ON "SplitExecution"("salaryAccountId", "createdAt");

CREATE INDEX "SplitExecutionAllocation_executionId_priority_idx" ON "SplitExecutionAllocation"("executionId", "priority");
CREATE INDEX "SplitExecutionAllocation_ruleId_idx" ON "SplitExecutionAllocation"("ruleId");
CREATE UNIQUE INDEX "SplitExecutionAllocation_transactionReference_key" ON "SplitExecutionAllocation"("transactionReference");

ALTER TABLE "SalaryPayment"
ADD CONSTRAINT "SalaryPayment_salaryAccountId_fkey"
FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_salaryAccountId_fkey"
FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_salaryPaymentId_fkey"
FOREIGN KEY ("salaryPaymentId") REFERENCES "SalaryPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SplitExecutionAllocation"
ADD CONSTRAINT "SplitExecutionAllocation_executionId_fkey"
FOREIGN KEY ("executionId") REFERENCES "SplitExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
