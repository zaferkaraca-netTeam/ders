import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { SKILL_SEEDS } from "../lib/llm/skillSeeds";

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  for (const seed of SKILL_SEEDS) {
    const active = await prisma.skillPrompt.findFirst({ where: { key: seed.key, active: true }, orderBy: { version: "desc" } });
    if (active && active.system === seed.system && active.userTemplate === seed.userTemplate && active.outputSchema === seed.outputSchema) continue;
    const latest = await prisma.skillPrompt.findFirst({ where: { key: seed.key }, orderBy: { version: "desc" } });
    const version = (latest?.version || 0) + 1;
    await prisma.skillPrompt.updateMany({ where: { key: seed.key, active: true }, data: { active: false } });
    await prisma.skillPrompt.create({ data: { ...seed, version, active: true, createdById: admin?.id || null } });
    console.log(`skill ${seed.key} v${version} aktif`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
