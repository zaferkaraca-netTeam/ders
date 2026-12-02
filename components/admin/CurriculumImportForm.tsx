"use client";

import { useRef, useState, useTransition } from "react";
import { importCurriculumAction, previewCurriculumImport, type ImportPreview } from "@/app/admin/mufredat/ice-aktar/actions";
import { CSV_TEMPLATE } from "@/lib/curriculum-import";

type SystemOption = { id: string; name: string };

export function CurriculumImportForm({ systems }: { systems: SystemOption[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [content, setContent] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [pending, startTransition] = useTransition();

  function resetPreview() { setPreview(null); }

  function handlePreview() {
    if (!formRef.current) return;
    const data = new FormData(formRef.current);
    startTransition(async () => setPreview(await previewCurriculumImport(data)));
  }

  return (
    <form ref={formRef} action={importCurriculumAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="educationSystemId">Eğitim sistemi</label>
        <select id="educationSystemId" name="educationSystemId" className="input !w-72" required defaultValue="">
          <option value="" disabled>Seç</option>
          {systems.map((system) => <option key={system.id} value={system.id}>{system.name}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="label !mb-0">Format</label>
        <select name="format" value={format} onChange={(event) => { setFormat(event.target.value as "json" | "csv"); resetPreview(); }} className="input !w-32 !p-2">
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
        {format === "csv" ? <button type="button" className="btn btn-ghost !px-3 !py-2 text-xs" onClick={() => { setContent(CSV_TEMPLATE); resetPreview(); }}>CSV şablonunu doldur</button> : null}
      </div>
      <textarea
        name="content"
        value={content}
        onChange={(event) => { setContent(event.target.value); resetPreview(); }}
        className="input min-h-72 font-mono text-xs"
        placeholder={format === "json" ? '{\n  "subjects": [ { "level": "5. sınıf", "slug": "matematik", "name": "Matematik", "units": [] } ]\n}' : CSV_TEMPLATE}
        required
      />
      {preview && !preview.ok ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{preview.error}</p> : null}
      {preview?.ok ? (
        <div className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-[var(--brand)]">
          <p className="font-bold">Önizleme — eklenecek / güncellenecek</p>
          <p className="mt-1">Ders: {preview.counts.subjects.added} / {preview.counts.subjects.updated} · Ünite: {preview.counts.units.added} / {preview.counts.units.updated} · Konu: {preview.counts.topics.added} / {preview.counts.topics.updated} · Kazanım: {preview.counts.outcomes.added} / {preview.counts.outcomes.updated}</p>
          <p className="mt-1 text-xs">Yeni kayıtlar Taslak başlar; mevcut yayın durumu korunur.</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost" onClick={handlePreview} disabled={pending || !content.trim()}>
          {pending ? "Önizleniyor..." : "Önizle"}
        </button>
        <button className="btn" type="submit" disabled={!preview?.ok || pending}>İçe aktar</button>
      </div>
    </form>
  );
}
