"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { writeAudit } from "@/lib/audit";
import { getRequestIp } from "@/lib/request-ip";
import { getStudentSignupEnabled, setStudentSignupEnabled } from "@/lib/settings";

export async function toggleStudentSignup() {
  const { user } = await requireRole("ADMIN");
  const current = await getStudentSignupEnabled();
  await setStudentSignupEnabled(!current, user.id);
  await writeAudit({
    actorId: user.id,
    action: "admin.setting.student_signup",
    entityType: "AppSetting",
    entityId: "STUDENT_SIGNUP_ENABLED",
    before: { value: current },
    after: { value: !current },
    ip: await getRequestIp(),
  });
  revalidatePath("/admin/ayarlar");
  revalidatePath("/kayit");
  redirect("/admin/ayarlar?mesaj=" + encodeURIComponent(!current ? "Öğrenci kaydı açıldı." : "Öğrenci kaydı kapatıldı."));
}
