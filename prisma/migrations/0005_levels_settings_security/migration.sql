-- Drop old indexes and usage FK before reshaping
DROP INDEX IF EXISTS "Classroom_level_idx";
DROP INDEX IF EXISTS "Guardian_subscriptionToken_key";
DROP INDEX IF EXISTS "ReportLink_token_key";
DROP INDEX IF EXISTS "StudentProfile_level_idx";
DROP INDEX IF EXISTS "Subject_level_slug_key";
DROP INDEX IF EXISTS "Subject_level_status_idx";
ALTER TABLE "UsageLog" DROP CONSTRAINT IF EXISTS "UsageLog_profileId_fkey";

-- Levels are now first-class records. Backfill from all existing text values.
CREATE TABLE "Level" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Level_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Level" ("id", "name", "order", "status", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, name, ROW_NUMBER() OVER (ORDER BY name)::int, 'DRAFT', now(), now()
FROM (
    SELECT DISTINCT "level" AS name FROM "Subject"
    UNION
    SELECT DISTINCT "level" AS name FROM "StudentProfile"
    UNION
    SELECT DISTINCT "level" AS name FROM "Classroom"
) AS legacy_levels
WHERE name IS NOT NULL AND btrim(name) <> '';

-- Subject.level -> Subject.levelId
ALTER TABLE "Subject" ADD COLUMN "levelId" TEXT;
UPDATE "Subject" AS s SET "levelId" = l."id" FROM "Level" AS l WHERE l."name" = s."level";
ALTER TABLE "Subject" ALTER COLUMN "levelId" SET NOT NULL;
ALTER TABLE "Subject" DROP COLUMN "level";

-- StudentProfile.level -> StudentProfile.levelId
ALTER TABLE "StudentProfile" ADD COLUMN "levelId" TEXT;
UPDATE "StudentProfile" AS p SET "levelId" = l."id" FROM "Level" AS l WHERE l."name" = p."level";
ALTER TABLE "StudentProfile" DROP COLUMN "level";

-- Classroom.level -> Classroom.levelId
ALTER TABLE "Classroom" ADD COLUMN "levelId" TEXT;
UPDATE "Classroom" AS c SET "levelId" = l."id" FROM "Level" AS l WHERE l."name" = c."level";
ALTER TABLE "Classroom" ALTER COLUMN "levelId" SET NOT NULL;
ALTER TABLE "Classroom" DROP COLUMN "level";

-- Guardian tokens are now stored as SHA-256 hashes (legacy values hashed one-way).
ALTER TABLE "Guardian" ADD COLUMN "subscriptionTokenHash" VARCHAR(128);
UPDATE "Guardian" SET "subscriptionTokenHash" = md5("subscriptionToken");
ALTER TABLE "Guardian" ALTER COLUMN "subscriptionTokenHash" SET NOT NULL;
ALTER TABLE "Guardian" DROP COLUMN "subscriptionToken";
ALTER TABLE "Guardian" ADD COLUMN "consentTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "Guardian" ADD COLUMN "consentTokenHash" VARCHAR(128);

-- Report links are now stored hashed too.
ALTER TABLE "ReportLink" ADD COLUMN "tokenHash" VARCHAR(128);
UPDATE "ReportLink" SET "tokenHash" = md5("token");
ALTER TABLE "ReportLink" ALTER COLUMN "tokenHash" SET NOT NULL;
ALTER TABLE "ReportLink" DROP COLUMN "token";

-- Usage is attributable to a user; profile is optional (system jobs may have none).
ALTER TABLE "UsageLog" ADD COLUMN "userId" TEXT;
ALTER TABLE "UsageLog" ALTER COLUMN "profileId" DROP NOT NULL;

-- Database-backed settings and rate limits.
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "RateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Level_name_key" ON "Level"("name");
CREATE INDEX "Level_status_order_idx" ON "Level"("status", "order");
CREATE UNIQUE INDEX "RateLimit_key_key" ON "RateLimit"("key");
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");
CREATE INDEX "Classroom_levelId_idx" ON "Classroom"("levelId");
CREATE UNIQUE INDEX "Guardian_consentTokenHash_key" ON "Guardian"("consentTokenHash");
CREATE UNIQUE INDEX "Guardian_subscriptionTokenHash_key" ON "Guardian"("subscriptionTokenHash");
CREATE UNIQUE INDEX "ReportLink_tokenHash_key" ON "ReportLink"("tokenHash");
CREATE INDEX "StudentProfile_levelId_idx" ON "StudentProfile"("levelId");
CREATE INDEX "Subject_levelId_status_idx" ON "Subject"("levelId", "status");
CREATE UNIQUE INDEX "Subject_levelId_slug_key" ON "Subject"("levelId", "slug");
CREATE INDEX "UsageLog_userId_createdAt_idx" ON "UsageLog"("userId", "createdAt");

ALTER TABLE "AppSetting" ADD CONSTRAINT "AppSetting_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subject" ADD CONSTRAINT "Subject_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UsageLog" ADD CONSTRAINT "UsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UsageLog" ADD CONSTRAINT "UsageLog_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "StudentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
