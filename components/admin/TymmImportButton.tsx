"use client";

import { useFormStatus } from "react-dom";

export function TymmImportButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn disabled:opacity-60" type="submit" disabled={pending}>
      {pending ? "Başlatılıyor…" : "MEB kataloğunu eşitle"}
    </button>
  );
}
