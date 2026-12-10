-- CreateEnum
CREATE TYPE "BeneficiaryCategory" AS ENUM ('FAMILY', 'PERSONAL', 'RENT', 'UTILITIES', 'EDUCATION', 'BILLS', 'OTHER');

-- CreateEnum
CREATE TYPE "BeneficiaryVerificationStatus" AS ENUM ('VERIFIED', 'PENDING', 'FAILED');

-- CreateEnum
CREATE TYPE "BeneficiaryProvider" AS ENUM ('PAYSTACK');

-- CreateEnum
CREATE TYPE "SplitRuleDestinationType" AS ENUM ('WALLET', 'BENEFICIARY');

-- CreateEnum
CREATE TYPE "SplitRuleAllocationMethod" AS ENUM ('FIXED', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "SplitRuleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED');

-- CreateTable
CREATE TABLE "Beneficiary" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "BeneficiaryCategory" NOT NULL,
    "bankName" TEXT NOT NULL,
    "bankCode" TEXT NOT NULL,
    "accountNumberEncrypted" TEXT NOT NULL,
    "accountNumberLast4" TEXT NOT NULL,
    "accountName" TEXT,
    "narration" TEXT,
    "provider" "BeneficiaryProvider" NOT NULL,
    "verificationStatus" "BeneficiaryVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "providerReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Beneficiary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SplitRule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destinationType" "SplitRuleDestinationType" NOT NULL,
    "walletId" TEXT,
    "beneficiaryId" TEXT,
    "allocationMethod" "SplitRuleAllocationMethod" NOT NULL,
    "fixedAmount" BIGINT,
    "percentageBps" INTEGER,
    "priority" INTEGER NOT NULL,
    "status" "SplitRuleStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SplitRule_pkey" PRIMARY KEY ("id")
);


-- Ensure each split rule has exactly one destination.
ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_valid_destination_check"
CHECK (
  (
    "destinationType" = 'WALLET'
    AND "walletId" IS NOT NULL
    AND "beneficiaryId" IS NULL
  )
  OR
  (
    "destinationType" = 'BENEFICIARY'
    AND "beneficiaryId" IS NOT NULL
    AND "walletId" IS NULL
  )
);

-- Ensure the allocation method has exactly one valid allocation value.
ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_valid_allocation_check"
CHECK (
  (
    "allocationMethod" = 'FIXED'
    AND "fixedAmount" IS NOT NULL
    AND "fixedAmount" > 0
    AND "percentageBps" IS NULL
  )
  OR
  (
    "allocationMethod" = 'PERCENTAGE'
    AND "percentageBps" IS NOT NULL
    AND "percentageBps" BETWEEN 1 AND 10000
    AND "fixedAmount" IS NULL
  )
);

-- Priority must be between 1 and 10.
ALTER TABLE "SplitRule"
ADD CONSTRAINT "SplitRule_valid_priority_check"
CHECK ("priority" BETWEEN 1 AND 10);

-- Only one non-deleted rule per wallet.
CREATE UNIQUE INDEX "SplitRule_active_wallet_destination_key"
ON "SplitRule" ("walletId")
WHERE "walletId" IS NOT NULL
AND "deletedAt" IS NULL;

-- Only one non-deleted rule per beneficiary.
CREATE UNIQUE INDEX "SplitRule_active_beneficiary_destination_key"
ON "SplitRule" ("beneficiaryId")
WHERE "beneficiaryId" IS NOT NULL
AND "deletedAt" IS NULL;

-- CreateIndex
CREATE INDEX "Beneficiary_userId_idx" ON "Beneficiary"("userId");

-- CreateIndex
CREATE INDEX "Beneficiary_userId_category_idx" ON "Beneficiary"("userId", "category");

-- CreateIndex
CREATE INDEX "Beneficiary_userId_deletedAt_idx" ON "Beneficiary"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "Beneficiary_bankCode_accountNumberLast4_idx" ON "Beneficiary"("bankCode", "accountNumberLast4");

-- CreateIndex
CREATE INDEX "SplitRule_userId_status_idx" ON "SplitRule"("userId", "status");

-- CreateIndex
CREATE INDEX "SplitRule_userId_priority_createdAt_idx" ON "SplitRule"("userId", "priority", "createdAt");

-- CreateIndex
CREATE INDEX "SplitRule_userId_deletedAt_idx" ON "SplitRule"("userId", "deletedAt");

-- CreateIndex
CREATE INDEX "SplitRule_walletId_idx" ON "SplitRule"("walletId");

-- CreateIndex
CREATE INDEX "SplitRule_beneficiaryId_idx" ON "SplitRule"("beneficiaryId");

-- AddForeignKey
ALTER TABLE "Beneficiary" ADD CONSTRAINT "Beneficiary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SplitRule" ADD CONSTRAINT "SplitRule_beneficiaryId_fkey" FOREIGN KEY ("beneficiaryId") REFERENCES "Beneficiary"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
