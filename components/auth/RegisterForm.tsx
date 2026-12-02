"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction, type AuthFormState } from "@/app/(auth)/actions";
import { Turnstile } from "@/components/auth/Turnstile";

const initialState: AuthFormState = {};

export function RegisterForm({ turnstileSiteKey }: { turnstileSiteKey: string }) {
  const [state, formAction, pending] = useActionState(registerAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="name">Adın</label>
        <input id="name" name="name" className="input" autoComplete="name" required minLength={2} maxLength={60} />
      </div>
      <div>
        <label className="label" htmlFor="email">E-posta</label>
        <input id="email" name="email" type="email" className="input" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Şifre</label>
        <input id="password" name="password" type="password" className="input" autoComplete="new-password" required minLength={8} />
      </div>
      <div>
        <label className="label" htmlFor="classCode">Sınıf kodu <span className="muted">(opsiyonel)</span></label>
        <input id="classCode" name="classCode" className="input" placeholder="Örn. 5A-2K9F" maxLength={16} />
        <p className="mt-1 text-xs muted">Kodla katılırsan öğretmenin akademik durumunu görebilir.</p>
      </div>
      <div className="rounded-xl border border-[var(--line)] p-3">
        <p className="mb-3 text-sm font-bold">Veli bilgisi</p>
        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="guardianName">Veli adı soyadı</label>
            <input id="guardianName" name="guardianName" className="input" autoComplete="name" required minLength={2} maxLength={80} />
          </div>
          <div>
            <label className="label" htmlFor="guardianRelation">Yakınlık</label>
            <select id="guardianRelation" name="guardianRelation" className="input" required defaultValue="">
              <option value="" disabled>Seç</option>
              <option value="MOTHER">Anne</option>
              <option value="FATHER">Baba</option>
              <option value="OTHER">Diğer</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="guardianEmail">Veli e-postası</label>
            <input id="guardianEmail" name="guardianEmail" type="email" className="input" autoComplete="email" required />
          </div>
          <div>
            <label className="label" htmlFor="guardianPhone">Veli telefonu <span className="muted">(opsiyonel)</span></label>
            <input id="guardianPhone" name="guardianPhone" type="tel" className="input" autoComplete="tel" maxLength={30} />
          </div>
        </div>
        <p className="mt-2 text-xs muted">
          Veli onayı tamamlanana kadar hesabın sınırlı kalır. Onay bağlantısı veli e-postasına gönderilir.
        </p>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="kvkk" value="on" required className="mt-1 h-4 w-4" />
        <span>KVKK aydınlatma metnini okudum ve kişisel verilerimin işlenmesini onaylıyorum.</span>
      </label>
      <Turnstile siteKey={turnstileSiteKey} />
      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <button className="btn w-full" type="submit" disabled={pending}>
        {pending ? "Hesap oluşturuluyor..." : "Hesap oluştur"}
      </button>
      <p className="text-center text-sm muted">
        Zaten hesabın var mı? <Link className="font-bold text-[var(--brand)]" href="/giris">Giriş yap</Link>
      </p>
    </form>
  );
}
