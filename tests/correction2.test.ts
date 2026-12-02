import { describe, expect, it } from "vitest";
import { publishedLevelWhere, publishedSubjectWhere, publishedTopicWhere, publishedUnitWhere } from "@/lib/curriculum";
import { rateLimitKey } from "@/lib/rate-limit";
import { canManageCurriculum } from "@/lib/permissions";

describe("yayın görünürlüğü", () => {
  it("ders yalnızca yayında seviyede görünür", () => {
    const where = publishedSubjectWhere({ levelId: "level-1" });
    expect(where.status).toBe("PUBLISHED");
    expect(where.levelId).toBe("level-1");
    expect(where.level).toMatchObject({ status: "PUBLISHED" });
  });

  it("konu için üst ünite, ders ve seviye yayında olmalı", () => {
    const where = publishedTopicWhere();
    expect(where.status).toBe("PUBLISHED");
    const unit = where.unit as Record<string, unknown>;
    expect(unit.status).toBe("PUBLISHED");
    const subject = unit.subject as Record<string, unknown>;
    expect(subject.status).toBe("PUBLISHED");
    expect(subject.level).toMatchObject({ status: "PUBLISHED" });
  });

  it("ünite ve seviye yardımcıları status taşır", () => {
    expect(publishedUnitWhere().status).toBe("PUBLISHED");
    expect(publishedLevelWhere().status).toBe("PUBLISHED");
  });
});

describe("ders yönetimi ve limit anahtarı", () => {
  it("öğretmen yalnızca atanmış dersi yönetir", () => {
    expect(canManageCurriculum("TEACHER", ["s1"], "s1")).toBe(true);
    expect(canManageCurriculum("TEACHER", ["s2"], "s1")).toBe(false);
    expect(canManageCurriculum("ADMIN", [], "s1")).toBe(true);
  });

  it("rate limit anahtarı IP ve kimliği normalize eder", () => {
    expect(rateLimitKey("login", "1.2.3.4", "User@Example.com")).toBe("login:1.2.3.4:user@example.com");
  });
});
