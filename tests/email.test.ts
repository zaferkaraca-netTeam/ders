import { describe, expect, it } from "vitest";
import { canonicalEmail, normalizeEmail } from "@/lib/email-utils";

describe("e-posta tutarlılığı", () => {
  it("kayıt adresi yalnızca kırpılır ve küçültülür", () => {
    expect(canonicalEmail("  Ali.Veli@gmail.com ")).toBe("ali.veli@gmail.com");
  });

  it("normalleştirme yalnızca Gmail nokta/artı karşılaştırması içindir", () => {
    expect(normalizeEmail("Ali.Veli+okul@gmail.com")).toBe("aliveli@gmail.com");
    expect(normalizeEmail("ali.veli@okul.com")).toBe("ali.veli@okul.com");
  });
});
