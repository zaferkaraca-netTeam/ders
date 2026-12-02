import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

export async function requireStudentProfile() {
  const session = await auth();
  if (!session?.user?.id) redirect("/giris");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: session.user.id },
    include: {
      subjects: {
        include: { subject: true },
        orderBy: { subject: { name: "asc" } },
      },
    },
  });

  if (!profile) redirect("/karsilama");
  if (!profile.onboardingCompleted) redirect("/karsilama");

  return { session, profile };
}
