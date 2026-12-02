import { describe, expect, it } from "vitest";
import {
  CSV_TEMPLATE,
  parseCsvCurriculum,
  parseJsonCurriculum,
  summarizeBundle,
} from "@/lib/curriculum-import";

describe("müfredat içe aktarma", () => {
  it("JSON ağacını ayrıştırır", () => {
    const bundle = parseJsonCurriculum(JSON.stringify({
      subjects: [{
        level: "5. sınıf", slug: "matematik", name: "Matematik",
        units: [{
          order: 1, title: "Doğal Sayılar",
          topics: [{ order: 1, title: "Sayılar", outcomes: [{ code: "M.5.1.1.1", description: "Sayıları okur." }] }],
        }],
      }],
    }));
    expect(summarizeBundle(bundle)).toEqual({ subjects: 1, units: 1, topics: 1, outcomes: 1 });
  });

  it("CSV şablonunu ayrıştırır", () => {
    const bundle = parseCsvCurriculum(CSV_TEMPLATE);
    expect(summarizeBundle(bundle)).toEqual({ subjects: 1, units: 1, topics: 1, outcomes: 1 });
  });

  it("eksik zorunlu alanı reddeder", () => {
    expect(() => parseCsvCurriculum("level,subjectSlug\n5. sınıf,matematik")).toThrow();
  });
});
