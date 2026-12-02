CREATE TYPE "AdminApprovalStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Guardian" ADD COLUMN "normalizedEmail" TEXT;
UPDATE "Guardian" SET "normalizedEmail" = lower("email");
ALTER TABLE "Guardian" ALTER COLUMN "normalizedEmail" SET NOT NULL;
CREATE INDEX "Guardian_normalizedEmail_idx" ON "Guardian"("normalizedEmail");

ALTER TABLE "StudentProfile" ADD COLUMN "adminApprovalStatus" "AdminApprovalStatus" NOT NULL DEFAULT 'NOT_REQUIRED';
