"use client";

import { useMemo, useState } from "react";
import { importCurriculumAction } from "@/app/admin/mufredat/ice-aktar/actions";
import { CSV_TEMPLATE, parseCurriculumInput, summarizeBundle } from "@/lib/curriculum-import";

export function CurriculumImportForm() {
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [content, setContent] = useState("");

  const preview = useMemo(() => {
    if (!content.trim()) return null;
    try {
      return { summary: summarizeBundle(parseCurriculumInput(format, content)), error: "" };
    } catch (error) {
      return { summary: null, error: error instanceof Error ? error.message : "Ayrıştırma hatası." };
    }
  }, [content, format]);

  return (
    <form action={importCurriculumAction} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="label !mb-0">Format</label>
        <select
          name="format"
          value={format}
          onChange={(event) => setFormat(event.target.value as "json" | "csv")}
          className="input !w-32 !p-2"
        >
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
        {format === "csv" ? (
          <button
            type="button"
            className="btn btn-ghost !px-3 !py-2 text-xs"
            onClick={() => setContent(CSV_TEMPLATE)}
          >
            CSV şablonunu doldur
          </button>
        ) : null}
      </div>

      <textarea
        name="content"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        className="input min-h-72 font-mono text-xs"
        placeholder={format === "json" ? '{\n  "subjects": [ { "level": "5. sınıf", "slug": "matematik", "name": "Matematik", "units": [] } ]\n}' : CSV_TEMPLATE}
        required
      />

      {preview?.error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{preview.error}</p> : null}
      {preview?.summary ? (
        <div className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-[var(--brand)]">
          Önizleme: <b>{preview.summary.subjects}</b> ders, <b>{preview.summary.units}</b> ünite, <b>{preview.summary.topics}</b> konu, <b>{preview.summary.outcomes}</b> kazanım.
          <span className="ml-2 text-xs">İçe aktarılanlar Taslak durumunda başlar.</span>
        </div>
      ) : null}

      <button className="btn" type="submit" disabled={!preview?.summary}>
        İçe aktar
      </button>
    </form>
  );
}
