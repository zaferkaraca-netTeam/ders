import { redirect } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { studentSignupEnabled } from "@/lib/flags";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!studentSignupEnabled()) redirect("/kapali");

  const { user } = await requireRole("STUDENT");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
  });

  if (profile?.onboardingCompleted) redirect("/ana-sayfa");

  const subjects = await prisma.subject.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ level: "asc" }, { name: "asc" }],
    select: { id: true, name: true, description: true, level: true },
  });

  return (
    <main className="mx-auto min-h-screen max-w-xl p-5 py-8">
      <div className="mb-6">
        <div className="text-4xl" aria-hidden>👋</div>
        <h1 className="mt-2 text-2xl font-black">Hoş geldin!</h1>
        <p className="mt-1 text-sm muted">Seni tanıyalım ve sınıf arkadaşını hazırlayalım.</p>
      </div>
      <OnboardingForm
        subjects={subjects}
        defaultName={profile?.agentName || "Arkadaş"}
        defaultAvatar={profile?.agentAvatar || "🦊"}
        defaultLevel={profile?.level === "Belirtilmedi" ? "" : profile?.level || ""}
      />
    </main>
  );
}
