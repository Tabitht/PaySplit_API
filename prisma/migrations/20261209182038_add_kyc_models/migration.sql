-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'PENDING_REVIEW', 'ACTION_REQUIRED', 'APPROVED', 'REJECTED', 'RE_VERIFICATION_REQUIRED');

-- CreateEnum
CREATE TYPE "KycIdentityType" AS ENUM ('BVN', 'NIN');

-- CreateEnum
CREATE TYPE "KycProvider" AS ENUM ('DOJAH');

-- CreateEnum
CREATE TYPE "KycLivenessStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PASSED', 'FAILED');

-- CreateTable
CREATE TABLE "KycProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "identityType" "KycIdentityType",
    "status" "KycStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "provider" "KycProvider",
    "providerReference" TEXT,
    "maskedIdentityNumber" TEXT,
    "livenessStatus" "KycLivenessStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "rejectionReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KycProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KycVerificationAttempt" (
    "id" TEXT NOT NULL,
    "kycProfileId" TEXT NOT NULL,
    "identityType" "KycIdentityType" NOT NULL,
    "provider" "KycProvider" NOT NULL,
    "status" "KycStatus" NOT NULL,
    "providerReference" TEXT,
    "providerResponseCode" TEXT,
    "failureReason" TEXT,
    "livenessStatus" "KycLivenessStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KycVerificationAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KycProfile_userId_key" ON "KycProfile"("userId");

-- CreateIndex
CREATE INDEX "KycProfile_status_idx" ON "KycProfile"("status");

-- CreateIndex
CREATE INDEX "KycProfile_providerReference_idx" ON "KycProfile"("providerReference");

-- CreateIndex
CREATE INDEX "KycVerificationAttempt_kycProfileId_createdAt_idx" ON "KycVerificationAttempt"("kycProfileId", "createdAt");

-- CreateIndex
CREATE INDEX "KycVerificationAttempt_providerReference_idx" ON "KycVerificationAttempt"("providerReference");

-- CreateIndex
CREATE INDEX "KycVerificationAttempt_status_idx" ON "KycVerificationAttempt"("status");

-- AddForeignKey
ALTER TABLE "KycProfile" ADD CONSTRAINT "KycProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KycVerificationAttempt" ADD CONSTRAINT "KycVerificationAttempt_kycProfileId_fkey" FOREIGN KEY ("kycProfileId") REFERENCES "KycProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
