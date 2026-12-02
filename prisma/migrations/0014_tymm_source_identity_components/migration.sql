ALTER TABLE "Subject" ADD COLUMN "sourceSlug" TEXT;
ALTER TABLE "Subject" ADD COLUMN "sourceClassId" TEXT;

ALTER TABLE "Unit" ADD COLUMN "sourceId" TEXT;
ALTER TABLE "Unit" ADD COLUMN "lessonHours" INTEGER;
ALTER TABLE "Unit" ADD COLUMN "keyConcepts" JSONB;
ALTER TABLE "Unit" ADD COLUMN "generalizations" JSONB;
ALTER TABLE "Unit" ADD COLUMN "skillCodes" JSONB;
ALTER TABLE "Unit" ADD COLUMN "evidenceTypes" JSONB;
ALTER TABLE "Unit" ADD COLUMN "sourceUrl" TEXT;

ALTER TABLE "Unit" DROP CONSTRAINT IF EXISTS "Unit_subjectId_order_key";
CREATE INDEX "Unit_subjectId_order_idx" ON "Unit"("subjectId", "order");
CREATE UNIQUE INDEX "Unit_subjectId_sourceId_key" ON "Unit"("subjectId", "sourceId");

ALTER TABLE "Topic" DROP CONSTRAINT IF EXISTS "Topic_unitId_order_key";
CREATE INDEX "Topic_unitId_order_idx" ON "Topic"("unitId", "order");

DROP INDEX IF EXISTS "Outcome_subjectId_unitId_code_idx";
DELETE FROM "Unit" WHERE "subjectId" IN (
  SELECT s.id FROM "Subject" s
  JOIN "Level" l ON l.id = s."levelId"
  JOIN "EducationSystem" es ON es.id = l."educationSystemId"
  WHERE es.name = 'Türkiye – MEB (Maarif Modeli)'
);
DELETE FROM "Outcome" WHERE "subjectId" IN (
  SELECT s.id FROM "Subject" s
  JOIN "Level" l ON l.id = s."levelId"
  JOIN "EducationSystem" es ON es.id = l."educationSystemId"
  WHERE es.name = 'Türkiye – MEB (Maarif Modeli)'
);
CREATE UNIQUE INDEX "Outcome_unitId_code_key" ON "Outcome"("unitId", "code");
CREATE INDEX "Outcome_subjectId_code_idx" ON "Outcome"("subjectId", "code");

CREATE TABLE "OutcomeComponent" (
  "id" TEXT NOT NULL,
  "outcomeId" TEXT NOT NULL,
  "letter" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "OutcomeComponent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OutcomeComponent_outcomeId_letter_key" ON "OutcomeComponent"("outcomeId", "letter");
CREATE INDEX "OutcomeComponent_outcomeId_order_idx" ON "OutcomeComponent"("outcomeId", "order");
ALTER TABLE "OutcomeComponent" ADD CONSTRAINT "OutcomeComponent_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "Outcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Question" ADD COLUMN "outcomeComponentId" TEXT;
CREATE INDEX "Question_outcomeComponentId_idx" ON "Question"("outcomeComponentId");
ALTER TABLE "Question" ADD CONSTRAINT "Question_outcomeComponentId_fkey" FOREIGN KEY ("outcomeComponentId") REFERENCES "OutcomeComponent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TymmChange" (
  "id" TEXT NOT NULL,
  "jobId" TEXT NOT NULL,
  "changeType" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityKey" TEXT NOT NULL,
  "payload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "appliedAt" TIMESTAMP(3),
  CONSTRAINT "TymmChange_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TymmChange_jobId_changeType_idx" ON "TymmChange"("jobId", "changeType");
CREATE INDEX "TymmChange_jobId_entityType_idx" ON "TymmChange"("jobId", "entityType");

CREATE UNIQUE INDEX "TymmSyncJob_one_active" ON "TymmSyncJob" ((true)) WHERE "status" IN ('PENDING', 'RUNNING');
