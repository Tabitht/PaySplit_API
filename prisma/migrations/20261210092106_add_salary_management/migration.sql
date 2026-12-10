-- CreateEnum
CREATE TYPE "SalaryAccountProvider" AS ENUM ('PAYSTACK');

-- CreateEnum
CREATE TYPE "SalaryAccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'FAILED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "SalaryProvisioningAttemptStatus" AS ENUM ('STARTED', 'SUBMITTED', 'SUCCEEDED', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PaystackWebhookEventStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'RETRYABLE_FAILED', 'DEAD_LETTER');

-- CreateTable
CREATE TABLE "SalaryAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "SalaryAccountProvider" NOT NULL DEFAULT 'PAYSTACK',
    "status" "SalaryAccountStatus" NOT NULL DEFAULT 'PENDING',
    "providerCustomerId" TEXT,
    "providerCustomerCode" TEXT,
    "providerAccountId" TEXT,
    "accountName" TEXT,
    "accountNumberEncrypted" TEXT,
    "accountNumberLast4" TEXT,
    "accountNumberFingerprint" TEXT,
    "bankName" TEXT,
    "bankSlug" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "assignedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryAccountProvisioningAttempt" (
    "id" TEXT NOT NULL,
    "salaryAccountId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "SalaryProvisioningAttemptStatus" NOT NULL DEFAULT 'STARTED',
    "providerCustomerCode" TEXT,
    "providerRequestId" TEXT,
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "nextRetryAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryAccountProvisioningAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalarySettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expectedSalaryDay" SMALLINT,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalarySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaystackWebhookEvent" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "providerResourceId" TEXT,
    "payload" JSONB NOT NULL,
    "status" "PaystackWebhookEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "signatureKeyId" TEXT,
    "rawBodyHash" TEXT NOT NULL,
    "lastErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "salaryAccountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaystackWebhookEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SalarySettings"
ADD CONSTRAINT "SalarySettings_expectedSalaryDay_check"
CHECK (
  "expectedSalaryDay" IS NULL
  OR "expectedSalaryDay" BETWEEN 1 AND 31
);

ALTER TABLE "SalaryAccountProvisioningAttempt"
ADD CONSTRAINT "SalaryAccountProvisioningAttempt_attemptNumber_check"
CHECK ("attemptNumber" > 0);

ALTER TABLE "PaystackWebhookEvent"
ADD CONSTRAINT "PaystackWebhookEvent_attemptCount_check"
CHECK ("attemptCount" >= 0);

ALTER TABLE "SalaryAccount"
ADD CONSTRAINT "SalaryAccount_active_details_check"
CHECK (
  "status" <> 'ACTIVE'
  OR (
    "providerCustomerCode" IS NOT NULL
    AND "providerAccountId" IS NOT NULL
    AND "accountName" IS NOT NULL
    AND "accountNumberEncrypted" IS NOT NULL
    AND "accountNumberLast4" IS NOT NULL
    AND "accountNumberFingerprint" IS NOT NULL
    AND "bankName" IS NOT NULL
    AND "bankSlug" IS NOT NULL
    AND "assignedAt" IS NOT NULL
  )
);
-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccount_userId_key" ON "SalaryAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccount_providerCustomerCode_key" ON "SalaryAccount"("providerCustomerCode");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccount_providerAccountId_key" ON "SalaryAccount"("providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccount_accountNumberFingerprint_key" ON "SalaryAccount"("accountNumberFingerprint");

-- CreateIndex
CREATE INDEX "SalaryAccount_status_updatedAt_idx" ON "SalaryAccount"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "SalaryAccount_provider_status_idx" ON "SalaryAccount"("provider", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountProvisioningAttempt_idempotencyKey_key" ON "SalaryAccountProvisioningAttempt"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SalaryAccountProvisioningAttempt_status_nextRetryAt_idx" ON "SalaryAccountProvisioningAttempt"("status", "nextRetryAt");

-- CreateIndex
CREATE INDEX "SalaryAccountProvisioningAttempt_salaryAccountId_createdAt_idx" ON "SalaryAccountProvisioningAttempt"("salaryAccountId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryAccountProvisioningAttempt_salaryAccountId_attemptNum_key" ON "SalaryAccountProvisioningAttempt"("salaryAccountId", "attemptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "SalarySettings_userId_key" ON "SalarySettings"("userId");

-- CreateIndex
CREATE INDEX "SalarySettings_expectedSalaryDay_idx" ON "SalarySettings"("expectedSalaryDay");

-- CreateIndex
CREATE UNIQUE INDEX "PaystackWebhookEvent_deduplicationKey_key" ON "PaystackWebhookEvent"("deduplicationKey");

-- CreateIndex
CREATE INDEX "PaystackWebhookEvent_status_nextAttemptAt_idx" ON "PaystackWebhookEvent"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "PaystackWebhookEvent_eventType_receivedAt_idx" ON "PaystackWebhookEvent"("eventType", "receivedAt");

-- CreateIndex
CREATE INDEX "PaystackWebhookEvent_salaryAccountId_receivedAt_idx" ON "PaystackWebhookEvent"("salaryAccountId", "receivedAt");

-- CreateIndex
CREATE INDEX "PaystackWebhookEvent_rawBodyHash_idx" ON "PaystackWebhookEvent"("rawBodyHash");

-- AddForeignKey
ALTER TABLE "SalaryAccount" ADD CONSTRAINT "SalaryAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryAccountProvisioningAttempt" ADD CONSTRAINT "SalaryAccountProvisioningAttempt_salaryAccountId_fkey" FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySettings" ADD CONSTRAINT "SalarySettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaystackWebhookEvent" ADD CONSTRAINT "PaystackWebhookEvent_salaryAccountId_fkey" FOREIGN KEY ("salaryAccountId") REFERENCES "SalaryAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
