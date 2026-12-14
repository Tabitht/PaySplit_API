ALTER TYPE "OutboxEmailType" ADD VALUE IF NOT EXISTS 'SALARY_RECEIVED';
ALTER TYPE "OutboxEmailType" ADD VALUE IF NOT EXISTS 'TRANSFER_RECEIPT';
ALTER TYPE "OutboxEmailType" ADD VALUE IF NOT EXISTS 'TRANSFER_FAILED';
ALTER TYPE "OutboxEmailType" ADD VALUE IF NOT EXISTS 'MONTHLY_SUMMARY';

CREATE TYPE "FinancialTransactionType" AS ENUM (
  'SALARY_RECEIVED',
  'WALLET_ALLOCATION',
  'BENEFICIARY_TRANSFER',
  'WALLET_TO_SALARY',
  'FEE',
  'REFUND',
  'REVERSAL'
);

CREATE TYPE "FinancialTransactionStatus" AS ENUM (
  'PENDING',
  'SUCCESSFUL',
  'FAILED',
  'REVERSED',
  'RETRYING'
);

CREATE TYPE "FinancialAccountType" AS ENUM (
  'PROVIDER',
  'SALARY_ACCOUNT',
  'WALLET',
  'BENEFICIARY',
  'PLATFORM'
);

CREATE TYPE "FinancialLedgerSide" AS ENUM ('DEBIT', 'CREDIT');

CREATE TABLE "FinancialTransaction" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "type" "FinancialTransactionType" NOT NULL,
  "status" "FinancialTransactionStatus" NOT NULL,
  "amount" BIGINT NOT NULL,
  "feeAmount" BIGINT NOT NULL DEFAULT 0,
  "description" TEXT,
  "sourceAccountType" "FinancialAccountType" NOT NULL,
  "sourceAccountId" TEXT,
  "destinationAccountType" "FinancialAccountType" NOT NULL,
  "destinationAccountId" TEXT,
  "providerReference" TEXT,
  "relatedSalaryPaymentId" TEXT,
  "relatedWalletTransactionId" TEXT,
  "relatedBeneficiaryTransferId" TEXT,
  "relatedSplitExecutionId" TEXT,
  "relatedSplitAllocationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "FinancialTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FinancialLedgerEntry" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "accountType" "FinancialAccountType" NOT NULL,
  "accountId" TEXT,
  "side" "FinancialLedgerSide" NOT NULL,
  "amount" BIGINT NOT NULL,
  "balanceBefore" BIGINT NOT NULL,
  "balanceAfter" BIGINT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialLedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "optionalEmailEnabled" BOOLEAN NOT NULL DEFAULT true,
  "optionalPushEnabled" BOOLEAN NOT NULL DEFAULT false,
  "optionalSmsEnabled" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "FinancialLedgerEntry"
  ADD CONSTRAINT "FinancialLedgerEntry_amount_check"
  CHECK ("amount" > 0);

CREATE UNIQUE INDEX "FinancialTransaction_reference_key"
  ON "FinancialTransaction"("reference");

CREATE INDEX "FinancialTransaction_userId_createdAt_idx"
  ON "FinancialTransaction"("userId", "createdAt");

CREATE INDEX "FinancialTransaction_userId_status_createdAt_idx"
  ON "FinancialTransaction"("userId", "status", "createdAt");

CREATE INDEX "FinancialTransaction_type_status_createdAt_idx"
  ON "FinancialTransaction"("type", "status", "createdAt");

CREATE INDEX "FinancialTransaction_relatedSalaryPaymentId_idx"
  ON "FinancialTransaction"("relatedSalaryPaymentId");

CREATE INDEX "FinancialTransaction_relatedWalletTransactionId_idx"
  ON "FinancialTransaction"("relatedWalletTransactionId");

CREATE INDEX "FinancialTransaction_relatedBeneficiaryTransferId_idx"
  ON "FinancialTransaction"("relatedBeneficiaryTransferId");

CREATE INDEX "FinancialTransaction_relatedSplitExecutionId_idx"
  ON "FinancialTransaction"("relatedSplitExecutionId");

CREATE INDEX "FinancialTransaction_relatedSplitAllocationId_idx"
  ON "FinancialTransaction"("relatedSplitAllocationId");

CREATE INDEX "FinancialLedgerEntry_transactionId_idx"
  ON "FinancialLedgerEntry"("transactionId");

CREATE INDEX "FinancialLedgerEntry_accountType_accountId_createdAt_idx"
  ON "FinancialLedgerEntry"("accountType", "accountId", "createdAt");

CREATE UNIQUE INDEX "NotificationPreference_userId_key"
  ON "NotificationPreference"("userId");

ALTER TABLE "FinancialTransaction"
  ADD CONSTRAINT "FinancialTransaction_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialLedgerEntry"
  ADD CONSTRAINT "FinancialLedgerEntry_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "FinancialTransaction"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationPreference"
  ADD CONSTRAINT "NotificationPreference_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION "validate_financial_ledger_transaction"()
RETURNS TRIGGER AS $$
DECLARE
  transaction_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    transaction_id := OLD."transactionId";
  ELSE
    transaction_id := NEW."transactionId";
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM "FinancialTransaction"
    WHERE "id" = transaction_id
  ) THEN
    RETURN NULL;
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "FinancialLedgerEntry"
    WHERE "transactionId" = transaction_id
  ) <> 2 THEN
    RAISE EXCEPTION 'A financial transaction must contain exactly two ledger entries.';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "FinancialLedgerEntry"
    WHERE "transactionId" = transaction_id
      AND "side" = 'DEBIT'
  ) <> 1 OR (
    SELECT COUNT(*)
    FROM "FinancialLedgerEntry"
    WHERE "transactionId" = transaction_id
      AND "side" = 'CREDIT'
  ) <> 1 THEN
    RAISE EXCEPTION 'A financial transaction must contain one debit and one credit.';
  END IF;

  IF (
    SELECT COALESCE(SUM("amount"), 0)
    FROM "FinancialLedgerEntry"
    WHERE "transactionId" = transaction_id
      AND "side" = 'DEBIT'
  ) <> (
    SELECT COALESCE(SUM("amount"), 0)
    FROM "FinancialLedgerEntry"
    WHERE "transactionId" = transaction_id
      AND "side" = 'CREDIT'
  ) THEN
    RAISE EXCEPTION 'Financial transaction debit and credit amounts must balance.';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "FinancialLedgerEntry_balance_check"
AFTER INSERT OR UPDATE OR DELETE ON "FinancialLedgerEntry"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "validate_financial_ledger_transaction"();
