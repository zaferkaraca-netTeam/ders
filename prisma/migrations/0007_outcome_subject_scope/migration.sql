ALTER TABLE "Outcome" ADD COLUMN "subjectId" TEXT;
UPDATE "Outcome" AS o SET "subjectId" = s."id"
FROM "Topic" AS t
JOIN "Unit" AS u ON u."id" = t."unitId"
JOIN "Subject" AS s ON s."id" = u."subjectId"
WHERE o."topicId" = t."id";
ALTER TABLE "Outcome" ALTER COLUMN "subjectId" SET NOT NULL;
DROP INDEX IF EXISTS "Outcome_code_key";
CREATE UNIQUE INDEX "Outcome_subjectId_code_key" ON "Outcome"("subjectId", "code");
CREATE INDEX "Outcome_subjectId_idx" ON "Outcome"("subjectId");
ALTER TABLE "Outcome" ADD CONSTRAINT "Outcome_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
