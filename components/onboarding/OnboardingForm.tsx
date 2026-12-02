"use client";

import { useActionState, useState } from "react";
import { completeOnboarding, type OnboardingState } from "@/app/karsilama/actions";

type LevelOption = {
  id: string;
  name: string;
  educationSystem: { name: string };
  subjects: { id: string; name: string; description: string | null }[];
};

const AVATARS = ["🦊", "🐼", "🦉", "🐬", "🚀", "🌟"];
const initialState: OnboardingState = {};

export function OnboardingForm({
  levels,
  needsGuardian,
  defaultLevelId,
  defaultName,
  defaultAvatar,
}: {
  levels: LevelOption[];
  needsGuardian: boolean;
  defaultLevelId: string;
  defaultName: string;
  defaultAvatar: string;
}) {
  const [state, formAction, pending] = useActionState(completeOnboarding, initialState);
  const [levelId, setLevelId] = useState(defaultLevelId);
  const selectedLevel = levels.find((level) => level.id === levelId);

  return (
    <form action={formAction} className="space-y-6">
      <section className="card p-5">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-2xl" aria-hidden>🎓</span>
          <h2 className="text-lg font-black">Hangi seviyede çalışıyorsun?</h2>
        </div>
        {levels.length === 0 ? (
          <p className="mt-2 text-sm muted">Henüz yayında ders olan bir seviye yok.</p>
        ) : (
          <>
            <label className="label" htmlFor="levelId">Sınıf / sınav seviyesi</label>
            <select
              id="levelId"
              name="levelId"
              className="input"
              value={levelId}
              onChange={(event) => setLevelId(event.target.value)}
              required
            >
              <option value="" disabled>Seç</option>
              {levels.map((level) => <option key={level.id} value={level.id}>{level.educationSystem.name} — {level.name}</option>)}
            </select>
          </>
        )}
      </section>

      {selectedLevel ? (
        <section className="card p-5">
          <h2 className="text-lg font-black">Hangi derslerde çalışacaksın?</h2>
          <p className="mb-4 text-sm muted">Seçtiğin seviyede yayında olan dersler.</p>
          <div className="space-y-2">
            {selectedLevel.subjects.map((subject) => (
              <label key={subject.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3 hover:bg-indigo-50/40">
                <input type="checkbox" name="subjectIds" value={subject.id} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block font-bold">{subject.name}</span>
                  {subject.description ? <span className="block text-sm muted">{subject.description}</span> : null}
                </span>
              </label>
            ))}
            {selectedLevel.subjects.length === 0 ? <p className="text-sm muted">Bu seviyede yayında ders yok.</p> : null}
          </div>
        </section>
      ) : null}

      {needsGuardian ? (
        <section className="card p-5">
          <h2 className="text-lg font-black">Veli bilgisi ve KVKK</h2>
          <p className="mb-3 text-sm muted">Google ile devam ediyorsun. Profil oluşturmadan önce veli bilgisi ve KVKK onayı gerekli.</p>
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="guardianName">Veli adı soyadı</label>
              <input id="guardianName" name="guardianName" className="input" required minLength={2} maxLength={80} />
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
              <input id="guardianEmail" name="guardianEmail" type="email" className="input" required />
            </div>
            <div>
              <label className="label" htmlFor="guardianPhone">Veli telefonu <span className="muted">(opsiyonel)</span></label>
              <input id="guardianPhone" name="guardianPhone" type="tel" className="input" maxLength={30} />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="kvkk" value="on" required className="mt-1 h-4 w-4" />
              <span>KVKK aydınlatma metnini okudum; veli onayı için iletişim bilgilerimin işlenmesini onaylıyorum.</span>
            </label>
          </div>
        </section>
      ) : null}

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

      {state.error ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p> : null}
      <button className="btn w-full" type="submit" disabled={pending || levels.length === 0}>
        {pending ? "Arkadaşın hazırlanıyor..." : "Başlayalım"}
      </button>
    </form>
  );
}
