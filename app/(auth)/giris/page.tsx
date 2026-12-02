import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { googleAction } from "@/app/(auth)/actions";

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) redirect("/");

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-black">Tekrar hoş geldin</h2>
      <LoginForm turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || ""} />
      {process.env.GOOGLE_CLIENT_ID ? (
        <>
          <div className="flex items-center gap-3 text-xs muted">
            <span className="h-px flex-1 bg-[var(--line)]" />
            veya
            <span className="h-px flex-1 bg-[var(--line)]" />
          </div>
          <form action={googleAction}>
            <button className="btn btn-ghost w-full" type="submit">
              Google ile devam et
            </button>
          </form>
        </>
      ) : null}
    </div>
  );
}
