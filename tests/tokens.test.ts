import { describe, expect, it } from "vitest";
import { createToken, guardianConsentExpiry, hashToken } from "@/lib/tokens";

describe("güvenli token yardımcıları", () => {
  it("tahmin edilemez token üretir", () => {
    const a = createToken();
    const b = createToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it("SHA-256 hash üretir ve aynı girdide sabittir", () => {
    expect(hashToken("abc")).toHaveLength(64);
    expect(hashToken("abc")).toBe(hashToken("abc"));
  });

  it("veli onay linki 7 gün geçerlidir", () => {
    const days = (guardianConsentExpiry(7).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });
});
