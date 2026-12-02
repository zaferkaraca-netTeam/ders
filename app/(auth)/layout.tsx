export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="text-4xl" aria-hidden>🎒</div>
          <h1 className="mt-2 text-2xl font-black">Sınıf Arkadaşım</h1>
          <p className="mt-1 text-sm muted">Birlikte öğrenelim, birlikte büyüyelim.</p>
        </div>
        <div className="card p-5 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
