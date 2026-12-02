import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { SKILL_SEEDS } from "../lib/llm/skillSeeds";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  const name = (process.env.ADMIN_NAME || "Sistem Yöneticisi").trim();

  if (!email || !password) {
    console.log("ADMIN_EMAIL veya ADMIN_PASSWORD yok; admin seed atlandı.");
    return;
  }

  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD en az 8 karakter olmalı.");
  }

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash: await hash(password, 12),
      role: "ADMIN",
      isActive: true,
    },
    create: {
      name,
      email,
      passwordHash: await hash(password, 12),
      role: "ADMIN",
      isActive: true,
    },
  });

  for (const seed of SKILL_SEEDS) {
    const existing = await prisma.skillPrompt.findUnique({ where: { key_version: { key: seed.key, version: seed.version } } });
    if (!existing) {
      await prisma.skillPrompt.create({ data: { ...seed, active: true, createdById: admin.id } });
    }
  }
  const defaults: Record<string, unknown> = {
    LLM_DAILY_BUDGET_USD: 5,
    LLM_INPUT_PRICE_PER_MTOK: 0.15,
    LLM_OUTPUT_PRICE_PER_MTOK: 0.60,
    LLM_MAX_CONCURRENCY: 2,
    LLM_MAX_CALLS_PER_MINUTE: 30,
    LLM_NUMERIC_ANSWERS: true,
  };
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.appSetting.upsert({ where: { key }, update: {}, create: { key, value: value as never } });
  }
  console.log(`Admin hazır: ${admin.email} (${admin.id})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
