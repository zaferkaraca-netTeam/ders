import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { appSetting: { findUnique } } }));

import { getStudentSignupEnabled, invalidateStudentSignupCache } from "@/lib/settings";

describe("STUDENT_SIGNUP_ENABLED ayarı", () => {
  beforeEach(() => {
    findUnique.mockReset();
    invalidateStudentSignupCache();
    delete process.env.STUDENT_SIGNUP_ENABLED;
  });

  it("DB ayarı yoksa env varsayılanına düşer", async () => {
    findUnique.mockResolvedValue(null);
    process.env.STUDENT_SIGNUP_ENABLED = "false";
    expect(await getStudentSignupEnabled()).toBe(false);
  });

  it("DB ayarı env varsayılanını ezer", async () => {
    findUnique.mockResolvedValue({ value: true });
    process.env.STUDENT_SIGNUP_ENABLED = "false";
    expect(await getStudentSignupEnabled()).toBe(true);
  });

  it("DB ayarı false ise kayıt kapalıdır", async () => {
    findUnique.mockResolvedValue({ value: false });
    process.env.STUDENT_SIGNUP_ENABLED = "true";
    expect(await getStudentSignupEnabled()).toBe(false);
  });
});
