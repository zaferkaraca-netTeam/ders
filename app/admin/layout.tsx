import Link from "next/link";
import { requireRole } from "@/lib/authz";
import { signOutAction } from "@/app/(app)/actions";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Durum" },
  { href: "/admin/kullanicilar", label: "Kullanıcılar" },
  { href: "/admin/siniflar", label: "Sınıflar" },
  { href: "/admin/egitim-sistemleri", label: "Eğitim Sistemleri" },
  { href: "/admin/mufredat", label: "Müfredat" },
  { href: "/admin/sorular", label: "Sorular" },
  { href: "/admin/mufredat/tymm", label: "MEB Eşitle" },
  { href: "/admin/talepler", label: "Talepler" },
  { href: "/admin/seviyeler", label: "Seviyeler" },
  { href: "/admin/kayitlar", label: "Kayıtlar" },
  { href: "/admin/ayarlar", label: "Ayarlar" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireRole("ADMIN");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-[var(--line)] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="font-black">🎒 Sınıf Arkadaşım</Link>
            <span className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-bold text-[var(--brand)]">ADMIN</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="muted">{user.id.slice(0, 8)}</span>
            <form action={signOutAction}>
              <button className="btn btn-ghost !px-3 !py-1.5 text-sm" type="submit">Çıkış</button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2 text-sm font-bold">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className="whitespace-nowrap rounded-lg px-3 py-2 hover:bg-indigo-50 hover:text-[var(--brand)]">
              {item.label}
            </a>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
