"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AuthFormState } from "@/app/(auth)/actions";
import { Turnstile } from "@/components/auth/Turnstile";

const initialState: AuthFormState = {};

export function LoginForm({ turnstileSiteKey }: { turnstileSiteKey: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">E-posta</label>
        <input id="email" name="email" type="email" className="input" autoComplete="email" required />
      </div>
      <div>
        <label className="label" htmlFor="password">Şifre</label>
        <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
      </div>
      <Turnstile siteKey={turnstileSiteKey} />
      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <button className="btn w-full" type="submit" disabled={pending}>
        {pending ? "Giriş yapılıyor..." : "Giriş yap"}
      </button>
      <p className="text-center text-sm muted">
        <Link className="font-bold text-[var(--brand)]" href="/sifre-sifirla">Şifremi unuttum</Link>
        <span className="mx-2">·</span>
        Hesabın yok mu? <Link className="font-bold text-[var(--brand)]" href="/kayit">Kayıt ol</Link>
      </p>
    </form>
  );
}
