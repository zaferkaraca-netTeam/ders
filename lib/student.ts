import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { studentSignupEnabled } from "@/lib/flags";

export async function requireStudentProfile() {
  if (!studentSignupEnabled()) redirect("/kapali");

  const { session, user } = await requireRole("STUDENT");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: {
      subjects: {
        include: { subject: true },
        orderBy: { subject: { name: "asc" } },
      },
      enrollments: {
        include: { classroom: true },
      },
      guardians: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!profile) redirect("/karsilama");
  if (!profile.onboardingCompleted) redirect("/karsilama");

  return { session, profile };
}
