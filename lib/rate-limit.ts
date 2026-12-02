import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;

export type RateLimitSpec = {
  scope: string;
  ip: string;
  identity?: string;
  ipLimit: number;
  identityLimit?: number;
  comboLimit?: number;
  windowMs: number;
};

export function rateLimitKey(scope: string, ip: string, identity = ""): string {
  return `${scope}:${ip}:${identity.toLowerCase()}`;
}

async function consumeOne(key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowMs);
  const rows = await prisma.$queryRaw<{ count: number }[]>(Prisma.sql`
    INSERT INTO "RateLimit" ("id", "key", "count", "windowStart", "expiresAt")
    VALUES (gen_random_uuid()::text, ${key}, 1, ${now}, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN ${now} ELSE "RateLimit"."windowStart" END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN ${expiresAt} ELSE "RateLimit"."expiresAt" END
    RETURNING "count";
  `);
  return Number(rows[0]?.count || 0) <= limit;
}

export async function consumeRateLimits(spec: RateLimitSpec): Promise<boolean> {
  const identity = spec.identity?.trim().toLowerCase() || "";
  const checks: Promise<boolean>[] = [
    consumeOne(`${spec.scope}:ip:${spec.ip}`, spec.ipLimit, spec.windowMs),
  ];
  if (identity) {
    checks.push(consumeOne(`${spec.scope}:identity:${identity}`, spec.identityLimit ?? spec.ipLimit, spec.windowMs));
    checks.push(consumeOne(`${spec.scope}:combo:${spec.ip}:${identity}`, spec.comboLimit ?? spec.identityLimit ?? spec.ipLimit, spec.windowMs));
  }
  const results = await Promise.all(checks);
  return results.every(Boolean);
}

export async function clearExpiredRateLimits(): Promise<number> {
  const result = await prisma.rateLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  return result.count;
}
