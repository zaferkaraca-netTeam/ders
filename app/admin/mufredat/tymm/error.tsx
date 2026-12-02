"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card space-y-3 p-6">
      <p className="text-sm font-bold text-red-700">MEB eşitleme ekranı yüklenemedi.</p>
      <p className="text-sm muted">Sayfayı tam yenileyin; sorun sürerse sunucu loglarına bakılmalı.</p>
      <button className="btn" onClick={reset} type="button">Tekrar dene</button>
    </div>
  );
}
