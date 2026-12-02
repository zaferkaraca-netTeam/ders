import Link from "next/link";
import { signOutAction } from "@/app/(app)/actions";

export function AppHeader({ agentName, agentAvatar }: { agentName: string; agentAvatar: string }) {
  return (
    <header className="border-b border-[var(--line)] bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/ana-sayfa" className="flex items-center gap-2 font-black">
          <span className="text-xl" aria-hidden>🎒</span>
          <span>Sınıf Arkadaşım</span>
        </Link>
        <nav className="hidden items-center gap-4 text-sm font-bold sm:flex">
          <Link href="/ana-sayfa" className="hover:text-[var(--brand)]">Ana sayfa</Link>
          <Link href="/dersler" className="hover:text-[var(--brand)]">Dersler</Link>
          <Link href="/notlarim" className="hover:text-[var(--brand)]">Notlarım</Link>
          <Link href="/profil" className="hover:text-[var(--brand)]">Profil</Link>
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden text-sm font-bold sm:inline">{agentAvatar} {agentName}</span>
          <form action={signOutAction}>
            <button className="btn btn-ghost !px-3 !py-2 text-sm" type="submit">Çıkış</button>
          </form>
        </div>
      </div>
      <nav className="flex items-center justify-around border-t border-[var(--line)] px-2 py-2 text-xs font-bold sm:hidden">
        <Link href="/ana-sayfa">Ana sayfa</Link>
        <Link href="/dersler">Dersler</Link>
        <Link href="/notlarim">Notlarım</Link>
        <Link href="/profil">Profil</Link>
      </nav>
    </header>
  );
}
