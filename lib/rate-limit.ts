import { prisma } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 10;

export function rateLimitKey(scope: string, ip: string, identity = ""): string {
  return `${scope}:${ip}:${identity.toLowerCase()}`;
}

export async function consumeRateLimit(key: string, limit = LIMIT, windowMs = WINDOW_MS): Promise<boolean> {
  const now = new Date();
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  if (!row || row.expiresAt <= now) {
    await prisma.rateLimit.upsert({
      where: { key },
      update: { count: 1, windowStart: now, expiresAt: new Date(now.getTime() + windowMs) },
      create: { key, count: 1, windowStart: now, expiresAt: new Date(now.getTime() + windowMs) },
    });
    return true;
  }
  if (row.count >= limit) return false;
  await prisma.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
  return true;
}

export async function clearExpiredRateLimits(): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}
