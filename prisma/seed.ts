import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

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
