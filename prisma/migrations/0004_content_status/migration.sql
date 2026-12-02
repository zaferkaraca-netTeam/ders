-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- DropIndex
DROP INDEX "Subject_level_isActive_idx";

-- AlterTable
ALTER TABLE "Outcome" ADD COLUMN     "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "Subject" DROP COLUMN "isActive",
ADD COLUMN     "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN     "difficultyDistribution" JSONB,
ADD COLUMN     "examDurationMinutes" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "examQuestionCount" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "retentionInterval" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastLoginAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Subject_level_status_idx" ON "Subject"("level", "status");

