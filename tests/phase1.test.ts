import { describe, expect, it } from "vitest";
import curriculum from "@/prisma/data/curriculum/grade5-matematik.json";
import { onboardingSchema, registerSchema } from "@/lib/validation/auth";

describe("5. sınıf matematik müfredatı", () => {
  it("ünite, konu ve kazanım içerir", () => {
    expect(curriculum.grade).toBe(5);
    expect(curriculum.slug).toBe("matematik");
    expect(curriculum.units.length).toBeGreaterThanOrEqual(6);
    expect(curriculum.units.every((unit) => unit.topics.length > 0)).toBe(true);
  });

  it("kazanım kodları benzersizdir", () => {
    const codes = curriculum.units.flatMap((unit) =>
      unit.topics.flatMap((topic) => topic.outcomes.map((outcome) => outcome.code)),
    );
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((code) => /^M\.5\.\d+\.\d+\.\d+$/.test(code))).toBe(true);
  });
});

describe("auth form şemaları", () => {
  it("geçerli kayıt formunu kabul eder", () => {
    const result = registerSchema.safeParse({
      name: "Ayşe",
      email: "Ayse@Example.com",
      password: "12345678",
      guardianEmail: "veli@example.com",
      kvkk: "on",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("ayse@example.com");
  });

  it("KVKK onayı olmadan kayıt kabul etmez", () => {
    const result = registerSchema.safeParse({
      name: "Ayşe",
      email: "ayse@example.com",
      password: "12345678",
      kvkk: "off",
    });
    expect(result.success).toBe(false);
  });

  it("onboarding en az bir ders ister", () => {
    const result = onboardingSchema.safeParse({
      grade: 5,
      subjectIds: [],
      agentName: "Mavi",
      agentAvatar: "🐬",
    });
    expect(result.success).toBe(false);
  });
});
