ALTER TYPE "SalaryLedgerEntryType"
ADD VALUE 'SPLIT_RESERVATION';

ALTER TYPE "SalaryLedgerEntryType"
ADD VALUE 'SPLIT_SETTLEMENT';

ALTER TABLE "SplitExecution"
ADD COLUMN "pendingAmount" BIGINT NOT NULL DEFAULT 0;

ALTER TABLE "SplitExecution"
ADD CONSTRAINT "SplitExecution_pendingAmount_check"
CHECK ("pendingAmount" >= 0);
