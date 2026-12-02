import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getStudentSignupEnabled } from "@/lib/flags";

export default async function RootPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/giris");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isActive: true },
  });

  if (!user || !user.isActive) redirect("/giris?pasif=1");
  if (user.role === "ADMIN") redirect("/admin");
  if (user.role === "TEACHER") redirect("/ogretmen");
  if (!await getStudentSignupEnabled()) redirect("/kapali");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: session.user.id },
    select: { onboardingCompleted: true },
  });

  redirect(profile?.onboardingCompleted ? "/ana-sayfa" : "/karsilama");
}
