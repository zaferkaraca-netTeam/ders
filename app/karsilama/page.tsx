import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getStudentSignupEnabled } from "@/lib/flags";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!(await getStudentSignupEnabled())) redirect("/kapali");

  const { user } = await requireRole("STUDENT");
  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    include: { guardians: true, level: true },
  });

  if (profile?.guardians.length && !profile.guardians.some((g) => g.consentStatus === "APPROVED")) {
    redirect("/veli-onayi-bekleniyor");
  }
  if (profile?.onboardingCompleted) redirect("/ana-sayfa");

  const levels = await prisma.level.findMany({
    where: { status: "PUBLISHED", educationSystem: { status: "PUBLISHED" }, subjects: { some: { status: "PUBLISHED" } } },
    orderBy: [{ educationSystem: { name: "asc" } }, { order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      educationSystem: { select: { name: true } },
      subjects: {
        where: { status: "PUBLISHED" },
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true },
      },
    },
  });

  return (
    <main className="mx-auto min-h-screen max-w-xl p-5 py-8">
      <div className="mb-6">
        <div className="text-4xl" aria-hidden>👋</div>
        <h1 className="mt-2 text-2xl font-black">Hoş geldin!</h1>
        <p className="mt-1 text-sm muted">Seni tanıyalım ve sınıf arkadaşını hazırlayalım.</p>
      </div>
      <OnboardingForm
        levels={levels}
        needsGuardian={!profile || profile.guardians.length === 0}
        defaultLevelId={profile?.levelId || ""}
        defaultName={profile?.agentName || "Arkadaş"}
        defaultAvatar={profile?.agentAvatar || "🦊"}
      />
    </main>
  );
}
