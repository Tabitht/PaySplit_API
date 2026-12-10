CREATE TYPE "SalaryLedgerEntryType" AS ENUM ('SALARY_CREDIT', 'SPLIT_DEBIT', 'SPLIT_REFUND');
CREATE TYPE "BeneficiaryTransferStatus" AS ENUM ('QUEUED', 'PROCESSING', 'PENDING', 'SUCCESSFUL', 'FAILED', 'UNKNOWN');

CREATE TABLE "SalaryLedgerEntry" (
    "id" TEXT NOT NULL,
    "salaryAccountId" TEXT NOT NULL,
    "type" "SalaryLedgerEntryType" NOT NULL,
    "amount" BIGINT NOT NULL,
    "balanceBefore" BIGINT NOT NULL,
    "balanceAfter" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryLedgerEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SalaryLedgerEntry_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "SalaryLedgerEntry_balance_check" CHECK ("balanceBefore" >= 0 AND "balanceAfter" >= 0)
);

CREATE TABLE "BeneficiaryTransfer" (
    "id" TEXT NOT NULL,
    "allocationId" TEXT NOT NULL,
    "beneficiaryId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "BeneficiaryTransferStatus" NOT NULL DEFAULT 'QUEUED',
    "amount" BIGINT NOT NULL,
    "recipientCode" TEXT,
    "transferCode" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BeneficiaryTransfer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BeneficiaryTransfer_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "BeneficiaryTransfer_attempts_check" CHECK ("attempts" >= 0)
);

ALTER TABLE "SplitExecution"
ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "SplitExecution_idempotencyKey_key" ON "SplitExecution"("idempotencyKey");
CREATE UNIQUE INDEX "SplitExecution_salaryPaymentId_key" ON "SplitExecution"("salaryPaymentId");
CREATE UNIQUE INDEX "SalaryLedgerEntry_reference_key" ON "SalaryLedgerEntry"("reference");
CREATE INDEX "SalaryLedgerEntry_salaryAccountId_createdAt_idx" ON "SalaryLedgerEntry"("salaryAccountId", "createdAt");
CREATE INDEX "SalaryLedgerEntry_type_createdAt_idx" ON "SalaryLedgerEntry"("type", "createdAt");
CREATE UNIQUE INDEX "BeneficiaryTransfer_allocationId_key" ON "BeneficiaryTransfer"("allocationId");
CREATE UNIQUE INDEX "BeneficiaryTransfer_reference_key" ON "BeneficiaryTransfer"("reference");
CREATE INDEX "BeneficiaryTransfer_status_nextAttemptAt_idx" ON "BeneficiaryTransfer"("status", "nextAttemptAt");
CREATE INDEX "BeneficiaryTransfer_beneficiaryId_createdAt_idx" ON "BeneficiaryTransfer"("beneficiaryId", "createdAt");

ALTER TABLE "SalaryLedgerEntry"
ADD CONSTRAINT "SalaryLedgerEntry_salaryAccountId_fkey"
FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BeneficiaryTransfer"
ADD CONSTRAINT "BeneficiaryTransfer_allocationId_fkey"
FOREIGN KEY ("allocationId") REFERENCES "SplitExecutionAllocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BeneficiaryTransfer"
ADD CONSTRAINT "BeneficiaryTransfer_beneficiaryId_fkey"
FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
