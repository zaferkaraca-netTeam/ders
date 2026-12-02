CREATE TYPE "TymmJobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

ALTER TABLE "Outcome" ALTER COLUMN "topicId" DROP NOT NULL;
ALTER TABLE "Outcome" ADD COLUMN "unitId" TEXT;
UPDATE "Outcome" AS o SET "unitId" = t."unitId" FROM "Topic" AS t WHERE t."id" = o."topicId";
CREATE INDEX "Outcome_unitId_idx" ON "Outcome"("unitId");
ALTER TABLE "Outcome" ADD CONSTRAINT "Outcome_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TymmSyncJob" (
  "id" TEXT NOT NULL,
  "status" "TymmJobStatus" NOT NULL DEFAULT 'PENDING',
  "total" INTEGER NOT NULL DEFAULT 0,
  "processed" INTEGER NOT NULL DEFAULT 0,
  "message" TEXT,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TymmSyncJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutcomeTopic" (
  "id" TEXT NOT NULL,
  "outcomeId" TEXT NOT NULL,
  "topicId" TEXT NOT NULL,
  "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "source" TEXT NOT NULL DEFAULT 'OTOMATIK',
  "review" TEXT NOT NULL DEFAULT 'NEEDS_REVIEW',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OutcomeTopic_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OutcomeTopic_outcomeId_topicId_key" ON "OutcomeTopic"("outcomeId", "topicId");
CREATE INDEX "OutcomeTopic_topicId_review_idx" ON "OutcomeTopic"("topicId", "review");
CREATE INDEX "OutcomeTopic_confidence_idx" ON "OutcomeTopic"("confidence");
ALTER TABLE "OutcomeTopic" ADD CONSTRAINT "OutcomeTopic_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "Outcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutcomeTopic" ADD CONSTRAINT "OutcomeTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
