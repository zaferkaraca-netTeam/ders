ALTER TABLE "Subject" ADD COLUMN "questionGenerationEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "UsageLog" ADD COLUMN "skill" TEXT;
ALTER TABLE "UsageLog" ADD COLUMN "skillVersion" INTEGER;
ALTER TABLE "UsageLog" ADD COLUMN "durationMs" INTEGER;
ALTER TABLE "UsageLog" ADD COLUMN "success" BOOLEAN NOT NULL DEFAULT true;
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');
CREATE TABLE "SkillPrompt" (
  "id" TEXT NOT NULL, "key" TEXT NOT NULL, "version" INTEGER NOT NULL,
  "system" TEXT NOT NULL, "userTemplate" TEXT NOT NULL, "outputSchema" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false, "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SkillPrompt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SkillPrompt_key_version_key" ON "SkillPrompt"("key","version");
CREATE INDEX "SkillPrompt_key_active_idx" ON "SkillPrompt"("key","active");
ALTER TABLE "SkillPrompt" ADD CONSTRAINT "SkillPrompt_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "Job" (
  "id" TEXT NOT NULL, "type" TEXT NOT NULL, "payload" JSONB NOT NULL,
  "status" "JobStatus" NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3, "error" TEXT, "result" JSONB,
  "lockedAt" TIMESTAMP(3), "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Job_status_createdAt_idx" ON "Job"("status","createdAt");
CREATE INDEX "Job_lockedAt_idx" ON "Job"("lockedAt");
