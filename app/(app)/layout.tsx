import { requireStudentProfile } from "@/lib/student";
import { AppHeader } from "@/components/layout/AppHeader";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireStudentProfile({ allowPendingGuardian: true });

  return (
    <div className="min-h-screen">
      <AppHeader agentName={profile.agentName} agentAvatar={profile.agentAvatar} />
      <main className="mx-auto w-full max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
