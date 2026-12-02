"use client";

import { useActionState } from "react";
import { completeOnboarding, type OnboardingState } from "@/app/karsilama/actions";

type SubjectOption = {
  id: string;
  name: string;
  description: string | null;
  level: string;
};

const AVATARS = ["🦊", "🐼", "🦉", "🐬", "🚀", "🌟"];
const initialState: OnboardingState = {};

export function OnboardingForm({
  subjects,
  defaultName,
  defaultAvatar,
  defaultLevel,
}: {
  subjects: SubjectOption[];
  defaultName: string;
  defaultAvatar: string;
  defaultLevel: string;
}) {
  const [state, formAction, pending] = useActionState(completeOnboarding, initialState);

  return (
    <form action={formAction} className="space-y-6">
      <section className="card p-5">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-2xl" aria-hidden>🎓</span>
          <h2 className="text-lg font-black">Hangi seviyede çalışıyorsun?</h2>
        </div>
        <label className="label" htmlFor="level">Sınıf / sınav seviyesi</label>
        <input
          id="level"
          name="level"
          className="input"
          placeholder="Örn. 5. sınıf, 9. sınıf, LGS, YKS-TYT"
          defaultValue={defaultLevel}
          maxLength={40}
          required
        />
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-black">Hangi derslerde çalışacaksın?</h2>
        <p className="mb-4 text-sm muted">İstediğin dersleri seç. Sonradan profilden değiştirebilirsin.</p>
        <div className="space-y-2">
          {subjects.map((subject) => (
            <label key={subject.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3 hover:bg-indigo-50/40">
              <input type="checkbox" name="subjectIds" value={subject.id} defaultChecked className="mt-1 h-4 w-4" />
              <span>
                <span className="block font-bold">{subject.name}</span>
                <span className="block text-xs font-bold text-[var(--brand)]">{subject.level}</span>
                {subject.description ? <span className="block text-sm muted">{subject.description}</span> : null}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-black">Sınıf arkadaşına isim ve avatar seç</h2>
        <p className="mb-4 text-sm muted">O seninle aynı seviyede konuşan çalışkan arkadaşın olacak.</p>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="agentName">Arkadaşının adı</label>
            <input id="agentName" name="agentName" className="input" defaultValue={defaultName} minLength={2} maxLength={24} required />
          </div>
          <fieldset>
            <legend className="label">Avatar</legend>
            <div className="flex flex-wrap gap-3">
              {AVATARS.map((avatar) => (
                <label key={avatar} className="cursor-pointer">
                  <input type="radio" name="agentAvatar" value={avatar} defaultChecked={avatar === defaultAvatar} className="peer sr-only" />
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-white text-3xl peer-checked:border-[var(--brand)] peer-checked:bg-indigo-50">
                    {avatar}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
      ) : null}

      <button className="btn w-full" type="submit" disabled={pending}>
        {pending ? "Arkadaşın hazırlanıyor..." : "Başlayalım"}
      </button>
    </form>
  );
}
