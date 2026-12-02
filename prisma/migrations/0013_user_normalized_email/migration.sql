ALTER TABLE "User" ADD COLUMN "normalizedEmail" TEXT;

UPDATE "User"
SET "email" = lower(btrim("email"))
WHERE "email" IS NOT NULL;

UPDATE "User"
SET "normalizedEmail" = CASE
  WHEN lower(split_part(btrim("email"), '@', 2)) IN ('gmail.com', 'googlemail.com')
    THEN replace(regexp_replace(split_part(lower(btrim("email")), '@', 1), '\+.*$', ''), '.', '') || '@gmail.com'
  ELSE lower(btrim("email"))
END
WHERE "email" IS NOT NULL;

CREATE UNIQUE INDEX "User_normalizedEmail_key" ON "User"("normalizedEmail");
