DROP INDEX "Outcome_subjectId_code_key";
CREATE UNIQUE INDEX "Outcome_subjectId_unitId_code_key" ON "Outcome"("subjectId", "unitId", "code");
