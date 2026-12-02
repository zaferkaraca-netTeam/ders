"use server";

import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";

function back(message: string): never {
  redirect(`/admin/mufredat/tymm?mesaj=${encodeURIComponent(message)}`);
}

async function failStaleJobs() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  await prisma.tymmSyncJob.updateMany({
    where: { status: { in: ["PENDING", "RUNNING"] }, updatedAt: { lt: cutoff } },
    data: { status: "FAILED", finishedAt: new Date(), message: "30 dakika güncellenmediği için durduruldu." },
  });
}

export async function startTymmImport() {
  const { user } = await requireRole("ADMIN");
  await failStaleJobs();
  const active = await prisma.tymmSyncJob.findFirst({ where: { status: { in: ["PENDING", "RUNNING"] } } });
  if (active) back("Zaten çalışan bir MEB eşitleme işi var.");
  let job;
  try {
    job = await prisma.tymmSyncJob.create({ data: { status: "PENDING", message: "Fark hesaplanıyor" } });
  } catch {
    back("Zaten çalışan bir MEB eşitleme işi var.");
  }
  const child = spawn("npx", ["tsx", "scripts/tymm-diff.ts", job.id], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  child.unref();
  await writeAudit({ actorId: user.id, action: "admin.tymm.diff.start", entityType: "TymmSyncJob", entityId: job.id, after: { status: "PENDING" } });
  revalidatePath("/admin/mufredat/tymm");
  back("MEB farkı hesaplanıyor. Sonuç bu ekranda görünecek.");
}

export async function applyTymmChanges(formData: FormData) {
  const { user } = await requireRole("ADMIN");
  const jobId = String(formData.get("jobId") || "");
  const job = await prisma.tymmSyncJob.findUnique({ where: { id: jobId } });
  if (!job) back("İş bulunamadı.");
  const count = await prisma.tymmChange.count({ where: { jobId, appliedAt: null } });
  if (count === 0) back("Uygulanacak fark yok.");
  const child = spawn("npx", ["tsx", "scripts/tymm-apply.ts", jobId], {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
    env: process.env,
  });
  child.unref();
  await writeAudit({ actorId: user.id, action: "admin.tymm.diff.apply", entityType: "TymmSyncJob", entityId: jobId, after: { changes: count } });
  revalidatePath("/admin/mufredat/tymm");
  back("Onaylanan fark uygulanıyor.");
}
