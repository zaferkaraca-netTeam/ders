import type { UserRole } from "@prisma/client";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { roleHome } from "@/lib/permissions";

export async function requireRole(...roles: UserRole[]) {
  const session = await auth();
  if (!session?.user?.id) redirect("/giris");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, isActive: true, teacherApprovedAt: true },
  });

  if (!user || !user.isActive) redirect("/giris?pasif=1");

  if (!roles.includes(user.role)) redirect(roleHome(user.role));

  return { session, user };
}
