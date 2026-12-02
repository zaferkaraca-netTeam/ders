import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
async function main() {
  const result = await prisma.rateLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const tokens = await prisma.actionToken.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  console.log(`Silinen süresi dolmuş rate-limit kaydı: ${result.count}; action token: ${tokens.count}`);
}
main().finally(() => prisma.$disconnect());
