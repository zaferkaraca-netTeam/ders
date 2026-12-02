-- CreateEnum
CREATE TYPE "GuardianRelation" AS ENUM ('MOTHER', 'FATHER', 'OTHER');

-- CreateEnum
CREATE TYPE "GuardianConsentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReportFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'OFF');

-- CreateEnum
CREATE TYPE "GuardianReportStatus" AS ENUM ('DRAFT', 'SENT', 'ERROR');

-- CreateEnum
CREATE TYPE "ReportCreatorType" AS ENUM ('SYSTEM', 'TEACHER', 'ADMIN');

-- AlterTable
ALTER TABLE "StudentProfile" DROP COLUMN "guardianConsentAt",
DROP COLUMN "guardianConsentTokenHash",
DROP COLUMN "guardianEmail";

-- CreateTable
CREATE TABLE "Guardian" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "relation" "GuardianRelation" NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "consentStatus" "GuardianConsentStatus" NOT NULL DEFAULT 'PENDING',
    "consentedAt" TIMESTAMP(3),
    "reportFrequency" "ReportFrequency" NOT NULL DEFAULT 'WEEKLY',
    "subscriptionToken" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuardianReport" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "content" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "createdByType" "ReportCreatorType" NOT NULL,
    "createdById" TEXT,
    "status" "GuardianReportStatus" NOT NULL DEFAULT 'DRAFT',
    "sentAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuardianReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportLink" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "token" VARCHAR(128) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Guardian_subscriptionToken_key" ON "Guardian"("subscriptionToken");

-- CreateIndex
CREATE INDEX "Guardian_email_idx" ON "Guardian"("email");

-- CreateIndex
CREATE INDEX "Guardian_studentId_idx" ON "Guardian"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Guardian_studentId_email_key" ON "Guardian"("studentId", "email");

-- CreateIndex
CREATE INDEX "GuardianReport_studentId_periodStart_idx" ON "GuardianReport"("studentId", "periodStart");

-- CreateIndex
CREATE INDEX "GuardianReport_status_idx" ON "GuardianReport"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ReportLink_token_key" ON "ReportLink"("token");

-- CreateIndex
CREATE INDEX "ReportLink_reportId_idx" ON "ReportLink"("reportId");

-- CreateIndex
CREATE INDEX "ReportLink_expiresAt_idx" ON "ReportLink"("expiresAt");

-- AddForeignKey
ALTER TABLE "Guardian" ADD CONSTRAINT "Guardian_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuardianReport" ADD CONSTRAINT "GuardianReport_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuardianReport" ADD CONSTRAINT "GuardianReport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportLink" ADD CONSTRAINT "ReportLink_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "GuardianReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

