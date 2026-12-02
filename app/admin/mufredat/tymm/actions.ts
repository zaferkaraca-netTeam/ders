"use server";

import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

export async function startTymmImport() {
  const { user } = await requireRole("ADMIN");
  const job = await prisma.tymmSyncJob.create({ data: { status: "PENDING" } });
  const child = spawn("npx", ["tsx", "scripts/tymm-import.ts", job.id], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  child.unref();
  await writeAudit({
    actorId: user.id,
    action: "admin.tymm.import.start",
    entityType: "TymmSyncJob",
    entityId: job.id,
    after: { status: "PENDING" },
  });
  revalidatePath("/admin/mufredat/tymm");
  redirect(`/admin/mufredat/tymm?mesaj=${encodeURIComponent("MEB kataloğu içe aktarma işi başlatıldı.")}`);
}
