-- New intent and hierarchy root
CREATE TYPE "StudyIntent" AS ENUM ('SORU_SOR', 'DERS_CALIS', 'KONU_TEKRARI', 'SORU_COZ', 'KENDINI_SINA', 'SORU_YUKLE');

CREATE TABLE "EducationSystem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'tr',
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EducationSystem_pkey" PRIMARY KEY ("id")
);

INSERT INTO "EducationSystem" ("id", "name", "countryCode", "language", "order", "status", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'Türkiye – MEB', 'TR', 'tr', 0, 'PUBLISHED', now(), now());

ALTER TABLE "StudentProfile" DROP CONSTRAINT IF EXISTS "StudentProfile_levelId_fkey";
DROP INDEX IF EXISTS "Level_name_key";
DROP INDEX IF EXISTS "Level_status_order_idx";

-- Existing levels belong to the default education system.
ALTER TABLE "Level" ADD COLUMN "educationSystemId" TEXT;
UPDATE "Level" SET "educationSystemId" = (SELECT "id" FROM "EducationSystem" WHERE "name" = 'Türkiye – MEB' LIMIT 1);
ALTER TABLE "Level" ALTER COLUMN "educationSystemId" SET NOT NULL;

ALTER TABLE "StudentProfile" ADD COLUMN "educationSystemId" TEXT,
ADD COLUMN "lastActivity" JSONB,
ADD COLUMN "preferredMode" "StudyIntent" NOT NULL DEFAULT 'DERS_CALIS';
UPDATE "StudentProfile" AS p SET "educationSystemId" = l."educationSystemId" FROM "Level" AS l WHERE l."id" = p."levelId" AND p."educationSystemId" IS NULL;

CREATE TABLE "CurriculumRequest" (
    "id" TEXT NOT NULL,
    "profileId" TEXT,
    "requestedText" TEXT NOT NULL,
    "countryCode" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CurriculumRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EducationSystem_name_key" ON "EducationSystem"("name");
CREATE INDEX "EducationSystem_status_order_idx" ON "EducationSystem"("status", "order");
CREATE INDEX "CurriculumRequest_resolved_createdAt_idx" ON "CurriculumRequest"("resolved", "createdAt");
CREATE INDEX "CurriculumRequest_profileId_idx" ON "CurriculumRequest"("profileId");
CREATE INDEX "Level_educationSystemId_status_order_idx" ON "Level"("educationSystemId", "status", "order");
CREATE UNIQUE INDEX "Level_educationSystemId_name_key" ON "Level"("educationSystemId", "name");
CREATE INDEX "StudentProfile_educationSystemId_idx" ON "StudentProfile"("educationSystemId");

ALTER TABLE "Level" ADD CONSTRAINT "Level_educationSystemId_fkey" FOREIGN KEY ("educationSystemId") REFERENCES "EducationSystem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CurriculumRequest" ADD CONSTRAINT "CurriculumRequest_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_educationSystemId_fkey" FOREIGN KEY ("educationSystemId") REFERENCES "EducationSystem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE SET NULL ON UPDATE CASCADE;
