import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/authz";
import { getStudentSignupEnabled } from "@/lib/settings";

type Options = { allowPendingGuardian?: boolean };

export async function requireStudentProfile(options: Options = {}) {
  if (!(await getStudentSignupEnabled())) redirect("/kapali");

  const { session, user } = await requireRole("STUDENT");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: {
      educationSystem: true,
      level: true,
      subjects: {
        include: { subject: { include: { level: true } } },
        orderBy: { subject: { name: "asc" } },
      },
      enrollments: {
        include: { classroom: { include: { level: true } } },
      },
      guardians: {
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!profile) redirect("/karsilama");
  if (profile.adminApprovalStatus === "PENDING" || profile.adminApprovalStatus === "REJECTED") redirect("/onay-bekleniyor");
  const guardianApproved = profile.guardians.some((g) => g.consentStatus === "APPROVED");
  if (!guardianApproved && !options.allowPendingGuardian) redirect("/veli-onayi-bekleniyor");
  if (!profile.onboardingCompleted && !options.allowPendingGuardian) redirect("/karsilama");

  return { session, profile };
}
