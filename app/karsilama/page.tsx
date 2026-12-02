import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

export default async function OnboardingPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/giris");

  const profile = await prisma.studentProfile.findUnique({
    where: { userId: session.user.id },
  });

  if (profile?.onboardingCompleted) redirect("/ana-sayfa");

  const subjects = await prisma.subject.findMany({
    where: { grade: 5, isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, description: true },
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
      />
    </main>
  );
}
