import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/lib/email-utils";
import { rateLimitKey } from "@/lib/rate-limit";

describe("Düzeltme 3 güvenlik yardımcıları", () => {
  it("Gmail nokta ve +etiket farklarını normalize eder", () => {
    expect(normalizeEmail("Zafer.Test+okul@googlemail.com")).toBe("zafertest@gmail.com");
    expect(normalizeEmail("Zafer.Test+okul@gmail.com")).toBe("zafertest@gmail.com");
  });

  it("öğrenci ve veli aynı normalize e-postaya düşerse eşit olur", () => {
    expect(normalizeEmail("a.b+c@GMAIL.com")).toBe(normalizeEmail("ab@gmail.com"));
  });

  it("rate limit anahtarları kimliği normalize eder", () => {
    expect(rateLimitKey("login", "1.2.3.4", "A@B.com")).toBe("login:1.2.3.4:a@b.com");
  });
});
