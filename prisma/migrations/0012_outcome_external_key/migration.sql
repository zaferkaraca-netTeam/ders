DROP INDEX "Outcome_subjectId_unitId_code_key";
CREATE INDEX "Outcome_subjectId_unitId_code_idx" ON "Outcome"("subjectId", "unitId", "code");
ALTER TABLE "Outcome" ADD COLUMN "externalKey" TEXT;
CREATE UNIQUE INDEX "Outcome_externalKey_key" ON "Outcome"("externalKey");
